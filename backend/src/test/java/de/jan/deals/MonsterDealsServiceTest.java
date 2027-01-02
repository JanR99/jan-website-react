package de.jan.deals;

import com.sun.net.httpserver.HttpServer;
import de.jan.controller.response.MonsterDealsResponse;
import de.jan.exceptions.EntityStateException;
import de.jan.exceptions.ExternalServiceException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

/** Tests MonsterDealsService against a local HTTP stub standing in for Marktguru. */
class MonsterDealsServiceTest {

    private record ReceivedRequest(String query, String apiKey, String clientKey) {
    }

    private static final Clock FIXED_CLOCK = Clock.fixed(
            Instant.parse("2027-01-02T12:00:00Z"),
            ZoneId.of("Europe/Berlin")
    );

    private HttpServer server;
    private final List<ReceivedRequest> requests = new CopyOnWriteArrayList<>();
    private final AtomicInteger status = new AtomicInteger(200);
    private final AtomicReference<String> responseBody = new AtomicReference<>("{\"results\":[]}");

    @BeforeEach
    void startServer() throws IOException {
        server = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        server.createContext("/api/v1/offers/search", exchange -> {
            requests.add(new ReceivedRequest(
                    exchange.getRequestURI().getRawQuery(),
                    exchange.getRequestHeaders().getFirst("x-apikey"),
                    exchange.getRequestHeaders().getFirst("x-clientkey")
            ));
            byte[] body = responseBody.get().getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(status.get(), body.length);
            try (OutputStream out = exchange.getResponseBody()) {
                out.write(body);
            }
        });
        server.start();
    }

    @AfterEach
    void stopServer() {
        server.stop(0);
    }

    private MonsterDealsService service(Clock clock) {
        String base = "http://localhost:" + server.getAddress().getPort() + "/api/v1/offers/search";
        return new MonsterDealsService(base, "test-api-key", "test-client-key", HttpClient.newHttpClient(), clock);
    }

    @Test
    void rejectsInvalidPostalCodesWithoutCallingUpstream() {
        MonsterDealsService svc = service(FIXED_CLOCK);

        assertThrows(EntityStateException.class, () -> svc.findDeals(null));
        assertThrows(EntityStateException.class, () -> svc.findDeals(""));
        assertThrows(EntityStateException.class, () -> svc.findDeals("1234"));
        assertThrows(EntityStateException.class, () -> svc.findDeals("123456"));
        assertThrows(EntityStateException.class, () -> svc.findDeals("1011a"));
        assertTrue(requests.isEmpty());
    }

