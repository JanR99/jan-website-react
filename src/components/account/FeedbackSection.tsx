import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ExternalLink, MessageSquare, RotateCcw, Trash2 } from "lucide-react";
import PermissionGate from "./PermissionGate";
import FeedbackController from "../../controller/FeedbackController";
import { handleApiError } from "../../controller/util/ErrorHandler";
import { feedbackDate, githubIssueUrl } from "../../utils/feedback";
import { setOpenFeedbackCount } from "../../hooks/useOpenFeedbackCount";
import ConfirmDeleteDialog from "../ui/ConfirmDeleteDialog";
import FormError from "../ui/FormError";
import LoadError from "../ui/LoadError";
import Spinner from "../ui/Spinner";

/** The feedback of the users: read it, turn it into a GitHub issue, mark it as done or delete it. */
export default function FeedbackSection() {
    return <PermissionGate permission="MANAGE_FEEDBACK"><FeedbackList /></PermissionGate>;
}

function FeedbackList() {
    const [items, setItems] = useState<FeedbackDTO[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [toDelete, setToDelete] = useState<FeedbackDTO | null>(null);

    // state is only set in the callbacks, once the list has arrived
    const load = useCallback(() => FeedbackController.list().then((list) => {
        setItems(list);
        setError(null);
        setOpenFeedbackCount(list.filter((feedback) => !feedback.done).length);
    }, (err) => {
        setError(handleApiError(err));
    }), []);

    useEffect(() => {
        void load();
    }, [load]);

    function retry() {
        setError(null);
        void load();
    }

    async function toggleDone(feedback: FeedbackDTO) {
        setError(null);
        try {
            await FeedbackController.setDone(feedback.id, !feedback.done);
            await load();
        } catch (err) {
            setError(handleApiError(err));
        }
    }

    if (error && items === null) {
        return <LoadError message={`Das Feedback konnte nicht geladen werden. ${error}`} onRetry={retry} />;
    }

    if (items === null) {
        return <Spinner />;
    }

    return (
        <div className="account-stack">
            <FormError message={error} />

            {items.length === 0 ? (
                <div className="card empty-state">
                    <span className="empty-state-icon"><MessageSquare size={26} /></span>
                    <h3>Noch kein Feedback</h3>
                    <p>Angemeldete Nutzer können über „Feedback geben“ unten auf jeder Seite schreiben.</p>
                </div>
            ) : (
                items.map((feedback) => (
                    <article key={feedback.id} className={`card card-pad feedback-item${feedback.done ? " is-done" : ""}`}>
                        <div className="account-card-head">
                            <div className="feedback-meta">
                                <strong>{feedback.userName || "Unbekannt"}</strong>
                                <span className="muted">{feedback.userEmail}</span>
                                <small className="muted">
                                    {feedbackDate(feedback.createdAt)}
                                    {feedback.page
                                        ? <> · <Link to={feedback.page}>{feedback.page}</Link></>
                                        : " · Seite unbekannt"}
                                </small>
                            </div>
                            {feedback.done && <span className="badge">erledigt</span>}
                        </div>
                        <p className="feedback-text">{feedback.text}</p>
                        <div className="feedback-actions">
                            <a
                                className="btn btn-secondary btn-sm"
                                href={githubIssueUrl(feedback)}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Öffnet GitHubs Formular mit Titel und Text; Name und E-Mail stehen nicht drin"
                            >
                                <ExternalLink size={16} />
                                Als GitHub-Issue öffnen
                            </a>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => toggleDone(feedback)}>
                                {feedback.done ? <RotateCcw size={16} /> : <Check size={16} />}
                                {feedback.done ? "Wieder öffnen" : "Erledigt"}
                            </button>
                            <button
                                type="button"
                                className="btn btn-ghost btn-sm recipe-admin-delete"
                                onClick={() => setToDelete(feedback)}
                            >
                                <Trash2 size={16} />
                                Löschen
                            </button>
                        </div>
                    </article>
                ))
            )}

            <DeleteDialog
                feedback={toDelete}
                onClose={() => setToDelete(null)}
                onDeleted={() => {
                    setToDelete(null);
                    void load();
                }}
            />
        </div>
    );
}

function DeleteDialog({ feedback, onClose, onDeleted }: {
    feedback: FeedbackDTO | null;
    onClose: () => void;
    onDeleted: () => void;
}) {
    async function confirm() {
        if (!feedback) return;
        await FeedbackController.delete(feedback.id);
        onDeleted();
    }

    return (
        <ConfirmDeleteDialog open={feedback !== null} title="Feedback löschen?" onClose={onClose} onConfirm={confirm}>
            <p className="muted">Das Feedback von {feedback?.userName || "Unbekannt"} wird dauerhaft gelöscht.</p>
        </ConfirmDeleteDialog>
    );
}
