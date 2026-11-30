# New Horizon phone app (iOS and Android)

Expo (React Native) app that uses the same API and sign-in as the website in
`../new-horizon-web`. Members sign in with Neon Auth; every data call goes to
`<website>/api` with the member's short-lived token.

## Settings

Copy `.env.example` to `.env` for local runs. For store builds, fill the same
values in `eas.json` (or as EAS environment variables):

- `EXPO_PUBLIC_WEB_URL`: the live website, for example `https://new-horizon-web.vercel.app`
- `EXPO_PUBLIC_NEON_AUTH_URL`: the Neon Auth URL for New_Horizons (same as the website's `VITE_NEON_AUTH_URL`)

`eas.json` already has the production Neon Auth URL (it is public, like the
website's). `EXPO_PUBLIC_WEB_URL` is left empty until the website's live address
is settled.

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
