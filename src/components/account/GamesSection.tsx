import { Link } from "react-router-dom";
import { Gamepad2 } from "lucide-react";
import { useCrosswordStats, useKanaStats, useKanjiStats, useVocabStats } from "../../hooks/useGameStats";
import { useKanaMistakes, useKanjiMistakes, useVocabMistakes } from "../../hooks/useGameMistakes";
import CrosswordStatsTable from "../games/CrosswordStatsTable";
import KanaStatsTable from "../games/KanaStatsTable";
import KanjiStatsTable from "../games/KanjiStatsTable";
import MistakesList from "../games/MistakesList";
import VocabStatsTable from "../games/VocabStatsTable";
import {
    CROSSWORD_PATH, KANA_PATH, KANA_PRACTICE_PATH, KANJI_PATH, KANJI_PRACTICE_PATH, VOCAB_PATH, VOCAB_PRACTICE_PATH,
} from "../games/paths";
import { kanaItem, kanjiItem, vocabItem } from "../games/readingItems";
import LoadError from "../ui/LoadError";
import Spinner from "../ui/Spinner";

/** The account's numbers in the games; a game shows up once it has been played. */
export default function GamesSection() {
    const crossword = useCrosswordStats();
    const kanji = useKanjiStats();
    const kanjiMistakes = useKanjiMistakes();
    const kana = useKanaStats();
    const kanaMistakes = useKanaMistakes();
    const vocab = useVocabStats();
    const vocabMistakes = useVocabMistakes();

    const settled =
        (crossword.stats !== null || crossword.failed)
        && (kanji.stats !== null || kanji.failed)
        && (kanjiMistakes.mistakes !== null || kanjiMistakes.failed)
        && (kana.stats !== null || kana.failed)
        && (kanaMistakes.mistakes !== null || kanaMistakes.failed)
        && (vocab.stats !== null || vocab.failed)
        && (vocabMistakes.mistakes !== null || vocabMistakes.failed);

    if (!settled) {
        return <Spinner />;
    }

    const allStatsFailed = crossword.failed && kanji.failed && kana.failed && vocab.failed;
    if (allStatsFailed) {
        const retryAll = () => {
            crossword.reload();
            kanji.reload();
            if (kanjiMistakes.failed) kanjiMistakes.reload();
            kana.reload();
            if (kanaMistakes.failed) kanaMistakes.reload();
            vocab.reload();
            if (vocabMistakes.failed) vocabMistakes.reload();
        };
        return <LoadError message="Deine Bilanz konnte nicht geladen werden." onRetry={retryAll} />;
    }

    const anyFailed =
        crossword.failed || kanji.failed || kanjiMistakes.failed
        || kana.failed || kanaMistakes.failed
        || vocab.failed || vocabMistakes.failed;

    const playedCrossword = crossword.stats !== null && (crossword.stats.solved > 0 || crossword.stats.words > 0);
    const playedKanji = (kanji.stats !== null && kanji.stats.rounds > 0) || (kanjiMistakes.mistakes !== null && kanjiMistakes.mistakes.length > 0);
    const playedKana = (kana.stats !== null && kana.stats.rounds > 0) || (kanaMistakes.mistakes !== null && kanaMistakes.mistakes.length > 0);
    const playedVocab = (vocab.stats !== null && vocab.stats.rounds > 0) || (vocabMistakes.mistakes !== null && vocabMistakes.mistakes.length > 0);

    if (!anyFailed && !playedCrossword && !playedKanji && !playedKana && !playedVocab) {
        return (
            <div className="card empty-state">
                <span className="empty-state-icon"><Gamepad2 size={26} /></span>
                <h3>Noch nichts gespielt</h3>
                <p>Spiel ein Kreuzworträtsel oder eine Runde „Kana lesen“, „Kanji lesen“ oder „Vokabeln“, dann siehst du hier deine Bilanz.</p>
                <p className="account-games-play">
                    <Link to={CROSSWORD_PATH} className="btn">Zum Kreuzworträtsel</Link>
                    <Link to={KANA_PATH} className="btn btn-secondary">Zu „Kana lesen“</Link>
                    <Link to={KANJI_PATH} className="btn btn-secondary">Zu „Kanji lesen“</Link>
                    <Link to={VOCAB_PATH} className="btn btn-secondary">Zu „Vokabeln“</Link>
                </p>
            </div>
        );
    }

    return (
        <>
            {crossword.failed ? (
                <LoadError message="Deine Bilanz für „Kreuzworträtsel“ konnte nicht geladen werden." onRetry={crossword.reload} />
            ) : playedCrossword && crossword.stats && (
                <>
                    <CrosswordStatsTable stats={crossword.stats} title="Kreuzworträtsel" />
                    <p className="account-games-play">
                        <Link to={CROSSWORD_PATH} className="btn">Weiterspielen</Link>
                    </p>
                </>
            )}

            {kana.failed ? (
                <LoadError message="Deine Bilanz für „Kana lesen“ konnte nicht geladen werden." onRetry={kana.reload} />
            ) : (playedKana || kanaMistakes.failed) && (
                <>
                    {kana.stats && (playedKana || kana.stats.rounds > 0) && <KanaStatsTable stats={kana.stats} title="Kana lesen" />}
                    {kanaMistakes.failed ? (
                        <LoadError message="Deine Fehlerliste für „Kana lesen“ konnte nicht geladen werden." onRetry={kanaMistakes.reload} />
                    ) : kanaMistakes.mistakes && kanaMistakes.mistakes.length > 0 && (
                        <MistakesList
                            mistakes={kanaMistakes.mistakes.map(({ kana, wrong, rightInRow }) => ({ ...kanaItem(kana), wrong, rightInRow }))}
                            intro="Zeichen, die du falsch gelesen hast. Zweimal in Folge richtig, und ein Zeichen ist wieder runter."
                            practicePath={KANA_PRACTICE_PATH}
                            onRemove={kanaMistakes.remove}
                        />
                    )}
                    {playedKana && (
                        <p className="account-games-play">
                            <Link to={KANA_PATH} className="btn">Weiterspielen</Link>
                        </p>
                    )}
                </>
            )}

            {kanji.failed ? (
                <LoadError message="Deine Bilanz für „Kanji lesen“ konnte nicht geladen werden." onRetry={kanji.reload} />
            ) : (playedKanji || kanjiMistakes.failed) && (
                <>
                    {kanji.stats && (playedKanji || kanji.stats.rounds > 0) && <KanjiStatsTable stats={kanji.stats} title="Kanji lesen" />}
                    {kanjiMistakes.failed ? (
                        <LoadError message="Deine Fehlerliste für „Kanji lesen“ konnte nicht geladen werden." onRetry={kanjiMistakes.reload} />
                    ) : kanjiMistakes.mistakes && kanjiMistakes.mistakes.length > 0 && (
                        <MistakesList
                            mistakes={kanjiMistakes.mistakes.map(({ word, reading, meaning, wrong, rightInRow }) => ({
                                ...kanjiItem({ k: word, r: reading, en: meaning }),
                                wrong,
                                rightInRow,
                            }))}
                            intro="Wörter, die du falsch gelesen hast. Zweimal in Folge richtig, und ein Wort ist wieder runter."
                            practicePath={KANJI_PRACTICE_PATH}
                            onRemove={kanjiMistakes.remove}
                        />
                    )}
                    {playedKanji && (
                        <p className="account-games-play">
                            <Link to={KANJI_PATH} className="btn">Weiterspielen</Link>
                        </p>
                    )}
                </>
            )}

            {vocab.failed ? (
                <LoadError message="Deine Bilanz für „Vokabeln“ konnte nicht geladen werden." onRetry={vocab.reload} />
            ) : (playedVocab || vocabMistakes.failed) && (
                <>
                    {vocab.stats && (playedVocab || vocab.stats.rounds > 0) && <VocabStatsTable stats={vocab.stats} title="Vokabeln" />}
                    {vocabMistakes.failed ? (
                        <LoadError message="Deine Fehlerliste für „Vokabeln“ konnte nicht geladen werden." onRetry={vocabMistakes.reload} />
                    ) : vocabMistakes.mistakes && vocabMistakes.mistakes.length > 0 && (
                        <MistakesList
                            mistakes={vocabMistakes.mistakes.map(({ word, reading, meaning, wrong, rightInRow }) => ({
                                ...vocabItem({ word, reading, meaning }),
                                wrong,
                                rightInRow,
                            }))}
                            intro="Wörter, deren Bedeutung du nicht wusstest. Zweimal in Folge richtig, und ein Wort ist wieder runter."
                            practicePath={VOCAB_PRACTICE_PATH}
                            onRemove={vocabMistakes.remove}
                        />
                    )}
                    {playedVocab && (
                        <p className="account-games-play">
                            <Link to={VOCAB_PATH} className="btn">Weiterspielen</Link>
                        </p>
                    )}
                </>
            )}
        </>
    );
}
