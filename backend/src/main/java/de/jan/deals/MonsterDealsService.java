package de.jan.deals;

import com.google.common.cache.Cache;
import com.google.common.cache.CacheBuilder;
import com.google.common.util.concurrent.UncheckedExecutionException;
import de.jan.controller.response.MonsterDealsResponse;
import de.jan.exceptions.EntityStateException;
import de.jan.exceptions.ExternalServiceException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.regex.Pattern;

/**
 * Fetches current Monster Energy supermarket offers for a German postal code (PLZ) from Marktguru
 * and caches results per PLZ in memory to avoid unnecessary upstream calls.
 */
@Service
public class MonsterDealsService {

    private static final Logger log = LoggerFactory.getLogger(MonsterDealsService.class);

    static final String DEFAULT_API_BASE = "https://api.marktguru.de/api/v1/offers/search";
    static final String DEFAULT_API_KEY = "8Kk+pmbf7TgJ9nVj2cXeA7P5zBGv8iuutVVMRfOfvNE=";
    static final String DEFAULT_CLIENT_KEY = "WU/RH+PMGDi+gkZer3WbMelt6zcYHSTytNB7VpTia90=";
    static final String SEARCH_QUERY = "Monster Energy";
    static final ZoneId BERLIN = ZoneId.of("Europe/Berlin");

    private static final Pattern GERMAN_ZIP = Pattern.compile("^\\d{5}$");
    private static final int MAX_RESULTS = 50;
    private static final long MAX_CACHED_ZIPS = 2_000;
    private static final Duration CACHE_TTL = Duration.ofHours(2);
    private static final String FALLBACK_SEARCH_URL = "https://www.marktguru.de/search/Monster%20Energy";

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final HttpClient httpClient;
    private final String apiBase;
    private final String apiKey;
    private final String clientKey;
    private final Clock clock;
    private final Cache<String, List<MonsterDealDTO>> cache;

    @Autowired
    public MonsterDealsService(
            @Value("${deals.marktguru.api-base:" + DEFAULT_API_BASE + "}") String apiBase,
            @Value("${deals.marktguru.api-key:" + DEFAULT_API_KEY + "}") String apiKey,
            @Value("${deals.marktguru.client-key:" + DEFAULT_CLIENT_KEY + "}") String clientKey
    ) {
        this(apiBase, apiKey, clientKey,
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build(),
                Clock.system(BERLIN));
    }

    /** Test constructor with custom upstream URI, HTTP client, and clock. */
    MonsterDealsService(String apiBase, String apiKey, String clientKey, HttpClient httpClient, Clock clock) {
        this.apiBase = apiBase;
        this.apiKey = apiKey;
        this.clientKey = clientKey;
        this.httpClient = httpClient;
        this.clock = clock;
        this.cache = CacheBuilder.newBuilder()
                .maximumSize(MAX_CACHED_ZIPS)
                .expireAfterWrite(CACHE_TTL)
                .build();
    }

    public MonsterDealsResponse findDeals(String rawZip) {
        String zip = validateZip(rawZip);
        List<MonsterDealDTO> cached = loadCached(zip);
        LocalDate today = LocalDate.now(clock.withZone(BERLIN));
        // Filter and sort against today's date even on cache hits so offers update right after midnight.
        List<MonsterDealDTO> active = cached.stream()
                .filter(deal -> !isExpired(deal, today))
                .sorted(dealOrder(today))
                .toList();
        return new MonsterDealsResponse(zip, active);
    }

    public void clearCache() {
        cache.invalidateAll();
    }

    private String validateZip(String rawZip) {
        String zip = rawZip == null ? "" : rawZip.trim();
        if (!GERMAN_ZIP.matcher(zip).matches()) {
            throw new EntityStateException("Bitte eine gültige 5-stellige Postleitzahl eingeben.");
        }
        return zip;
    }

    private List<MonsterDealDTO> loadCached(String zip) {
        try {
            return cache.get(zip, () -> fetchFromUpstream(zip));
        } catch (ExecutionException | UncheckedExecutionException e) {
            Throwable cause = e.getCause();
            if (cause instanceof ExternalServiceException external) {
                throw external;
            }
            if (cause instanceof RuntimeException runtime) {
                throw runtime;
            }
            throw new ExternalServiceException("Angebote konnten gerade nicht geladen werden.", cause);
        }
    }

