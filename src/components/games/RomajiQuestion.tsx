import { useEffect, useRef, useState } from "react";
import type { MouseEvent, SubmitEvent } from "react";
import { ArrowRight, Check } from "lucide-react";
import type { Answer } from "./kanji/rounds";

/**
 * A character or word in large with a line below it; its reading is typed in romaji. The same field stays for
 * the whole round, so the keyboard on a phone stays open, and is emptied for the next question.
 * Used by "Kana lesen" and "Kanji lesen".
 */
export default function RomajiQuestion({ prompt, hint, answer, last, onAnswer, onNext }: {
    /** what is read, like か or 本 */
    prompt: string;
    /** the line below it, like "Hiragana" or the meaning of the word */
    hint: string;
    /** the answer to this question, once given */
    answer: Answer | null;
    /** the last question of the round: "Ergebnis" instead of "Weiter" */
    last: boolean;
    onAnswer: (typed: string) => void;
    onNext: () => void;
}) {
    const [typed, setTyped] = useState("");
    const [answered, setAnswered] = useState(answer !== null);
    if (answered !== (answer !== null)) {
        setAnswered(answer !== null);
        if (answer === null) setTyped("");
    }
    const inputRef = useRef<HTMLInputElement>(null);

    // the field keeps the focus, also after "Weiß ich nicht": Enter checks, then goes on to the next question
    useEffect(() => {
        inputRef.current?.focus({ preventScroll: true });
    }, [answer]);

    // a tap on a button would take the focus from the field and close the keyboard
    const keepFocus = (event: MouseEvent) => event.preventDefault();

    const submit = (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (answer) onNext();
        else if (typed.trim()) onAnswer(typed.trim());
    };

    return (
        <>
            <p className="kanji-word" lang="ja">{prompt}</p>
            <p className="kanji-meaning">{hint}</p>

            <form className="kanji-form" onSubmit={submit}>
                <input
                    ref={inputRef}
                    className={`input kanji-input${answer ? (answer.right ? " is-right" : " is-wrong") : ""}`}
                    type="text"
                    value={typed}
                    onChange={(event) => !answer && setTyped(event.target.value)}
                    aria-readonly={answer !== null}
                    placeholder="Lesung in Romaji"
                    aria-label="Lesung in Romaji"
                    autoComplete="off"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="enter"
                />
                {answer ? (
                    <button type="submit" className="btn" onMouseDown={keepFocus}>
                        {last ? "Ergebnis" : <>Weiter <ArrowRight size={16} /></>}
                    </button>
                ) : (
                    <>
                        <button type="submit" className="btn" disabled={!typed.trim()} onMouseDown={keepFocus}>
                            <Check size={16} /> Prüfen
                        </button>
                        <button type="button" className="btn btn-secondary" onMouseDown={keepFocus} onClick={() => onAnswer("")}>
                            Weiß ich nicht
                        </button>
                    </>
                )}
            </form>
        </>
    );
}
