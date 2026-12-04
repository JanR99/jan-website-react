import { Link } from "react-router-dom";
import { Images } from "lucide-react";
import TravelController from "../../controller/TravelController";
import { useApi } from "../../hooks/useApi";
import { folderCountry, foldersByYear, photoCountLabel, travelFolderPath, tripMonths } from "../../utils/travel";
import "../../styles/Travel.css";

/** All trips on a line, grouped by the year they started, the newest first and the ones without a date last. */
export default function TravelTimeline({ folders }: { folders: TravelFolder[] }) {
    const apis = useApi();

    return (
        <ol className="travel-timeline">
            {foldersByYear(folders).map(({ year, folders: trips }) => (
                <li key={year ?? "none"} className="travel-timeline-year">
                    <h2>{year ?? "Ohne Datum"}</h2>
                    <ul>
                        {trips.map((folder) => {
                            const details = [folderCountry(folder), tripMonths(folder), photoCountLabel(folder.photos.length)]
                                .filter(Boolean)
                                .join(" · ");
                            return (
                                <li key={folder.id}>
                                    <Link to={travelFolderPath(folder)} className="travel-timeline-trip">
                                        {folder.coverPhotoId !== null ? (
                                            apis && <img src={TravelController.photoUrl(apis, folder.coverPhotoId, true)} alt="" loading="lazy" />
                                        ) : (
                                            <span className="travel-timeline-empty" aria-hidden="true"><Images size={20} /></span>
                                        )}
                                        <span>
                                            <strong>{folder.name}</strong>
                                            <span className="muted">{details}</span>
                                        </span>
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                </li>
            ))}
        </ol>
    );
}