    private List<MonsterDealDTO> fetchFromUpstream(String zip) {
        URI uri = URI.create(apiBase
                + "?as=web&limit=" + MAX_RESULTS
                + "&offset=0&q=" + URLEncoder.encode(SEARCH_QUERY, StandardCharsets.UTF_8)
                + "&zipCode=" + zip);

        HttpRequest request = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(8))
                .header("Accept", "application/json")
                .header("x-apikey", apiKey)
                .header("x-clientkey", clientKey)
                .header("User-Agent", "jan-website/1.0")
                .GET()
                .build();

        HttpResponse<String> response;
        try {
            response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ExternalServiceException("Angebote konnten gerade nicht geladen werden.", e);
        } catch (Exception e) {
            log.warn("Marktguru request failed for zip {}: {}", zip, e.getMessage());
            throw new ExternalServiceException("Angebote konnten gerade nicht geladen werden.", e);
        }

        if (response.statusCode() < 200 || response.statusCode() >= 300) {
            log.warn("Marktguru answered HTTP {} for zip {}", response.statusCode(), zip);
            throw new ExternalServiceException("Angebote konnten gerade nicht geladen werden.");
        }

        try {
            return parseDeals(response.body());
        } catch (Exception e) {
            log.warn("Failed to parse Marktguru response for zip {}: {}", zip, e.getMessage());
            throw new ExternalServiceException("Angebote konnten gerade nicht verarbeitet werden.", e);
        }
    }

    private List<MonsterDealDTO> parseDeals(String json) {
        JsonNode root = objectMapper.readTree(json);
        JsonNode results = root.path("results");
        if (!results.isArray()) {
            return List.of();
        }

        LocalDate today = LocalDate.now(clock.withZone(BERLIN));
        Set<Long> seenIds = new HashSet<>();
        List<MonsterDealDTO> deals = new ArrayList<>();

        for (JsonNode item : results) {
            MonsterDealDTO deal = toDeal(item, today);
            if (deal == null) {
                continue;
            }
            if (deal.id() > 0 && !seenIds.add(deal.id())) {
                continue;
            }
            deals.add(deal);
        }

        deals.sort(dealOrder(today));
        return List.copyOf(deals);
    }

    private MonsterDealDTO toDeal(JsonNode item, LocalDate today) {
        if (!isMonsterEnergyOffer(item)) {
            return null;
        }

        Double price = readPositiveDouble(item.get("price"));
        if (price == null) {
            return null;
        }

        String retailer = readRetailer(item);
        if (retailer == null) {
            return null;
        }

        long id = item.path("id").asLong(0L);
        long leafletFlightId = item.path("leafletFlightId").asLong(0L);
        DateRange validity = readValidity(item.get("validityDates"), today);
        if (validity != null && validity.to() != null && validity.to().isBefore(today)) {
            return null;
        }

        String description = cleanText(item.path("description").asString(""));
        Double oldPrice = readPositiveDouble(item.get("oldPrice"));
        Double referencePrice = readPositiveDouble(item.get("referencePrice"));
        String unit = cleanText(item.path("unit").path("shortName").asString(""));
        if (unit.isEmpty()) {
            unit = null;
        }
        Double volume = readPositiveDouble(item.get("volume"));
        Double quantity = readPositiveDouble(item.get("quantity"));
        // Note: Marktguru's JSON field is spelled "requiresLoyalityMembership".
        boolean requiresLoyalty = item.path("requiresLoyalityMembership").asBoolean(false)
                || item.path("requiresLoyaltyMembership").asBoolean(false);

        return new MonsterDealDTO(
                id,
                retailer,
                description,
                price,
                oldPrice,
                referencePrice,
                unit,
                volume,
                quantity,
                requiresLoyalty,
                validity != null && validity.from() != null ? validity.from().toString() : null,
                validity != null && validity.to() != null ? validity.to().toString() : null,
                buildBrochureUrl(leafletFlightId, id)
        );
    }

    private static boolean isMonsterEnergyOffer(JsonNode item) {
        String brandUnique = item.path("brand").path("uniqueName").asString("").toLowerCase(Locale.ROOT);
        String brandName = item.path("brand").path("name").asString("").toLowerCase(Locale.ROOT);
        if (brandUnique.contains("monster") || brandName.contains("monster")) {
            return true;
        }
        String product = item.path("product").path("name").asString("").toLowerCase(Locale.ROOT);
        String description = item.path("description").asString("").toLowerCase(Locale.ROOT);
        String combined = product + " " + description;
        return combined.contains("monster") && combined.contains("energy");
    }

    private static String readRetailer(JsonNode item) {
        JsonNode advertisers = item.get("advertisers");
        if (advertisers == null || !advertisers.isArray() || advertisers.isEmpty()) {
            return null;
        }
        String name = cleanText(advertisers.get(0).path("name").asString(""));
        return name.isEmpty() ? null : name;
    }

    private record DateRange(LocalDate from, LocalDate to) {
    }

    private static DateRange readValidity(JsonNode validityDates, LocalDate today) {
        if (validityDates == null || !validityDates.isArray() || validityDates.isEmpty()) {
            return null;
        }
        DateRange fallback = null;
        for (JsonNode entry : validityDates) {
            LocalDate from = parseBerlinDate(entry.path("from").asString(null));
            LocalDate to = parseBerlinDate(entry.path("to").asString(null));
            DateRange range = new DateRange(from, to);
            if (fallback == null) {
                fallback = range;
            }
            if (to == null || !to.isBefore(today)) {
                return range;
            }
        }
        return fallback;
    }

    private static LocalDate parseBerlinDate(String iso) {
        if (iso == null || iso.isBlank()) {
            return null;
        }
        try {
            return Instant.parse(iso.trim()).atZone(BERLIN).toLocalDate();
        } catch (DateTimeParseException ignored) {
            try {
                return LocalDate.parse(iso.trim());
            } catch (DateTimeParseException ignoredAgain) {
                return null;
            }
        }
    }

    private static String buildBrochureUrl(long leafletFlightId, long offerId) {
        if (leafletFlightId > 0) {
            return "https://www.marktguru.de/flights/" + leafletFlightId;
        }
        if (offerId > 0) {
            return "https://www.marktguru.de/offers/" + offerId;
        }
        return FALLBACK_SEARCH_URL;
    }

    private static Double readPositiveDouble(JsonNode node) {
        if (node == null || node.isNull() || !node.isNumber()) {
            return null;
        }
        double value = node.asDouble();
        return Double.isFinite(value) && value > 0 ? value : null;
    }

    private static String cleanText(String raw) {
        if (raw == null) {
            return "";
        }
        return raw.replaceAll("\\s+", " ").trim();
    }

    private static boolean isExpired(MonsterDealDTO deal, LocalDate today) {
        if (deal.validTo() == null) {
            return false;
        }
        try {
            return LocalDate.parse(deal.validTo()).isBefore(today);
        } catch (DateTimeParseException ignored) {
            return false;
        }
    }

    private static boolean isUpcoming(MonsterDealDTO deal, LocalDate today) {
        if (deal.validFrom() == null) {
            return false;
        }
        try {
            return LocalDate.parse(deal.validFrom()).isAfter(today);
        } catch (DateTimeParseException ignored) {
            return false;
        }
    }

    private static double effectiveUnitPrice(MonsterDealDTO deal) {
        if (deal.quantity() != null && deal.quantity() > 1.0) {
            return deal.price() / deal.quantity();
        }
        return deal.price();
    }

    private static Comparator<MonsterDealDTO> dealOrder(LocalDate today) {
        return Comparator
                .comparingInt((MonsterDealDTO d) -> isUpcoming(d, today) ? 1 : 0)
                .thenComparing(d -> isUpcoming(d, today) && d.validFrom() != null ? d.validFrom() : "")
                .thenComparingDouble(MonsterDealsService::effectiveUnitPrice)
                .thenComparingDouble(MonsterDealDTO::price)
                .thenComparing(MonsterDealDTO::retailer, String.CASE_INSENSITIVE_ORDER);
    }
}
