package de.jan.games.repository;

import de.jan.controller.requests.VocabResultRequest;
import de.jan.games.VocabCard;
import de.jan.games.VocabProgress;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class VocabStatsRepositoryTest {

    private static VocabResultRequest.Word word(String text) {
        return new VocabResultRequest.Word(text, "", "");
    }

    @Test
    void moveCards_capsNewCardsAtMax_whileStillUpdatingExistingOnes() {
        VocabProgress progress = new VocabProgress(1L, "A1");
        long now = 1_000_000L;

        VocabStatsRepository.moveCards(progress, List.of(word("本"), word("日")), List.of(true, true), now, 2);
        assertEquals(2, progress.getCards().size());

        // "月" exceeds the cap and is skipped, while existing "本" still moves up a box
        VocabStatsRepository.moveCards(progress, List.of(word("月"), word("本")), List.of(true, true), now + 1000, 2);

        assertEquals(2, progress.getCards().size());
        VocabCard hon = progress.getCards().stream().filter(c -> c.getWord().equals("本")).findFirst().orElseThrow();
        assertEquals(2, hon.getBox());
    }
}
