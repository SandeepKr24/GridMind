# Deploying the GridMind API to Render (free tier)

The API runs as a Docker web service on Render's free plan. Postgres stays on
Neon, and the frontend stays on Vercel. The service is defined in
[`render.yaml`](../render.yaml) at the repo root.

```
Vercel ──HTTPS──> gridmind-api.onrender.com (Render, Docker) ──TLS──> Neon Postgres
```

Why Neon and not Render Postgres: a free Render database is deleted 30 days
after it's created. Neon's free tier doesn't expire, and the database, roles
and data already exist there, so nothing has to be moved.

## What the free plan changes

| Limit | Effect on GridMind | Mitigation |
|---|---|---|
| Spins down after 15 min with no requests; waking takes about a minute | The first visitor after a quiet spell waits. In-memory conversations, rate-limit counts and queued ingestion jobs are lost | Optional keep-awake ping (step 6) |
| No persistent disk | The FastF1 cache at `/data/fastf1-cache` is wiped on every spin-down, restart and deploy, so cold questions download their session again | None on free. Stored race data in Neon is unaffected |
| 512 MB RAM, 0.1 CPU | Loading a FastF1 session is slow and memory-heavy | `render.yaml` runs one ingestion job at a time and allows 600 s per job |
| 750 free instance hours per workspace per month | One service running all month uses about 744 hours | Keep this the only always-on free service in the workspace |
| The post-race report loop runs only while the process is up | A race report is written once the service is awake inside the 2-day window | The keep-awake ping, or generate the report by hand |

## 1. Push the repo

Render builds from GitHub, GitLab or Bitbucket. Commit `render.yaml` and push
`main`.

## 2. Gather the values

You need these from the current Railway service (Railway → service →
Variables) or from `backend/.env`:

- `DATABASE_URL`: Neon's **direct** URL (host without `-pooler`), role
  `gridmind_owner` or whichever role owns the schema.
- `DATABASE_URL_READONLY`: same host, the `gridmind_readonly` role.
- `GROQ_API_KEY`, plus any of `CEREBRAS_API_KEY`, `MISTRAL_API_KEY`,
  `GEMINI_API_KEY`, `OPENROUTER_API_KEY` and `LLM_CHAIN` you use.

Find the Neon region (Neon console → project → Settings) and change
`region:` in `render.yaml` to match before deploying. The region can't be
changed after the service exists.

## 3. Create the service from the Blueprint

1. Sign in at dashboard.render.com and connect your Git provider.
2. **New → Blueprint**, pick the GridMind repo and the `main` branch.
3. Render reads `render.yaml` and asks for every `sync: false` variable. Fill
   in the database URLs and the keys you have. Leave unused LLM keys blank:
   blank keys are skipped at startup.
4. **Apply**. The first build takes a few minutes. On boot the container runs
   `alembic upgrade head` against Neon (a no-op if Railway already migrated it),
   then starts uvicorn on port 10000.

Without the Blueprint, the same settings by hand: New → Web Service → the repo,
Language **Docker**, Root Directory `backend`, Instance type **Free**, Health
Check Path `/health`, and the variables from `render.yaml`.

## 4. Check it

```bash
curl https://gridmind-api.onrender.com/health
curl https://gridmind-api.onrender.com/health/db
```

The URL is on the service's page in the dashboard; it may carry a suffix if the
name was taken. In **Logs**, look for the Alembic lines, then uvicorn's
startup. "no usable LLM" means no key was set.

## 5. Point Vercel at it

1. Vercel → project → Settings → Environment Variables:
   `NEXT_PUBLIC_API_BASE_URL=https://gridmind-api.onrender.com` (no trailing
   slash), for Production (and Preview if you use it).
2. **Redeploy**. The value is baked in at build time.
3. Load the site and check a race page, an ingest through the Loading Pit, a
   chat question and a report.
4. If the browser console shows a CORS error, `CORS_ORIGINS` on Render doesn't
   match the site's domain exactly. Edit it under Environment; Render redeploys.

## 6. Keep it awake (optional)

A free UptimeRobot (or cron-job.org) HTTP check on
`https://gridmind-api.onrender.com/health` every 10 minutes stops the
spin-down. `/health` never queries Postgres, so Neon can still suspend its
compute when no one is using the site. Never point a monitor at `/health/db`.

That uses about 744 of the 750 monthly hours, so it only fits if no other free
web service in the workspace is awake much. Without it, expect a one-minute
wait on the first visit after 15 quiet minutes.

## 7. Retire Railway

Once the Vercel site has worked against Render for a day or two, delete the
Railway service. Neon stays as it is.

## Everyday

| Task | How |
|---|---|
| Deploy new code | Push to `main`. Only changes under `backend/` trigger a build |
| Change a setting | Dashboard → service → Environment; saving redeploys |
| Logs | Dashboard → service → Logs |
| Roll back | Dashboard → service → Events → an earlier deploy → Rollback (free plan: the last two) |
| Run a migration by hand | Not possible on free (no shell). Migrations run at every boot |
| psql | Connect to Neon directly; nothing on Render to tunnel through |

Render may suspend a free service that sends an unusually large amount of
traffic to the internet. Ordinary use (Neon queries, FastF1 downloads, LLM
calls) is far below that, but bulk re-ingesting whole seasons is not.
