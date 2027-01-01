# CampusRelay cloud setup

## Connect a test project

1. Create a dedicated project in the [Supabase dashboard](https://supabase.com/dashboard). Check existing tables and migration history before applying any changes. The local migrations define the private backup table and enable change notifications for it. Review the CLI dry run before approving hosted changes. Verify the table has row level security enabled. In Integrations → Data API, ensure the API is enabled and public is exposed. The migration grants authenticated users access only to their own row. Leave anonymous user sign-in disabled.
2. In Project Settings → API Keys copy the publishable key beginning with sb_publishable_. Get the project URL from Connect. For local development use the ignored .env.local file. Keep its other lines intact.

       SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
       SUPABASE_PUBLISHABLE_KEY=sb_publishable_REPLACE_ME

3. Run CAMPUS_PORT=8787 npm start with Node 22 or newer. Use the exact address it prints. In Authentication → URL Configuration add that address with its trailing slash to Redirect URLs. For example, use http://127.0.0.1:8787/ if running on port 8787. Use the same URL as Site URL while testing locally. In production set Site URL to the public HTTPS root and add that exact root with its trailing slash to Redirect URLs. Avoid wildcards.
4. In Supabase Authentication → Providers enable Google first. Copy the callback shown there, normally https://YOUR_PROJECT_REF.supabase.co/auth/v1/callback. In [Google Auth Platform](https://console.cloud.google.com/auth/clients) configure branding, audience and test users. Create a Web application OAuth client. Set Authorized JavaScript origins to your app origin without path or trailing slash. Add the Supabase callback under Authorized redirect URIs. Paste the Google client ID and secret only into Supabase’s Google provider settings and save. [Google instructions](https://supabase.com/docs/guides/auth/social-login/auth-google).
5. Optionally repeat with a [GitHub OAuth App](https://supabase.com/docs/guides/auth/social-login/auth-github) and [Microsoft Entra web registration](https://supabase.com/docs/guides/auth/social-login/auth-azure). Use the callback supplied by Supabase for each. Configure the Microsoft tenant to match the intended audience, request email and follow the guide on verified emails. Only use buttons for enabled providers.
6. Open Sources → Private cloud backup. Use any enabled provider. For email sign-in, open the emailed link in the same browser profile so the browser can complete the exchange. Use synthetic records first. Save a backup, sign in from an empty second browser profile and restore it. Confirm another account cannot see the first backup. Try enabling auto-save, approve a quiz, wait for confirmation in Sources and verify the second device sees a change. Uploading replaces the account’s single snapshot. Auto-save waits 1.5 seconds after a change, stops on reload, and refuses empty snapshots. While Sources is open, Realtime notifications trigger a revision check. A 30-second poll also checks for missed changes. It never merges divergent records. Export local changes before switching devices. Sign-out leaves local records intact. Use separate browser profiles on shared devices.

## Hosting

For the existing Vercel project set Root Directory to campusrelay if deploying its parent directory, or use the repository root if it contains vercel.json. Set only SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in the intended build environment, then rebuild with npm run build:vercel. The build generates dist/cloud-config.json from the environment. Rebuild when changing settings. No secret or service-role key belongs in these variables. Keep the local .env out of Git. The browser talks directly to Supabase Auth and Postgres through the Data API. The static frontend remains independently hostable. The offline single HTML file excludes cloud accounts. No hosted deployment has been performed.

## Separate permissions

Signing in does not grant Gmail, classroom, calendar, Slack or repository access. Use the separate read-only connector setup and individual loopback callbacks in [README](README.md). Those session credentials stay on the local bridge. Hosted connector access and centrally funded inference require a separate authenticated backend. Never expose server.mjs publicly.

## Local AI testing

Store new test keys in .env using GEMINI_API_KEY or GROQ_API_KEY. Select LOCAL_AI_PROVIDER=gemini or LOCAL_AI_PROVIDER=groq and restart npm start. Only the selected provider receives model requests. Do not paste keys into chat or notices. The bundled SDK is @supabase/supabase-js 2.121.0 bundled as browser ESM with esbuild 0.28.2. Run node tests/cloud.browser.mjs for simulated HTTP checks. Run node tools/cloud-db-test.mjs with @electric-sql/pglite 0.6.4 installed for disposable local database tests.
