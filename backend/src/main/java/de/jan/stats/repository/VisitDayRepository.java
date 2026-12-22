package de.jan.stats.repository;

import com.googlecode.objectify.ObjectifyService;
import de.jan.controller.requests.VisitRequest;
import de.jan.controller.response.StatsResponse;
import de.jan.exceptions.EntityStateException;
import de.jan.stats.VisitDay;
import de.jan.stats.VisitDayDAO;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Counts visits and opened pages per day, without anything about the visitors (no IP, no cookie).
 * Admins with VIEW_STATS aren't counted; the frontend leaves them out.
 * <p>
 * Counts are buffered in memory and flushed in batches so concurrent visits do not contend on a single
 * Datastore entity (Firestore/Datastore allows roughly 1 sustained write per second per entity).
 */
@Component
public class VisitDayRepository {

    private static final Logger log = LoggerFactory.getLogger(VisitDayRepository.class);

    /** the days are German days */
    public static final ZoneId ZONE = ZoneId.of("Europe/Berlin");
    /** the period the admin area shows */
    public static final int DAYS = 30;
    /** the admin area lists this many pages */
    public static final int TOP_PAGES = 20;
    /** more different pages than a day has, so a flood of made-up pages can't make the entity too big */
    public static final int MAX_PAGES_PER_DAY = 500;

    /** flush buffered counts at most once per interval on active traffic, or when a batch grows large */
    private static final long FLUSH_INTERVAL_NANOS = Duration.ofSeconds(15).toNanos();
    private static final int FLUSH_BATCH_SIZE = 500;

    /** a path of the website: lower case letters, digits, "-", "_" and "/", like "/cookbook/12" */
    private static final Pattern PAGE = Pattern.compile("/[a-z0-9_/-]{0,99}");

    private static class DayBuffer {
        int visits;
        final Map<String, Integer> pageViews = new HashMap<>();
        int totalEvents;

        void add(String page, boolean newVisit) {
            if (newVisit) {
                visits++;
            }
            if (pageViews.containsKey(page) || pageViews.size() < MAX_PAGES_PER_DAY) {
                pageViews.merge(page, 1, Integer::sum);
            }
            totalEvents++;
        }

        void mergeFrom(DayBuffer other) {
            visits += other.visits;
            other.pageViews.forEach((page, count) -> {
                if (pageViews.containsKey(page) || pageViews.size() < MAX_PAGES_PER_DAY) {
                    pageViews.merge(page, count, Integer::sum);
                }
            });
            totalEvents += other.totalEvents;
        }
    }

    private final VisitDayDAO visitDayDAO = new VisitDayDAO();
    private final Object bufferLock = new Object();
    private final Object flushLock = new Object();
    private Map<String, DayBuffer> pending = new HashMap<>();
    private long lastFlushNanos = System.nanoTime();

    /** Counts a page that was opened, and with newVisit the visit it starts. */
    public void record(VisitRequest request) {
        String page = request == null ? null : request.page();
        if (page == null || !PAGE.matcher(page).matches()) {
            throw new EntityStateException("The page must be a path of the website like /cookbook/12");
        }
        boolean newVisit = Boolean.TRUE.equals(request.newVisit());
        String today = LocalDate.now(ZONE).toString();
        boolean shouldFlush;
        synchronized (bufferLock) {
            DayBuffer buffer = pending.computeIfAbsent(today, k -> new DayBuffer());
            buffer.add(page, newVisit);
            long now = System.nanoTime();
            shouldFlush = now - lastFlushNanos >= FLUSH_INTERVAL_NANOS || buffer.totalEvents >= FLUSH_BATCH_SIZE;
            if (shouldFlush) {
                // advance immediately so concurrent requests don't all try to flush at once
                lastFlushNanos = now;
            }
        }
        if (shouldFlush) {
            flushQuietly();
        }
    }

