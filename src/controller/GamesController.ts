import { apiClient } from "./APIClient.ts";

export default class GamesController {

    /** Needs a login; the numbers of the logged-in user. */
    static getCrosswordStats(): Promise<CrosswordStats> {
        return apiClient.get<CrosswordStats>("/api/games/crossword/stats");
    }

    /** Needs a login; returns the numbers including this crossword. */
    static recordCrosswordResult(result: CrosswordResult): Promise<CrosswordStats> {
        return apiClient.post<CrosswordStats>("/api/games/crossword/result", { body: result });
    }

    /** Needs a login; the "Kanji lesen" numbers of the logged-in user. */
    static getKanjiStats(): Promise<KanjiStats> {
        return apiClient.get<KanjiStats>("/api/games/kanji/stats");
    }

    /** Needs a login; returns the numbers including this round. */
    static recordKanjiResult(result: KanjiResult): Promise<KanjiStats> {
        return apiClient.post<KanjiStats>("/api/games/kanji/result", { body: result });
    }

    /** Needs a login; the "Kanji lesen" mistakes of the logged-in user, most often wrong first. */
    static getKanjiMistakes(): Promise<KanjiMistake[]> {
        return apiClient.get<KanjiMistake[]>("/api/games/kanji/mistakes");
    }

    /** Needs a login; takes a word off the list of mistakes and returns the rest. */
    static deleteKanjiMistake(word: string): Promise<KanjiMistake[]> {
        return apiClient.delete<KanjiMistake[]>("/api/games/kanji/mistakes", { word });
    }

    /** Needs a login; the "Kana lesen" numbers of the logged-in user. */
    static getKanaStats(): Promise<KanaStats> {
        return apiClient.get<KanaStats>("/api/games/kana/stats");
    }

    /** Needs a login; returns the numbers including this round. */
    static recordKanaResult(result: KanaResult): Promise<KanaStats> {
        return apiClient.post<KanaStats>("/api/games/kana/result", { body: result });
    }

    /** Needs a login; the "Kana lesen" mistakes of the logged-in user, most often wrong first. */
    static getKanaMistakes(): Promise<KanaMistake[]> {
        return apiClient.get<KanaMistake[]>("/api/games/kana/mistakes");
    }

    /** Needs a login; takes a character off the list of mistakes and returns the rest. */
    static deleteKanaMistake(kana: string): Promise<KanaMistake[]> {
        return apiClient.delete<KanaMistake[]>("/api/games/kana/mistakes", { kana });
    }

    /** Needs a login; the "Vokabeln" numbers of the logged-in user. */
    static getVocabStats(): Promise<VocabStats> {
        return apiClient.get<VocabStats>("/api/games/vocab/stats");
    }

    /** Needs a login; the words the user has had at the level, with their boxes. */
    static getVocabCards(level: string): Promise<VocabCard[]> {
        return apiClient.get<VocabCard[]>("/api/games/vocab/cards", { level });
    }

    /** Needs a login; moves the words of the round to their new boxes and returns the numbers including it. */
    static recordVocabResult(result: VocabResult): Promise<VocabStats> {
        return apiClient.post<VocabStats>("/api/games/vocab/result", { body: result });
    }

    /** Needs a login; the "Vokabeln" mistakes of the logged-in user, most often wrong first. */
    static getVocabMistakes(): Promise<VocabMistake[]> {
        return apiClient.get<VocabMistake[]>("/api/games/vocab/mistakes");
    }

    /** Needs a login; takes a word off the list of mistakes and returns the rest. */
    static deleteVocabMistake(word: string): Promise<VocabMistake[]> {
        return apiClient.delete<VocabMistake[]>("/api/games/vocab/mistakes", { word });
    }
}
