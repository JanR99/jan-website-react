package de.jan.deals;

/**
 * A single Monster Energy offer at a German retailer for a postal code.
 * Dates are ISO local dates (YYYY-MM-DD) in Europe/Berlin time, or null if not provided.
 */
public record MonsterDealDTO(
        long id,
        String retailer,
        String description,
        double price,
        Double oldPrice,
        Double referencePrice,
        String unit,
        Double volume,
        Double quantity,
        boolean requiresLoyalty,
        String validFrom,
        String validTo,
        String brochureUrl
) {
}