    /** Writes buffered counts to Datastore in one transaction per day. */
    public void flush() {
        synchronized (flushLock) {
            Map<String, DayBuffer> batch = drainPending();
            if (batch.isEmpty()) {
                return;
            }
            for (Map.Entry<String, DayBuffer> entry : batch.entrySet()) {
                String dayId = entry.getKey();
                DayBuffer delta = entry.getValue();
                try {
                    visitDayDAO.update(dayId, () -> new VisitDay(dayId), (day) -> {
                        day.setVisits(day.getVisits() + delta.visits);
                        Map<String, Integer> views = day.getPageViews();
                        delta.pageViews.forEach((page, count) -> {
                            if (views.containsKey(page) || views.size() < MAX_PAGES_PER_DAY) {
                                views.merge(page, count, Integer::sum);
                            }
                        });
                    });
                } catch (RuntimeException e) {
                    restorePending(dayId, delta);
                    throw e;
                }
            }
        }
    }

    @Scheduled(fixedDelay = 15_000)
    public void flushScheduled() {
        if (!hasPending()) {
            return;
        }
        try {
            ObjectifyService.run(() -> {
                flush();
                return null;
            });
        } catch (RuntimeException e) {
            log.warn("Scheduled visit flush failed: {}", e.getMessage());
        }
    }

    @PreDestroy
    public void flushOnShutdown() {
        if (!hasPending()) {
            return;
        }
        try {
            ObjectifyService.run(() -> {
                flush();
                return null;
            });
        } catch (RuntimeException e) {
            log.warn("Could not flush remaining visits on shutdown: {}", e.getMessage());
        }
    }

    /** Drops any buffered counts; used between tests so each test starts empty. */
    public void clearBuffer() {
        synchronized (bufferLock) {
            pending.clear();
            lastFlushNanos = System.nanoTime();
        }
    }

    /** The last DAYS days up to today, and the most opened pages of that time. */
    public StatsResponse get() {
        // flush first so the admin immediately sees up-to-date counts
        flushQuietly();
        LocalDate today = LocalDate.now(ZONE);
        List<String> dayIds = today.minusDays(DAYS - 1).datesUntil(today.plusDays(1)).map(LocalDate::toString).toList();
        Map<String, VisitDay> stored = visitDayDAO.getByIds(dayIds).stream()
                .collect(Collectors.toMap(VisitDay::getDay, Function.identity()));

        Map<String, Integer> pageTotals = new HashMap<>();
        List<StatsResponse.Day> days = dayIds.stream().map((id) -> {
            VisitDay day = stored.get(id);
            if (day == null) {
                return new StatsResponse.Day(id, 0, 0);
            }
            day.getPageViews().forEach((page, views) -> pageTotals.merge(page, views, Integer::sum));
            int pageViews = day.getPageViews().values().stream().mapToInt(Integer::intValue).sum();
            return new StatsResponse.Day(id, day.getVisits(), pageViews);
        }).toList();

        List<StatsResponse.Page> pages = pageTotals.entrySet().stream()
                .map((entry) -> new StatsResponse.Page(entry.getKey(), entry.getValue()))
                .sorted(Comparator.comparingInt(StatsResponse.Page::views).reversed().thenComparing(StatsResponse.Page::page))
                .limit(TOP_PAGES)
                .toList();
        return new StatsResponse(days, pages);
    }

    private void flushQuietly() {
        try {
            flush();
        } catch (RuntimeException e) {
            log.warn("Could not flush buffered visits: {}", e.getMessage());
        }
    }

    private boolean hasPending() {
        synchronized (bufferLock) {
            return !pending.isEmpty();
        }
    }

    private Map<String, DayBuffer> drainPending() {
        synchronized (bufferLock) {
            if (pending.isEmpty()) {
                return Map.of();
            }
            Map<String, DayBuffer> batch = pending;
            pending = new HashMap<>();
            lastFlushNanos = System.nanoTime();
            return batch;
        }
    }

    private void restorePending(String dayId, DayBuffer failed) {
        synchronized (bufferLock) {
            pending.computeIfAbsent(dayId, k -> new DayBuffer()).mergeFrom(failed);
        }
    }
}
