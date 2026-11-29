# HR Action as an Android and iOS app

## Context

HR Action is a Nuxt 4 full-stack web app (Arabic and English, mobile-first, cookie login) hosted on Hostinger. You want it as an Android and iOS app for Action Group staff. The main thing the app should add over the website is **phone notifications**.

**Your decisions:** wrapper app, private staff distribution, you have a Mac and a paid Apple Developer account.

**Success:** an employee installs the app, logs in, and receives a notification with the app closed. Tapping it opens the right screen. PDFs open, the layout fits notched phones, and the website keeps working as before.

## Approaches considered

| Way | Trade-off | Result |
|---|---|---|
| Capacitor wrapper that opens the live site, plus native push | Least work, web updates show at once. Needs internet. Capacitor does not officially recommend remote-URL mode for production, and Apple may reject thin wrappers | **Chosen** |
| Capacitor with screens bundled in the app | Faster start, safer in review. Needs token login, CORS, API base URL, app update for each screen change | Fallback if Apple rejects the wrapper |
| Installable website with web push | No stores. iPhone needs manual install | Not chosen |
| React Native or Flutter rewrite | About 20 screens rebuilt for little gain | Ruled out |

## Needed from you

1. **The live HTTPS address** of the HR site (not found in the project).
2. **App ID**: I will use `com.actiongroup.hr`. It cannot change after publishing.
3. **Firebase project** (free): add an Android and an iOS app, download `google-services.json` and `GoogleService-Info.plist`, upload an Apple push key (`.p8`) to Firebase, create a service account key. I will write these steps into `docs/mobile.md`.
4. **Deploy** the server changes to Hostinger and add the env var `FIREBASE_SERVICE_ACCOUNT_BASE64`.

## Implementation

Work on a new branch. Write tests first for the pure logic. Copy this plan to `docs/superpowers/specs/` as the design record.

### 0. Security fix (do first)
- Replace the real values in `.env.example` with placeholders.
- **You:** change the database password and `NUXT_SESSION_PASSWORD` in Hostinger. The old values stay in git history.

### 1. Push notifications, server
- `prisma/schema.prisma`: new `DeviceToken` model (`id`, `userId` with cascade delete, `token` unique `VarChar(512)`, `platform`, `createdAt`, `updatedAt`), plus a migration. `build:hostinger` already runs `migrate deploy`.
- `shared/business/pushText.ts` (new, pure): builds title and body from type, data and the user's `locale`, using the existing `notifications.types.*` texts in `i18n/locales/{ar,en}.json`, with the same placeholder handling as `text()` in `app/pages/notifications.vue`. Test in `tests/push-text.test.ts`.
  - **Privacy choice:** the three deduction types get generic texts under a new `notifications.push.*` key, so salary amounts never appear on a lock screen.
- `server/utils/push.ts` (new), using `firebase-admin`:
  - Does nothing if the env var is missing.
  - Sends only to active users, and only to tokens refreshed within the 30-day session lifetime.
  - Batches of 500; deletes tokens Firebase reports as invalid.
- `server/utils/notify.ts`: call the sender at the end of `notify()` without waiting, and catch errors, so a Firebase problem never fails an HR action. All existing callers get push with no changes.
- `server/api/devices/index.post.ts` (new): `requireUser`, upsert by token so a shared phone moves to the current user. **Ignore while impersonating**, so an admin's phone is never registered to an employee.
- `server/api/auth/logout.post.ts`: accept an optional device token and delete it.
- `server/api/employees/[id]/reset-password.post.ts`: delete that user's tokens.

### 2. App behaviour, web code
All of this is inactive in a normal browser.
- `app/composables/useNativeApp.ts` (new): detects the app from a user-agent suffix, on both server and client.
- `app/plugins/native.client.ts` (new):
  - After login and setup, and not while impersonating: ask permission, get the token, post it. Repeat when the app resumes or the token changes.
  - Notification tap: open `link` (only paths starting with `/`).
  - Notification while open: refresh the `unread` badge.
  - Android back button: close the drawer, else go back, else minimise.
- `app/layouts/default.vue`: move `menuOpen` to `useState` for the back button; send the token on `logout()`.
- `app/composables/useOpenFile.ts` (new): in the app, download with the session cookie, save to cache, open in the phone's viewer; show an error if it fails; clear cached files on logout. Use it for the links in `app/pages/announcements.vue` and `app/components/EmployeeDocuments.vue`.
- Safe areas: top inset for the header and drawer (`default.vue`), the `top-4` buttons (`layouts/auth.vue`) and the header in `pages/welcome.vue`.
- `app/pages/profile.vue`: shrink photos before upload, because camera photos can exceed the 3 MB limit.
- In the app only: hide registration links (`login.vue`, `welcome.vue`), redirect `/register` and `/welcome` to `/login` in `app/middleware/auth.global.ts`. Staff accounts come from HR, and in-app sign-up would bring Apple's account deletion requirement.
- `app/pages/privacy.vue` (new, public, Arabic and English): both stores ask for a privacy policy link. **The company must review the text.**
- The existing `confirm()` and `prompt()` dialogs should work in Capacitor; keep them and test.

### 3. Native projects
- Root `package.json`: Capacitor 8 (`core`, `ios`, `android`, `app`, `filesystem`, `file-viewer`), `@capacitor-firebase/messaging` with its `firebase` peer, `firebase-admin`; dev: `@capacitor/cli`, `@capacitor/assets`. The CLI needs Node 22+.
- `capacitor.config.ts` (new): app ID, name "HR Action", `server.url` from `HR_APP_URL` (fail if unset), user-agent suffix, push presentation options, `webDir: mobile/www`.
- `mobile/www/offline.html` (new): bilingual "no connection" page with retry, set as `server.errorPath`.
- Generate `android/` on this PC (Android Studio is installed; use its bundled JDK) and `ios/` on the Mac.
- Android: Firebase config file and notification permission.
- iOS: Push Notifications and Background Modes capabilities, AppDelegate push hooks as the plugin docs require, camera and photo library usage texts (needed for photo upload).
- Icons and splash from `app/assets/css/actiongroup.webp`, centred on `#0f4c5c`.
- `.gitignore`: Firebase config files, service account keys, signing keystores.

### 4. Documentation and release (`docs/mobile.md`)
- Firebase setup, build and sync commands, signing.
- Android: signed APK or Google Play internal testing first.
- iOS: TestFlight first, then request Unlisted App Distribution. Reviewers need a demo account. **Rejection as a thin wrapper is possible**; the fallback is bundling the screens.

## Not included (recommended before release)
The login accepts 4-character passwords, defaults the password to the phone number, and has no attempt limit. A published app makes this more exposed. I suggest fixing it as a separate task.

Also out of scope: offline use, bottom tab bar, icon badge counts, marking a notification read from the tap.

## Verification

1. `npm test`, `npm run typecheck`, `npm run build` pass.
2. Website in a browser: login, requests, PDF link and sign-up behave as before; notifications still appear in-app with Firebase unset.
3. Android emulator and a real phone (against HTTPS, or a local server through `adb reverse` with the secure cookie disabled locally only):
   - Login persists after closing the app.
   - Submit a request on the web; the approver's phone notifies with the app closed; the tap opens that request.
   - The employee gets the approval notification in their language.
   - Announcement PDF and an old document file open.
   - Photo upload from camera, reject-reason prompt, back button, offline page.
   - After logout, no further notifications. During "log in as", no token is registered.
4. iPhone (real device, built on the Mac): repeat step 3, and check the top safe area in Arabic and English.
