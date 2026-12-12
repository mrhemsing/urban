# Firebase Hosting

Chosen address: https://urban-a7623.web.app/

The repository's Hosting configuration serves only the built `app/` directory
at the site root. Source files, tests, and local credentials are not published.
The existing GitHub Pages deployment remains available.

## Deploy

From the repository root, using a project administrator's local terminal:

```powershell
npm ci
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

Hosting alone does not enable durable Calendar access and does not require the
Cloud Functions billing upgrade. That backend is still pending: Blaze plan,
server-side OAuth code exchange, protected refresh-token storage, owner-checked
API endpoints, and OAuth client configuration. Never put client secrets or
refresh tokens in the public Hosting directory.
