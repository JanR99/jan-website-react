package de.jan.controller;

import de.jan.controller.response.MonsterDealsResponse;
import de.jan.deals.MonsterDealDTO;
import de.jan.exceptions.ExternalServiceException;
import de.jan.testsupport.ControllerTest;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import java.util.List;

import static org.mockito.Mockito.doReturn;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class DealsControllerTest extends ControllerTest {

    @Test
    void invalidOrMissingZip_returns400() throws Exception {
        mockMvc.perform(get("/api/deals/monster"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/deals/monster").param("zip", "123"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/deals/monster").param("zip", "abcde"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void validZip_returnsDealsJsonWithoutLogin() throws Exception {
        MonsterDealDTO deal = new MonsterDealDTO(
                42L,
                "Netto Marken-Discount",
                "versch. Sorten 0,5 l",
                0.77,
                1.49,
                1.54,
                "l",
                0.5,
                1.0,
                false,
                "2026-12-28",
                "2027-01-02",
                "https://www.marktguru.de/flights/307653"
        );
        doReturn(new MonsterDealsResponse("10115", List.of(deal)))
                .when(monsterDealsService).findDeals("10115");

        mockMvc.perform(get("/api/deals/monster").param("zip", "10115"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.zip").value("10115"))
                .andExpect(jsonPath("$.deals[0].retailer").value("Netto Marken-Discount"))
                .andExpect(jsonPath("$.deals[0].price").value(0.77))
                .andExpect(jsonPath("$.deals[0].brochureUrl").value("https://www.marktguru.de/flights/307653"));
    }

    @Test
    void upstreamError_returns503() throws Exception {
        doThrow(new ExternalServiceException("Angebote konnten gerade nicht geladen werden."))
                .when(monsterDealsService).findDeals("10115");

        mockMvc.perform(get("/api/deals/monster").param("zip", "10115"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(content().string("Angebote konnten gerade nicht geladen werden."));
    }

    @Test
    void rateLimit_blocksExcessiveRequestsFromSameIp() throws Exception {
        for (int i = 0; i < 20; i++) {
            mockMvc.perform(get("/api/deals/monster").param("zip", "123"))
                    .andExpect(status().isBadRequest());
        }

        mockMvc.perform(get("/api/deals/monster").param("zip", "123"))
                .andExpect(status().isTooManyRequests());
    }
}
