import PageHeader from "./layout/PageHeader";

export default function PrivacyPage() {
    return (
        <div className="container privacy">
            <PageHeader title="Datenschutz" back={{ to: "/", label: "Zur Startseite" }} />

            <div className="card card-pad privacy-text">
                <h2>Keine Cookies, kein Tracking</h2>
                <p>
                    Diese Website setzt keine Cookies und verwendet keine Analyse-, Tracking- oder Werbedienste.
                    Im Speicher deines Browsers (Local Storage / Session Storage) wird nur abgelegt, was für
                    Funktionen nötig ist, die du selbst nutzt:
                </p>
                <ul>
                    <li>deine Anmeldung, solange du angemeldet bist (mit „Angemeldet bleiben“ bis zu 30 Tage, sonst bis der Tab geschlossen wird),</li>
                    <li>ob du die helle oder dunkle Darstellung gewählt hast,</li>
                    <li>eine Kopie der Seite, der Rezepte und bereits angesehener Bilder, damit die Seite auch offline funktioniert,</li>
                    <li>dass dein Besuch schon gezählt wurde, bis der Tab geschlossen wird (siehe unten),</li>
                    <li>deine zuletzt gesuchte Postleitzahl für die Monster-Energy-Angebote,</li>
                    <li>wenn du die Android-App nutzt: deren installierte Versionsnummer sowie kurzzeitig das Ergebnis der Update-Prüfung, bis die App geschlossen wird.</li>
                </ul>
                <p>Du kannst diese Daten jederzeit über die Einstellungen deines Browsers löschen.</p>

                <h2>Besucherzählung</h2>
                <p>
                    Ich zähle, wie oft die Website besucht wird und welche Seiten dabei aufgerufen werden, je Tag.
                    Gespeichert werden nur diese Zahlen, keine IP-Adresse, keine Cookies und nichts, womit sich ein
                    Besuch einer Person oder einem anderen Besuch zuordnen ließe.
                </p>

                <h2>Benutzerkonto</h2>
                <p>
                    Wenn du ein Konto anlegst, speichere ich deine E-Mail-Adresse, deinen Namen und dein Passwort –
                    das Passwort nur verschlüsselt, niemand kann es im Klartext lesen. Dazu kommen deine
                    Favoriten und Feedback, das du über die Seite schickst. Die Daten nutze ich nur, um dir die
                    Funktionen der Website bereitzustellen, und gebe sie nicht weiter.
                </p>
                <p>Du kannst dein Konto jederzeit unter „Konto“ löschen; dabei werden deine Kontodaten und Favoriten entfernt.</p>

                <h2>Karte</h2>
                <p>
                    Die Karte im Reisetagebuch lädt ihre Kartenbilder direkt von OpenStreetMap.
                    Dabei wird deine IP-Adresse an deren Server übertragen, sonst nichts.
                </p>

                <h2>Bring!</h2>
                <p>
                    Der Knopf „Auf die Bring!-Liste“ bei einem Rezept öffnet Bring! und übergibt dabei den Link zum
                    Rezept und die gewählten Portionen. Bring! lädt darüber Titel, Bild und Zutaten des Rezepts.
                    Was Bring! danach mit deinen Daten macht, steht in dessen Datenschutzerklärung.
                </p>

                <h2>Monster-Energy-Angebote</h2>
                <p>
                    Wenn du nach Angeboten für deine Postleitzahl suchst, fragt der Server dieser Website die
                    aktuellen Angebote für diese Postleitzahl bei marktguru.de ab. Deine IP-Adresse wird dabei nicht
                    an marktguru.de übertragen, und die Postleitzahl wird nicht dauerhaft gespeichert, sondern nur
                    kurz im Arbeitsspeicher zwischengespeichert. Erst wenn du auf einen Link zum Prospekt oder zu
                    marktguru.de bzw. kaufDA klickst, öffnet sich deren Website und es gilt deren
                    Datenschutzerklärung.
                </p>

                <h2>Android-App &amp; Updates (GitHub)</h2>
                <p>
                    Die Android-App (APK) wird über GitHub Releases bereitgestellt. Wenn du das Download-Fenster
                    „Android-App“ öffnest oder die APK herunterlädst, ruft dein Browser die neueste Release-Information
                    bzw. die Datei direkt von GitHub (api.github.com / github.com) ab. Dabei wird deine IP-Adresse an
                    GitHub übertragen.
                </p>
                <p>
                    Wenn du die Website innerhalb der installierten Android-App nutzt, prüft die App regelmäßig über
                    die GitHub-API (api.github.com), ob eine neuere APK-Version verfügbar ist. Auch dabei wird nur
                    deine IP-Adresse an GitHub übertragen, keine Kontodaten oder andere persönliche Angaben. Im
                    normalen Browser findet diese automatische Prüfung nicht statt. Für den Umgang mit Daten bei
                    GitHub gilt die Datenschutzerklärung von GitHub.
                </p>
            </div>
        </div>
    );
}
