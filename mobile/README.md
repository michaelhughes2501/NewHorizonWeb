# New Horizon phone app (iOS and Android)

Expo (React Native) app that uses the same API and sign-in as the website in
`../new-horizon-web`. Members sign in with Neon Auth; every data call goes to
`<website>/api` with the member's short-lived token.

## Settings

Copy `.env.example` to `.env` for local runs. For store builds, fill the same
values in `eas.json` (or as EAS environment variables):

- `EXPO_PUBLIC_WEB_URL`: the live website, for example `https://new-horizon-web.vercel.app`
- `EXPO_PUBLIC_NEON_AUTH_URL`: the Neon Auth URL for New_Horizons (same as the website's `VITE_NEON_AUTH_URL`)

`eas.json` has the live website `https://new-horizon-web-olive.vercel.app` and
the production Neon Auth URL (both public, like the website's). Change
`EXPO_PUBLIC_WEB_URL` in all three profiles if the website moves to its own domain.

Neon Auth must allow `https://localhost` as an origin (it does by default:
"Allow localhost" in Neon Console > Auth > Configuration). The app sends that
origin because a phone app has none of its own.

## Run and test

```bash
npm install
npm test          # sign-in and API client tests, no phone needed
npx expo start    # open in Expo Go or a simulator
```

## What the stores check, and where it is

- **Account deletion (Apple 5.1.1(v), Google Play):** Profile > Delete account. The website has the same button, and `<website>/delete-account` explains it for Google Play's web link.
- **Report and block (Apple 1.2):** the ••• button on any member and in a chat, and a long press on a message. Blocked members are listed under Profile > Blocked members.
- **Word filter (Apple 1.2):** set `BLOCKED_TERMS` on the server.
- **Privacy policy:** `<website>/privacy`, linked from sign-up and Profile.
- **Reviewer login:** create a demo account on the live site and give it to Apple and Google in the review notes.

## Store builds (EAS)

```bash
npm install -g eas-cli
eas login
eas build:configure              # links the project to your Expo account
eas build --platform ios --profile production
eas build --platform android --profile production
eas submit --platform ios        # needs the Apple Developer account
eas submit --platform android    # needs the Google Play Console account
```

The bundle ID and Android package are `com.feloniousapps.newhorizon`. They
can still change until the first upload to either store; after that they are
permanent.

## Google Play bundle with your own upload key

Google Play needs a signed Android App Bundle (`.aab`). Both ways below sign it with
the New Horizon upload key from the saved signing files (`new-horizon-upload.jks`
plus its passwords). Never commit those files; `.gitignore` already excludes them.
Keep Play App Signing on: Google holds the app signing key, ours is only the upload key.

**With EAS (no Android Studio needed):** copy `new-horizon-upload.jks` and
`new-horizon-credentials.json` into this folder, rename the JSON to
`credentials.json`, then:

```bash
eas login
eas build --platform android --profile production
```

The production profile uses `credentialsSource: local`, so EAS signs with that key
and raises the version code itself on every build.

**On your own computer (Android Studio with platform 36, JDK 17 or 21):**

```bash
npm ci
npm run android:prebuild          # writes android/ and adds the upload signing
# copy new-horizon-upload.jks and new-horizon-keystore.properties into android/,
# renaming the properties file to keystore.properties
cd android
./gradlew bundleRelease           # gradlew.bat bundleRelease on Windows
```

The bundle is `android/app/build/outputs/bundle/release/app-release.aab`. Raise
`expo.android.versionCode` in `app.json` before each later upload.
`plugins/withReleaseSigning.js` adds the signing setup each time prebuild runs.
