# Android App (TWA / Bubblewrap)

Bei jedem veröffentlichten GitHub Release baut der Workflow `.github/workflows/deploy.yml` automatisch eine signierte Android-APK (`jans-website-<tag>.apk`) und hängt sie direkt an das Release an.

Gleichzeitig erzeugt der Frontend-Deploy automatisch `https://jan-website.de/.well-known/assetlinks.json` aus dem Signier-Keystore, damit Android die App im echten Vollbild (ohne Browser-Adressleiste) öffnet.

## Einmalige Einrichtung (GitHub Secrets)

1. **Keystore einmalig erzeugen** (lokal, **nicht** ins Git committen – sicher aufbewahren!):
   ```bash
   keytool -genkeypair -v -keystore android.keystore -alias jan-website \
     -keyalg RSA -keysize 2048 -validity 10000
   ```

2. **Keystore als Base64 ausgeben:**
   - PowerShell:
     ```powershell
     [Convert]::ToBase64String([IO.File]::ReadAllBytes("android.keystore")) | Set-Clipboard
     ```
   - macOS / Linux:
     ```bash
     base64 -w 0 android.keystore
     ```

3. **Secrets im GitHub Repository hinterlegen** (*Settings → Secrets and variables → Actions*):
   - `ANDROID_KEYSTORE_BASE64`: der Base64-String aus Schritt 2
   - `ANDROID_KEYSTORE_PASSWORD`: das Keystore-Passwort aus Schritt 1
   - `ANDROID_KEY_PASSWORD`: das Key-Passwort aus Schritt 1 (meist identisch zum Keystore-Passwort)
   - `ANDROID_KEY_ALIAS` *(optional)*: Alias des Keys (Standard: `jan-website`)

Solange `ANDROID_KEYSTORE_BASE64` nicht gesetzt ist, laufen Frontend- und Backend-Deploys ganz normal weiter und der APK-Job wird sauber übersprungen.
