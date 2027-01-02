package de.jan.controller.response;

import de.jan.deals.MonsterDealDTO;

import java.util.List;

/** Monster Energy offers found for the requested German postal code. */
public record MonsterDealsResponse(
        String zip,
        List<MonsterDealDTO> deals
) {
}
