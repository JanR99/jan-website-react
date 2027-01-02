package de.jan.controller;

import de.jan.controller.response.MonsterDealsResponse;
import de.jan.deals.MonsterDealsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Current supermarket and discounter deals for Monster Energy by German postal code. */
@Tag(name = "deals")
@RestController
@RequestMapping("/api/deals")
public class DealsController {

    private final MonsterDealsService monsterDealsService;

    private static final String GET_MONSTER_DEALS = "getMonsterDeals";

    public DealsController(MonsterDealsService monsterDealsService) {
        this.monsterDealsService = monsterDealsService;
    }

    @Operation(operationId = GET_MONSTER_DEALS)
    @GetMapping("/monster")
    public ResponseEntity<MonsterDealsResponse> getMonsterDeals(
            @RequestParam(name = "zip", required = false) String zip
    ) {
        return ResponseEntity.ok(monsterDealsService.findDeals(zip));
    }
}
