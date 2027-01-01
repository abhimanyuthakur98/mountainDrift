# Enable Google and Apple sign-in for Mountain Drift

After registration, both providers run on the [Vercel game](https://hakone-mountain-drift.vercel.app/). GitHub Pages has a separate browser origin. Players there can link a private guest driver code or open the main game to use Google or Apple. The downloaded edition saves locally.

## 1. Use these production values

| Setting | Value |
| --- | --- |
| Public game URL and Google web origin | `https://hakone-mountain-drift.vercel.app` |
| Apple domain | `hakone-mountain-drift.vercel.app` |
| Exact return URL for both providers | `https://hakone-mountain-drift.vercel.app/api/auth` |
| Project environment | [Vercel → xzm1 → hakone-mountain-drift → Environment Variables](https://vercel.com/xzm1/hakone-mountain-drift/settings/environment-variables) · Production |

The return URL has no trailing slash. Use the production domain throughout. A custom domain requires updating `origin` in [server/auth.js](server/auth.js), both provider registrations and the links to the main site. Domain verification may require a domain you control.

The linked production project already has `GAME_SESSION_SECRET` and `BLOB_READ_WRITE_TOKEN`. Leave them in place. On a different installation, use a new high-entropy secret of at least 32 random bytes and a private Blob store. Never commit credentials. Enter provider secrets only in Vercel's Production secret fields. Keep the private key file outside the repository and out of chat.

## 2. Google

1. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview). Select or create a project for Mountain Drift.
2. Set up **Branding** with the game name, your support address, and the contact details Google requires. Under **Audience**, choose **External** for friends outside your organization. If using testing mode, add your test accounts. Complete any requested domain, branding and publishing reviews before making it public.
3. Under [Clients](https://console.cloud.google.com/auth/clients), choose **Create client → Web application**. Add the web origin and the exact authorized redirect URI from the table. The server requests only the `openid` scope.
4. Copy the client ID and secret directly to the Vercel project using the variable names below.

| Production variable | Value |
| --- | --- |
| `GOOGLE_CLIENT_ID` | Web application client ID |
| `GOOGLE_CLIENT_SECRET` | Web application client secret, stored as a Secret |

See [Google's OpenID Connect guide](https://developers.google.com/identity/openid-connect/openid-connect). Google can be enabled while Apple is still pending.

## 3. Apple

1. Sign in to [Apple Developer](https://developer.apple.com/account/). You need access to Certificates, Identifiers & Profiles and a qualifying primary App ID with Sign in with Apple enabled. Check Apple Developer Program eligibility before enrolling. A standalone website still needs the primary app association described in [Apple's web setup](https://developer.apple.com/help/account/capabilities/configure-sign-in-with-apple-for-the-web/).
2. In [Identifiers](https://developer.apple.com/account/resources/identifiers/list), register or select the primary app, enable Sign in with Apple, and create a **Services ID** for the website. Enable Sign in with Apple on the Services ID and associate it with the primary app.
3. Configure the domain and return URL in the table. Complete any domain verification Apple requests and save the configuration.
4. In [Keys](https://developer.apple.com/account/resources/authkeys/list), [create a Sign in with Apple private key](https://developer.apple.com/help/account/capabilities/create-a-sign-in-with-apple-private-key/) associated with the same primary app. Download the `.p8` once and store it safely.
5. Set the four variables below in Production. The game generates short-lived client secrets on the server.

| Production variable | Value |
| --- | --- |
| `APPLE_SERVICES_ID` | Web Services ID, distinct from the app's bundle ID |
| `APPLE_TEAM_ID` | Team ID under Membership details |
| `APPLE_KEY_ID` | Key ID of the downloaded Sign in with Apple key |
| `APPLE_PRIVATE_KEY` | Complete PKCS#8 PEM from the .p8 file, including both delimiter lines, stored as a Secret. Real newlines and escaped `\n` are supported. |

## 4. Activate and check

1. Redeploy the current production build from [Vercel Deployments](https://vercel.com/xzm1/hakone-mountain-drift/deployments) after changing variables. Verify [provider availability](https://hakone-mountain-drift.vercel.app/api/profile). Each boolean checks configuration presence only. A successful provider login is the final check.
2. Open the driver profile in the top left. Sign in and check that the provider appears as connected. Close and reopen the game. Finish privately or fit a part, then sign in with the **same provider and account** in a second browser. Compare the credits, parts and bests. Check sign-out and cancellation.
3. For redirect errors, compare the registered URL byte for byte. For an Apple exchange failure, verify the Services ID, Team ID, Key ID and corresponding private key. Never share authentication codes, cookies or token responses.

## Player saves

- A guest can open **Driver → Sync with a driver code → Show my code** on one device and **Link** on the other. Treat the code like a password. Possession grants access to that guest's garage and leaderboard identity. **Return to this device's driver** switches back to that browser's original guest.
- On first social sign-in, a new account copies the current guest's server-verified garage, balance and personal records. Public posting starts disabled. Existing accounts always load their own save. Guest records and previously published leaderboard rows stay attached to the original identity. Use the same login provider each time. Google and Apple accounts are separate even if the email addresses match.
- The server uses the provider and subject identifier to derive an account ID. No email, real name or provider access token is stored. A 30-day secure HttpOnly cookie identifies the session. Signing out clears it on this device.
- Garage changes and verified online finishes save automatically. The cloud stores credits, driver XP, daily challenge progress, per-car paint, car upgrades, fitted setups, public nickname preference, total finishes, personal records, recent replay fingerprints and any unspent ad rewards. The server discards driving inputs after verification. A pending run stays in this browser until it syncs or the server rejects the replay. Game settings, current car selection, legacy practice records, and pre-update local-only bests stay on the original device.
- Guests rank automatically with a generated ID. Saving a nickname turns on public ranking under that name. **Play privately** clears the name while retaining private progress. **Rank as guest** resumes automatic ranking without a nickname. Use **Sign out** to end an account session. Use a fresh private window to test without changing another driver's save.