    @Test
    void parsesFiltersSortsAndConvertsBerlinDates() {
        responseBody.set("""
                {
                  "results": [
                    {
                      "id": 1001,
                      "brand": { "name": "Monster Energy", "uniqueName": "monster-energy" },
                      "advertisers": [{ "name": "PENNY" }],
                      "description": "Versch. Sorten 0,5 l",
                      "price": 0.99,
                      "oldPrice": null,
                      "referencePrice": 1.98,
                      "volume": 0.5,
                      "quantity": 1,
                      "requiresLoyalityMembership": true,
                      "leafletFlightId": 5001,
                      "validityDates": [{ "from": "2026-12-27T23:00:00Z", "to": "2027-01-02T22:59:59Z" }],
                      "unit": { "shortName": "l" }
                    },
                    {
                      "id": 1002,
                      "brand": { "name": "Monster Energy", "uniqueName": "monster-energy" },
                      "advertisers": [{ "name": "Netto Marken-Discount" }],
                      "description": "0,5 Liter   zzgl. Pfand",
                      "price": 0.77,
                      "oldPrice": 1.49,
                      "referencePrice": 1.54,
                      "volume": 0.5,
                      "quantity": 1,
                      "requiresLoyalityMembership": false,
                      "leafletFlightId": 5002,
                      "validityDates": [{ "from": "2026-12-27T23:00:00Z", "to": "2027-01-02T22:59:59Z" }],
                      "unit": { "shortName": "l" }
                    },
                    {
                      "id": 1002,
                      "brand": { "name": "Monster Energy", "uniqueName": "monster-energy" },
                      "advertisers": [{ "name": "Netto Marken-Discount" }],
                      "description": "duplicate id should be ignored",
                      "price": 0.77,
                      "leafletFlightId": 5002
                    },
                    {
                      "id": 1003,
                      "brand": { "name": "Monster Energy", "uniqueName": "monster-energy" },
                      "advertisers": [{ "name": "ALDI NORD" }],
                      "description": "10x0,5-L-Dose",
                      "price": 8.89,
                      "volume": 0.5,
                      "quantity": 10,
                      "leafletFlightId": 0,
                      "validityDates": [{ "from": "2027-01-06T23:00:00Z", "to": "2027-01-09T22:59:59Z" }],
                      "unit": { "shortName": "l" }
                    },
                    {
                      "id": 1004,
                      "brand": { "name": "Monster Energy", "uniqueName": "monster-energy" },
                      "advertisers": [{ "name": "Expired Market" }],
                      "description": "Old offer",
                      "price": 0.69,
                      "leafletFlightId": 5004,
                      "validityDates": [{ "from": "2026-12-20T23:00:00Z", "to": "2026-12-25T22:59:59Z" }]
                    },
                    {
                      "id": 1005,
                      "brand": { "name": "Red Bull", "uniqueName": "red-bull" },
                      "advertisers": [{ "name": "REWE" }],
                      "description": "Energy Drink",
                      "price": 0.88,
                      "leafletFlightId": 5005,
                      "validityDates": [{ "from": "2026-12-27T23:00:00Z", "to": "2027-01-02T22:59:59Z" }]
                    }
                  ]
                }
                """);

        MonsterDealsResponse response = service(FIXED_CLOCK).findDeals(" 10115 ");

        assertEquals("10115", response.zip());
        assertEquals(3, response.deals().size());

        // Active cheapest first (Netto 0.77 -> PENNY 0.99 -> upcoming ALDI 8.89)
        MonsterDealDTO netto = response.deals().get(0);
        assertEquals("Netto Marken-Discount", netto.retailer());
        assertEquals(0.77, netto.price(), 0.001);
        assertEquals(1.49, netto.oldPrice(), 0.001);
        assertEquals("0,5 Liter zzgl. Pfand", netto.description());
        assertEquals("2026-12-28", netto.validFrom());
        assertEquals("2027-01-02", netto.validTo());
        assertEquals("https://www.marktguru.de/flights/5002", netto.brochureUrl());
        assertFalse(netto.requiresLoyalty());

        MonsterDealDTO penny = response.deals().get(1);
        assertEquals("PENNY", penny.retailer());
        assertTrue(penny.requiresLoyalty());

        MonsterDealDTO aldi = response.deals().get(2);
        assertEquals("ALDI NORD", aldi.retailer());
        assertEquals(10.0, aldi.quantity());
        assertEquals("2027-01-07", aldi.validFrom());
        assertEquals("2027-01-09", aldi.validTo());
        assertEquals("https://www.marktguru.de/offers/1003", aldi.brochureUrl());

        assertEquals(1, requests.size());
        assertEquals("test-api-key", requests.getFirst().apiKey());
        assertEquals("test-client-key", requests.getFirst().clientKey());
        assertTrue(requests.getFirst().query().contains("zipCode=10115"));
        assertTrue(requests.getFirst().query().contains("q=Monster+Energy"));
    }

    @Test
    void cachesResultsPerPostalCode() {
        MonsterDealsService svc = service(FIXED_CLOCK);

        svc.findDeals("10115");
        svc.findDeals("10115");
        assertEquals(1, requests.size());

        svc.findDeals("80331");
        assertEquals(2, requests.size());

        svc.clearCache();
        svc.findDeals("10115");
        assertEquals(3, requests.size());
    }

    @Test
    void upstreamFailureThrowsExternalServiceExceptionAndIsNotCached() {
        MonsterDealsService svc = service(FIXED_CLOCK);
        status.set(502);

        assertThrows(ExternalServiceException.class, () -> svc.findDeals("10115"));
        assertEquals(1, requests.size());

        status.set(200);
        MonsterDealsResponse recovered = svc.findDeals("10115");
        assertEquals(2, requests.size());
        assertTrue(recovered.deals().isEmpty());
    }

    @Test
    void malformedJsonThrowsExternalServiceException() {
        responseBody.set("not-json");
        MonsterDealsService svc = service(FIXED_CLOCK);

        assertThrows(ExternalServiceException.class, () -> svc.findDeals("10115"));
    }
}
