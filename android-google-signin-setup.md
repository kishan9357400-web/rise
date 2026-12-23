# Rise Android Google Sign-In & Release Keystore Setup Guide

**Package Name:** `com.app.rise1795640139343`  
**Firebase Project ID:** `rugged-resolver-r5v9p`  
**Web Client ID:** `543427962944-7f9rkk1aci6oao4uh3v857jf2mumsdfe.apps.googleusercontent.com`  
**Target Appstore:** Indus Appstore / Google Play / Direct APK Release  

---

## 1. Extract SHA-1 & SHA-256 Fingerprints from Your Release Keystore

Run the following command on your machine where your release keystore is stored:

```bash
keytool -list -v -keystore /path/to/your-release-key.jks -alias your-key-alias
```

*(You will be prompted for your keystore password)*

Look for the **Certificate fingerprints** section in the terminal output:
```text
Certificate fingerprints:
  SHA1:   AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD
  SHA256: 11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF:11:22:33:44:55:66:77:88:99:00:AA:BB:CC:DD:EE:FF
```

> **Note for Indus Appstore:** If Indus Appstore provides internal app signing (or if you generate a signed release APK directly), register both your **Upload key** and your **Release signing key** fingerprints.

---

## 2. Add Android App & Fingerprints in Firebase Console

1. Open the [Firebase Console](https://console.firebase.google.com/).
2. Select your project: **`rugged-resolver-r5v9p`**.
3. Click the **Project Settings** (gear icon next to Project Overview) &rarr; **General** tab.
4. Scroll down to the **Your apps** card:
   - If `com.app.rise1795640139343` is already listed, click on it.
   - If not, click **Add app** &rarr; select the **Android** icon.
5. In the **Android package name** field, enter:
   ```text
   com.app.rise1795640139343
   ```
6. In **App nickname**, enter: `Rise Android Release`.
7. In the **Debug/Release signing certificate SHA-1** field:
   - Paste your **SHA-1** fingerprint.
8. Click **Register app** (or **Add fingerprint**).
9. Click **Add fingerprint** once more and paste your **SHA-256** fingerprint.
10. Download the updated `google-services.json` file and place it in your Android project root under:
    ```text
    app/google-services.json
    ```

---

## 3. Verify Google Sign-In Provider in Firebase

1. In Firebase Console, navigate to **Authentication** &rarr; **Sign-in method**.
2. Click on **Google**:
   - Ensure the toggle is **Enabled**.
   - Confirm **Project support email** is selected (e.g., `kishan9357400@gmail.com`).
   - Under **Web SDK configuration**, expand and verify:
     - **Web client ID:** `543427962944-7f9rkk1aci6oao4uh3v857jf2mumsdfe.apps.googleusercontent.com`
3. Click **Save**.

---

## 4. Verify Google Cloud Console OAuth Credentials

1. Open the [Google Cloud Console Credentials](https://console.cloud.google.com/apis/credentials?project=rugged-resolver-r5v9p).
2. Confirm the following OAuth 2.0 Client IDs exist:
   - **Web client (auto created by Google Service):** Client ID `543427962944-7f9rkk1aci6oao4uh3v857jf2mumsdfe.apps.googleusercontent.com`
   - **Android client:** Package name `com.app.rise1795640139343` with your release SHA-1 fingerprint.
3. Check **OAuth consent screen**:
   - Ensure Publishing status is set to **In production** (or all test accounts are added).
   - Ensure User support email and developer contact email are filled out.

---

## 5. Error Code Quick Reference

| Error Code / Symptom | Root Cause | Solution |
| :--- | :--- | :--- |
| **`DEVELOPER_ERROR (Code 10)`** | SHA-1 fingerprint missing or mismatched in Firebase/Google Cloud Console for package `com.app.rise1795640139343`. | Add the exact release keystore SHA-1 to Firebase Console &rarr; Project Settings &rarr; Android app. |
| **`SIGN_IN_FAILED (Code 12500)`** | OAuth consent screen incomplete or missing Web Client ID link. | Fill out OAuth consent screen and ensure Web Client ID matches in `capacitor.config.json` and `firebase-applet-config.json`. |
| **`SIGN_IN_CANCELLED (Code 12501)`** | User closed or dismissed the Google account picker sheet. | Handled gracefully as neutral cancellation without error banners. |
| **`auth/unauthorized-domain`** | Web domain or WebView host origin not added to authorized domains. | Add domain to Firebase Console &rarr; Authentication &rarr; Settings &rarr; Authorized domains. |
| **Stuck Loading Spinner** | WebView blocked popup window without callback. | Handled with automatic redirect fallback and a 28s timeout safeguard. |
