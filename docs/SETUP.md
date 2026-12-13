# Activate the private Urban app

## Current delivery
- `/demo.html?v=2`: public sample-only preview, unchanged.
- `/app/`: built private-app entry point. Firebase web configuration is now supplied; the sign-in UI is enabled.
- Project `urban-a7623` and its Web app are registered. Provider/domain configuration, production database rules and the owner grant remain unverified. Do not describe this as verified live private storage yet.

## One-time setup by the project owner

Use an account that is authorized to administer the clinic app. Lemon should use her dedicated Urban account for app sign-in; do not use the shared manager account. No password or service-account private key needs to be sent in chat.

1. In https://console.firebase.google.com/ create or select a project and add a Web app. Record the project ID and the Firebase web configuration (`apiKey`, `authDomain`, `projectId`, `appId`). Web app configuration is public client configuration, not an admin credential. Do not substitute a service-account JSON file.
2. Enable **Authentication → Sign-in method → Google**, set the support email, and add `mrhemsing.github.io` under Authentication's authorized domains. Add the future custom domain when it exists. Use the Firebase-generated auth domain.
3. Create the default **Cloud Firestore** database in **production mode**. Choose the appropriate data location before creating it; that location is not a routine editable setting.
4. Deploy the repository's complete `firestore.rules` with the Firebase Console Rules editor, or run `npx firebase login` and `npx firebase deploy --only firestore:rules --project YOUR_PROJECT_ID`. Do not use test/open rules. Only an administrator can set the owner grant.
5. Provide the Firebase web config as a local JSON file and run `node scripts/configure.mjs PATH_TO_WEB_CONFIG.json`, then `npm run build`. Commit the generated `app/` and configuration changes and push `main`. GitHub Pages serves the generated app. This enables the sign-in button; records remain denied until the owner grant exists.
6. Lemon signs into `/urban/app/` with her dedicated account. The first login is expected to show access denied. In Firebase Authentication → Users, the administrator verifies the intended email and copies that user's UID. In Firestore create document **`access/owner`**, with a single string field **`uid`** equal to that UID. Never grant a UID solely because someone sent it in chat. No other app account receives data access.
7. Lemon signs out and back in. Verify staff/task creation, reload persistence, visibility on a second device, sign-out clearing, and denial using a different account before entering real HR information.

## Google Calendar activation (separate from sign-in)

In the same Google Cloud project, enable **Google Calendar API**. Configure the OAuth consent screen for the app, adding the dedicated account as a test user while in Testing mode. If required, configure the existing Google OAuth web client used by Firebase rather than creating an unrelated client. Keep Firebase's generated auth handler URI and allowed web origins consistent with the deployed app.

The app requests `calendar.calendarlist.readonly` and `calendar.events` only when the owner clicks **Connect Google Calendar**, via reauthentication with the same Google account. The owner explicitly selects an owned work calendar. Google may require additional consent configuration or verification before broader production use. Testing-mode authorization and access tokens can expire; reconnect is supported.

Calendar behavior in this first version:
- Shows month/week grids with previous/next/today navigation. Fetches all pages for the visible date range, including all-day and multi-day events.
- A meeting's **Send / update in work calendar** creates or updates a one-hour event in that calendar. A deterministic event ID avoids duplicates on repeat sends.
- Meeting times use the device's local timezone, then are sent to Google as explicit timestamps.
- Google events do not overwrite app meeting notes. Archiving an app meeting does **not** cancel its Google event; manage cancellation in Google Calendar.
- Short-lived access tokens and the selected calendar are retained in sessionStorage for up to 50 minutes, scoped to the approved UID. Reload restores them only after the owner access check. Closing the tab, signing out, disconnecting, or expiry clears/requires renewing access. Tokens are not stored in Firestore or localStorage. Disconnect ends this tab's access; revoke persistent consent through the Google account's third-party access settings if desired.
- No background calendar sync, push reminders or Gmail/Drive access is implemented.

## Security and data behavior

Firestore rules require a verified Firebase identity whose UID matches the administrator-managed `access/owner` document. All records live under `users/{uid}/records`. Clients cannot change the grant, read another user's records or permanently delete records. Archiving is reversible. Rules enforce record type, field limits, server timestamps, immutable record kind/creation time and monotonic versions. Edits use transactions and reject stale versions rather than silently overwriting changes from another device.

Firebase auth defaults to tab-only sign-in unless the user selects “Keep me signed in on this device” at login. That browser then remembers the account across restarts until sign-out, credential invalidation or storage clearing; database data uses memory cache only. The UI clears records, forms and calendar access on sign-out or access loss. Records are not stored in localStorage. Firebase and project administrators retain administrative access; this is not end-to-end encryption or an audited HR compliance product.

Repeating tasks advance by one interval from the previous due date when completed. Monthly dates clamp to the last valid day of the next month. Missed occurrences can be completed in sequence. No scheduler runs in the background and no completion-history log is implemented yet.

Documents are text references for now, not file uploads. Financials are an expense log in the clinic's chosen currency, not payroll, budgeting automation or bank integration.

## Verification and maintenance

- `npm ci`
- `npm test`: domain, UI and mocked Calendar API tests.
- `npm run test:rules`: actual Firestore emulator security/integration tests. Requires Java 21+ (Firebase tooling warns that future versions will require Java 25).
- `npm run build`: production bundle under `app/`.
- `npm audit --omit=dev`: audit deployed dependencies.

Before production use, finish the live acceptance checklist above and configure an appropriate backup/export and retention process for the selected Firebase project. These require the actual project and data-retention decisions; none are claimed configured in this delivery.

## Remaining: durable Calendar connection
The static GitHub Pages app cannot securely hold a Google OAuth client secret or long-lived refresh token. Seamless reconnection after access expiry requires a deployed authenticated backend with OAuth authorization-code exchange, encrypted refresh-token storage, owner checks, and refresh/revoke endpoints. No backend credentials or deployment access are configured in this checkout. Do not claim the sessionStorage improvement is a permanent connection.
