# Deploy Workiya to Vercel (Hobby) for testing and pilot demos

Two Vercel projects are created from the same GitHub repository:

| Project | Root Directory | Serves | Example address |
|---|---|---|---|
| `workiya-api` | `backend` | the Express API as one serverless function (`backend/api/index.js`, region `sin1` = Singapore, next to Neon) | `https://workiya-api.vercel.app` |
| `workiya` | `frontend` | the Next.js app; `/api/...` is forwarded to `workiya-api` (`frontend/next.config.mjs`) | `https://workiya.vercel.app` |

Users only ever open the frontend address. Because the API is reached through the same site,
the `httpOnly`, `SameSite=Strict` login cookies keep working without changes.

The Hobby plan is for personal, non-commercial use: fine for your own testing and demos. Move
to a paid plan before real customers use Workiya.

## 1. Account
1. https://vercel.com → **Sign Up** → **Hobby** → **Continue with GitHub**.
2. Allow access to the `Workiya` repository.

## 2. Backend project (`workiya-api`)
1. **Add New → Project** → import `Workiya`.
2. **Root Directory:** `backend`. Framework preset: **Other**. Leave build settings empty.
3. **Environment Variables** (Production and Preview):

   | Name | Value |
   |---|---|
   | `DATABASE_URL` | Neon **pooled** connection string (host contains `-pooler`) |
   | `JWT_PRIVATE_KEY` | from `node scripts/print-vercel-jwt-env.js` (run in `backend/`) |
   | `JWT_PUBLIC_KEY` | from the same command |
   | `NODE_ENV` | `production` |
   | `TRUST_PROXY_HOPS` | `1` |
   | `PASSWORD_REHASH_ON_LOGIN` | `true` |
   | `FRONTEND_URL` | the frontend address from step 3 (set it after step 3, then redeploy) |
   | `CRON_SECRET` | any long random value (type **Secret**); turns on the nightly missed-visits job |

4. **Deploy**. Check `https://<api-address>/api/v1/health` returns `{"success":true,...}`.

Never add `DATABASE_URL_DIRECT`, `DATABASE_URL_TEST` or any `MSSQL_*` value to Vercel.

### Rate limits (Upstash Redis)
Login and session-refresh limits must be shared by every Vercel instance, or each instance
counts on its own. In the `workiya-api` project: **Storage → Create Database → Upstash for
Redis** (free plan, region close to `sin1`, e.g. Singapore) → **Connect** it to `workiya-api`
for Production and Preview. Vercel adds `KV_REST_API_URL` and `KV_REST_API_TOKEN`, which the
API reads. Redeploy. Without them the limits still work, but per instance only.

### Email ("Forgot password" codes)
The API sends email over SMTP. Until Workiya has its own domain, use a separate Gmail account:
turn on 2-Step Verification, create an App password (myaccount.google.com/apppasswords), then
add to `workiya-api` (Production):

| Name | Value |
|---|---|
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | the Gmail address |
| `SMTP_PASS` | the 16-letter app password (type **Sensitive**) |
| `MAIL_FROM` | `Workiya <the Gmail address>` |

Gmail allows about 500 emails a day. After buying a domain, verify it in Resend (free plan)
and change the same five values to Resend's SMTP (`smtp.resend.com`, port `465`, user
`resend`, password = a Resend API key, `MAIL_FROM` on the domain). No code change is needed.
Without these values no email is sent and "Forgot password" codes never arrive.

## 3. Frontend project (`workiya`)
1. **Add New → Project** → import `Workiya` again.
2. **Root Directory:** `frontend`. Framework preset: **Next.js**.
3. **Environment Variables:** `API_ORIGIN` = the backend address from step 2 (no trailing
   slash). Do **not** set `NEXT_PUBLIC_API_URL` (empty means "same site").
4. **Deploy**.

## 4. Connect the two
1. Backend project → **Settings → Environment Variables** → set `FRONTEND_URL` to the
   frontend address → **Deployments → Redeploy**.
2. Open the frontend address and sign in.

## 5. Pilot demo
Create a separate demo company and demo admin user in the app, so the pilot customer never
sees your own test data. Share only the frontend address and that login.

## Day to day
- Every push to `development` redeploys both projects (set the production branch to
  `development` under **Settings → Git** if Vercel picked another branch).
- Other branches get their own preview addresses.
- Database migrations are **not** run by Vercel. Run them yourself from `backend/` before
  pushing code that needs them: `node scripts/run-pg-migration.js up --yes`.
- Logs: Vercel project → **Logs**. The API logs JSON (pino); secrets are redacted.
