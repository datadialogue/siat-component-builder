# Google Cloud & Firebase Setup Guide

SIAT Component Builder uses **Firebase Hosting**, **Firebase Authentication (Google Sign-In)**, and **Cloud Firestore** so editors can:

- Sign in with Google
- Save unlimited named instances of any base component (e.g. multiple Hero banners or Card Grids for different pages)
- Organize components in a **Personal** workspace or **User-created Team** workspaces
- Track version history and restore previous versions
- Export self-contained AEM HTML **or** push a **Live Embed** that updates SFU AEM pages automatically when you click **Push new content**

Everything works on Firebase's **Spark (free) tier** — no Cloud Functions or paid Blaze plan required.

---

## Automated 1-Command Setup (Recommended)

Make sure you are signed in to your Google account, then run:

```bash
npm run firebase:setup
```

The script automatically:
1. Signs you in to the Firebase CLI (`firebase login`)
2. Selects an existing Google Cloud / Firebase project or creates a new one
3. Registers a Firebase Web App and writes `.firebaserc` and `.env.local`
4. Enables Firestore (when `gcloud` is installed) and deploys `firestore.rules` and `firestore.indexes.json`
5. Optionally builds and deploys `dist/` to Firebase Hosting
6. Optionally pushes your `VITE_FIREBASE_*` config to GitHub Actions repository variables via `gh`

### One-time Console step: Enable Google Sign-In

1. Open **Firebase Console → Authentication → Sign-in method** (`https://console.firebase.google.com/project/<PROJECT_ID>/authentication/providers`)
2. Click **Google** → **Enable** → select a support email → **Save**
3. Under **Authentication → Settings → Authorized domains**, verify your Firebase Hosting domain (`<PROJECT_ID>.web.app`) and `localhost` are listed

---

## Automated CI/CD via GitHub Actions

`.github/workflows/firebase-deploy.yml` automatically runs `typecheck`, `npm test`, and `npm run build` on every push and PR, and deploys to Firebase Hosting + updates Firestore rules/indexes when configured.

Set these **Repository Variables** (`Settings → Secrets and variables → Actions → Variables`):

- `FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

Set this **Repository Secret** (`Settings → Secrets and variables → Actions → Secrets`):

- `FIREBASE_SERVICE_ACCOUNT` — JSON key for a Google Cloud service account with **Firebase Hosting Admin** and **Cloud Datastore / Firestore Rules Admin** roles (or run `npx firebase-tools init hosting:github` to generate it automatically).

---

## Local Development with Firebase Emulators

To test Google Sign-In, Teams, Firestore Security Rules, and Live Embeds locally without touching production:

1. Set `VITE_FIREBASE_USE_EMULATORS=true` in `.env.local` (any non-empty dummy `VITE_FIREBASE_API_KEY` / `VITE_FIREBASE_PROJECT_ID` / `VITE_FIREBASE_APP_ID` values work with emulators).
2. Run the emulators in one terminal:
   ```bash
   npm run firebase:emulators
   ```
3. Run the builder in another terminal:
   ```bash
   npm run dev
   ```

---

## How Live Embeds Work in SFU AEM

When you click **Export / Push → Live Embed → Save & push live**:
1. The rendered AEM-safe HTML is written to `published/{componentId}` in Cloud Firestore (publicly readable, writable only by the owner or team members per `firestore.rules`).
2. The generated Live Embed snippet is a single ES5 AEM-safe `<div data-sfub-live="...">` that fetches the latest published HTML from Firestore's public REST API and initializes any interactive component scripts (`SFUB.boot()`).
3. With **Include static fallback** enabled (default), the snippet also contains the latest static HTML inline — so visitors see content immediately with zero layout shift, and the component still renders even if scripts or external requests are blocked.
