# Firebase Hosting

Chosen address: https://urban-a7623.web.app/

The repository's Hosting configuration serves only the built `app/` directory
at the site root. Source files, tests, and local credentials are not published.
The existing GitHub Pages deployment remains available.

## Deploy

From the repository root, using a project administrator's local terminal:

```powershell
npm ci
npm ci --prefix functions
npm test
npm run build
npx firebase login
npx firebase deploy --only hosting --project urban-a7623
```

In Firebase Authentication → Settings → Authorized domains, verify
`urban-a7623.web.app` is listed. Keep the current Firebase authDomain and Google
OAuth callback unchanged. Hosting provides HTTPS automatically.

Check the root address, Google sign-in, existing records, and Calendar consent
on the new domain. Browser session state does not migrate from GitHub Pages;
users will need to sign in and connect Calendar on the new address.

## Durable Calendar (disabled by default)
Blaze reported enabled. Create a dedicated Google Auth Platform Web application
client in urban-a7623. Set redirect URI exactly https://urban-a7623.web.app/
and download the web client JSON outside this repository. Never share it or
commit it. With project-owner approval from the repository root:

    npx firebase functions:secrets:set URBAN_CALENDAR_OAUTH --data-file "C:\path\to\client_secret.json" --format string --project urban-a7623
    npx firebase deploy --only functions:urbanCalendar --project urban-a7623

Keep privateCalendars denied to every Firestore client (default deny).
Only the function should access this collection. Rotating the client secret
requires unlinking and reconnecting because it also derives the storage key.
After successful function deployment, change durableCalendar to true in
private-app/public/config.json, run npm test and npm run build, then deploy
hosting as above. Set false and rebuild/redeploy to return to session-only mode.
Test the approved account on Firebase Hosting: connect, grant both scopes,
select a calendar, sign out, reopen and sign in again, check events without
consent, repeat after an hour. Disconnect calendar removes the saved grant
from Urban; revoke separately in Google account settings to invalidate issued
access tokens. Google may require reauthorization after revocation or expiry.
Never share the callback URL or credentials in chat.
