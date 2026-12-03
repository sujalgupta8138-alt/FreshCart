# FreshCart — Mobile App Build Guide 📱

FreshCart is built with **React Native (Expo SDK 54)** and **Expo Router**. It is a fully native mobile app supporting Android, iOS, and Web.

---

## 🚀 Option 1: Generate Standalone Android APK (.apk) via EAS Build

With EAS (Expo Application Services) Build, you can build a downloadable `.apk` file that installs directly on any Android smartphone—**no Google Play developer account required**.

### Step 1: Create a Free Expo Account (if you don't have one)
Sign up for free at [https://expo.dev/signup](https://expo.dev/signup).

### Step 2: Log in to EAS
Open PowerShell / terminal in the `frontend` folder:
```powershell
cd c:\Users\user\Downloads\app\frontend
npx eas login
```

### Step 3: Configure Project on Expo (First-time only)
```powershell
npx eas project:init
```
Follow the prompts to link the project to your Expo account.

### Step 4: Start the APK Build
Run:
```powershell
npm run build:apk
```
*(or run `npx eas build -p android --profile preview`)*

- EAS will build the `.apk` in the cloud.
- Once finished (takes ~5-10 minutes), EAS will display a **direct download URL** and a **QR code**.
- Scan the QR code or open the link on any Android phone to download and install the app!

---

## ⚡ Option 2: Test Instantly on Your Phone with Expo Go (No waiting)

If you just want to run and test the app on your phone right now without waiting for a build:

1. Install **Expo Go** on your phone:
   - **Android:** [Google Play Store](https://play.google.com/store/apps/details?id=host.exp.exponent)
   - **iOS:** [Apple App Store](https://apps.apple.com/app/expo-go/id982107779)
2. In terminal:
   ```powershell
   cd c:\Users\user\Downloads\app\frontend
   npm start
   ```
3. Scan the terminal's QR code:
   - On Android: Scan with the Expo Go app.
   - On iPhone: Scan with the default iOS Camera app.

---

## 🛠️ Option 3: Local Android Build (Android Studio)

If you have Android Studio and Android SDK installed locally on your Windows PC:

1. Prebuild the native Android project:
   ```powershell
   npx expo prebuild --platform android
   ```
2. Run on a connected Android phone or emulator:
   ```powershell
   npm run android
   ```
3. Or build the APK locally with Gradle:
   ```powershell
   cd android
   .\gradlew assembleRelease
   ```
   The `.apk` will be output to `android/app/build/outputs/apk/release/app-release.apk`.

---

## 🌐 Backend Configuration Note

The app talks to your backend via the URL in `frontend/.env`:
```env
EXPO_PUBLIC_BACKEND_URL=https://grocery-cart-hub-6.preview.emergentagent.com
```
When building an APK to share with other people, ensure `EXPO_PUBLIC_BACKEND_URL` points to an active, publicly accessible HTTPS server where your FastAPI backend is hosted.
