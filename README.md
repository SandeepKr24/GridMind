# GridMind

Ask questions about Formula 1 races in plain English and get answers from real timing data.

[![Deployment](https://img.shields.io/github/deployments/SandeepKr24/GridMind/Production?label=deployment)](https://github.com/SandeepKr24/GridMind/deployments)
[![Demo](https://img.shields.io/website?url=https%3A%2F%2Ff1gridmind.vercel.app&label=demo)](https://f1gridmind.vercel.app/)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Python 3.13](https://img.shields.io/badge/python-3.13-3776AB?logo=python&logoColor=white)](backend/pyproject.toml)
[![Next.js 16](https://img.shields.io/badge/next.js-16-000000?logo=nextdotjs&logoColor=white)](frontend/package.json)

GridMind is a race analyst for F1 enthusiasts. Type "Who gained the most positions at the 2024 Belgian Grand Prix?" and it finds the race, queries the stored timing data and answers with a table and its source. If the data can't answer a question, it says so instead of guessing.

**Try it: [f1gridmind.vercel.app](https://f1gridmind.vercel.app/)**. The backend sleeps when idle, so the first visit can take about a minute.

![The 2024 Belgian Grand Prix page: lap pace and tyre strategy charts in the middle, and the race analyst answering a question on the right](docs/screenshot.png)

## Table of contents

- [Overview](#overview)
- [Key features](#key-features)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [Usage](#usage)
- [Configuration](#configuration)
- [Project structure](#project-structure)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgments](#acknowledgments)

## Overview

F1 timing data is public, but exploring it usually means writing code. Asking a general chatbot is easier, but it can invent lap times and results.

GridMind puts a language model in front of a real database. The model works out what you are asking and writes the SQL. The numbers come from Postgres, filled with data from Formula 1's timing service. You can also skip the chat and browse race pages, charts and reports.

It covers seasons from 2018 onwards. The project is in active development.

## Key features

- **Plain-English questions.** The analyst answers questions about results, lap times, tyres, pit stops, race control messages and championship standings. If a question is ambiguous, it asks which race you mean.
- **Data fetched on demand.** The first request for a session downloads and stores it, which usually takes 30 to 120 seconds. After that it is read from the database. A progress screen shows the actual backend stage.
- **Race pages.** Each stored race has its classification, lap pace for the podium finishers, tyre strategy, position changes, pit stops and race control messages.
- **Checked race reports.** The model writes the prose from facts computed in Python. A report is rejected if it contains a statistic that isn't in those facts.
- **Read-only SQL.** Generated queries are parsed and checked, then run as a database role that can only read.
- **LLM fallback.** You can list models from Groq, Cerebras, Mistral, Gemini and OpenRouter. When one is out of quota or down, the next one answers.
- **Adjustable workspace.** The site has dark and light modes, and side panels that fold away on wide screens.

## Architecture

The Next.js frontend talks to a FastAPI backend over JSON. The backend stores everything in Postgres and fetches missing data from outside sources.

```mermaid
flowchart LR
    user([Browser]) --> web["Next.js frontend"]
    web -->|JSON over HTTP| api["FastAPI backend"]

    subgraph backend [Backend]
        api --> agent["Chat agent"]
        api --> jobs["Ingestion jobs"]
        api --> reports["Report writer"]
        api --> standings["Standings and grid"]
        agent -->|missing session| jobs
        agent --> standings
        reports --> jobs
    end

    agent --> llm["LLM providers"]
    reports --> llm
    agent -->|read-only SQL| db[("Postgres")]
    jobs --> db
    reports --> db
    standings --> db
    jobs --> fastf1["FastF1"]
    standings --> jolpica["Jolpica F1"]
    standings --> openf1["OpenF1"]
```

A chat question goes through these steps:

1. The model picks out the race, session and drivers. Python matches them to the calendar.
2. If the session isn't stored, the backend starts a fetch and returns a job ID. The frontend follows the job, then asks again.
3. The model writes a SQL query. The backend checks it, runs it as the read-only role, and sends any error back to the model to fix.
4. The model writes the answer from the rows that came back.

| Part | Stack | Hosted on |
| --- | --- | --- |
| [frontend/](frontend) | Next.js 16, React 19, TypeScript, Tailwind CSS | Vercel |
| [backend/](backend) | Python 3.13, FastAPI, SQLAlchemy 2, Alembic, FastF1 | Render |
| Database | Postgres | Neon |
| LLM | `openai/gpt-oss-20b` on Groq, with optional fallbacks | Groq and others |

To host your own copy, see [deploy/RENDER.md](deploy/RENDER.md) for Render, or [deploy/README.md](deploy/README.md) for a single VM with Docker Compose.

## Getting started

### Prerequisites

- [Git](https://git-scm.com/)
- [uv](https://docs.astral.sh/uv/), which installs Python 3.13 for you if you don't have it
- [Node.js](https://nodejs.org/) 24 or newer
- A [Neon](https://neon.tech/) Postgres database
- Optional: a [Groq](https://console.groq.com/) API key. Without an LLM, everything works except chat and report writing.
- An F1 TV Access, Pro or Premium account to fetch new sessions. Without one, new sessions have no lap data and the fetch fails as incomplete.

### 1. Clone the repository

```bash
git clone https://github.com/SandeepKr24/GridMind.git
cd GridMind
```

### 2. Prepare the database

Run this in the Neon SQL editor. Replace `choose-a-strong-password` first. It assumes Neon's default database and owner names, `neondb` and `neondb_owner`.

```sql
CREATE SCHEMA gridmind AUTHORIZATION neondb_owner;

CREATE ROLE gridmind_readonly WITH LOGIN PASSWORD 'choose-a-strong-password';
GRANT CONNECT ON DATABASE neondb TO gridmind_readonly;
GRANT USAGE ON SCHEMA gridmind TO gridmind_readonly;
ALTER DEFAULT PRIVILEGES FOR ROLE neondb_owner IN SCHEMA gridmind
    GRANT SELECT ON TABLES TO gridmind_readonly;
ALTER ROLE gridmind_readonly SET search_path = gridmind;
ALTER ROLE gridmind_readonly SET statement_timeout = '10s';
ALTER ROLE gridmind_readonly SET idle_in_transaction_session_timeout = '30s';
```

Create the role with SQL, not in the Neon console. Roles made in the console can write to the database.

### 3. Set the environment variables

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Fill in `backend/.env`. The frontend file already points at a local backend.

| Variable | File | Required | Purpose | Example |
| --- | --- | --- | --- | --- |
| `DATABASE_URL` | `backend/.env` | Yes | Owner connection, for migrations and storing data | `postgresql://neondb_owner:PASSWORD@ep-example-123456.us-east-2.aws.neon.tech/neondb?sslmode=require` |
| `DATABASE_URL_READONLY` | `backend/.env` | Yes | Read-only connection for generated SQL | `postgresql://gridmind_readonly:PASSWORD@ep-example-123456.us-east-2.aws.neon.tech/neondb?sslmode=require` |
| `GROQ_API_KEY` | `backend/.env` | For chat and reports | Groq access | `gsk_your_key` |
| `GROQ_MODEL` | `backend/.env` | For chat and reports | Model to use | `openai/gpt-oss-20b` |
| `F1_USERNAME` | `backend/.env` | To fetch sessions | F1 TV account email | `you@example.com` |
| `F1_PASSWORD` | `backend/.env` | To fetch sessions | F1 TV account password | `your-password` |
| `NEXT_PUBLIC_API_BASE_URL` | `frontend/.env.local` | Yes | Address of the backend | `http://127.0.0.1:8000` |

Use Neon's direct connection string for both database URLs. The backend refuses to start with a host that contains `-pooler`.

### 4. Start the backend

```bash
cd backend
uv sync --extra dev
uv run alembic upgrade head
uv run python -m app
```

The API runs at `http://127.0.0.1:8000`, with interactive docs at `http://127.0.0.1:8000/docs`.

### 5. Start the frontend

In a second terminal, from the repository root:

```bash
cd frontend
npm ci
npm run build
npm start
```

Open `http://localhost:3000`. For development with live reload, use `npm run dev` instead of the last two commands.

## Usage

These examples use a Bash shell and a backend running locally. The output is real, but shortened where noted.

### Ask a question

This needs an LLM key. If the race isn't stored yet, the response contains a job ID under `ingestion` instead of an answer.

```bash
curl -X POST http://127.0.0.1:8000/api/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "Who gained the most positions at the 2024 Belgian Grand Prix?"}'
```

Output, with some fields left out. The model may word the answer differently.

```json
{
  "answer": "Max Verstappen of Red Bull Racing gained the most positions at the 2024 Belgian Grand Prix, moving from 11th on the grid to 4th in the race, a gain of 7 positions.",
  "table": {
    "columns": ["driver", "team", "grid position", "position", "positions gained"],
    "rows": [["Max Verstappen", "Red Bull Racing", "11", "4", "7"]]
  },
  "sources": ["FastF1 timing data: 2024 Belgian Grand Prix race"],
  "needs_clarification": false
}
```

### Store a session from the command line

```bash
cd backend
uv run python -m scripts.ingest_session --year 2024 --round 14 --session race
```

The first run fetches and stores the session. Later runs skip it:

```text
INFO ingest: 2024 round 14 race is already stored; use --force to re-ingest
```

To store every past race and qualifying session in a range of seasons:

```bash
cd backend
uv run python -m scripts.ingest_all --from 2024 --to 2024
```

### Get a race summary

A race ID is the season and round number.

```bash
curl http://127.0.0.1:8000/api/races/2024-14
```

Output, once the race is stored:

```json
{
  "id": "2024-14",
  "season": 2024,
  "round": 14,
  "event_name": "Belgian Grand Prix",
  "circuit_name": "Spa-Francorchamps",
  "event_date": "2024-07-28",
  "state": "ingested",
  "winner_name": "Lewis Hamilton",
  "has_report": false,
  "total_laps": 44,
  "fastest_lap_time": "1:44.701",
  "fastest_lap_driver": "Sergio Perez",
  "safety_car_periods": 0,
  "winning_margin": "+0.647"
}
```

## Configuration

These optional settings go in `backend/.env`. [backend/.env.example](backend/.env.example) has notes on most of them, and [backend/app/config.py](backend/app/config.py) defines them all.

| Variable | Default | What it does |
| --- | --- | --- |
| `DATABASE_SCHEMA` | `gridmind` | Postgres schema that holds the tables |
| `GROQ_FALLBACK_MODEL` | none | Second Groq model, used when the first is out of quota or down |
| `GROQ_REASONING_EFFORT` | none | `low`, `medium` or `high`, for reasoning models |
| `LLM_CHAIN` | none | Ordered, comma-separated `provider:model` list. Replaces the two Groq model settings |
| `CEREBRAS_API_KEY`, `MISTRAL_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY` | none | Keys for the other providers in `LLM_CHAIN` |
| `LLM_TIMEOUT_SECONDS` | `30` | Time limit for one LLM call |
| `FASTF1_CACHE_DIR` | `.fastf1-cache` | Where downloaded timing data is cached |
| `MAX_CONCURRENT_INGESTION_JOBS` | `2` | Sessions fetched at the same time |
| `MAX_PENDING_INGESTION_JOBS` | `8` | Jobs running or waiting before new ones are refused |
| `INGESTION_JOB_TIMEOUT_SECONDS` | `300` | Time limit for one fetch |
| `MAX_SESSIONS_PER_QUESTION` | `2` | Sessions one question may use |
| `SCHEDULE_CACHE_TTL_HOURS` | `12` | How long a season calendar is cached |
| `STANDINGS_CACHE_TTL_HOURS` | `24` | How long standings are cached |
| `GRID_CACHE_TTL_HOURS` | `6` | How long the current driver line-up is cached |
| `CONVERSATION_TTL_MINUTES` | `60` | How long a conversation is remembered. A restart clears them all |
| `MAX_CONVERSATIONS_IN_MEMORY` | `500` | Conversations kept at once |
| `AUTO_REPORT_ENABLED` | `true` | Write a report after each new race |
| `AUTO_REPORT_CHECK_HOURS` | `3` | How often to look for a finished race |
| `AUTO_REPORT_WINDOW_DAYS` | `2` | Days after a race when a report can still be written automatically |
| `CORS_ORIGINS` | none | Comma-separated sites allowed to call the API. `.env.example` sets this to port 3000 on your machine |
| `RATE_LIMIT_CHAT_PER_MINUTE` | `10` | Questions per client address |
| `RATE_LIMIT_INGEST_PER_HOUR` | `20` | Session fetches per client address |
| `RATE_LIMIT_REPORT_PER_HOUR` | `5` | Report requests per client address |

## Project structure

```text
GridMind/
├── backend/
│   ├── app/
│   │   ├── agent/        # Turns a question into SQL and an answer
│   │   ├── analytics/    # Race statistics for the race pages
│   │   ├── api/          # Routes, response models and rate limits
│   │   ├── db/           # Connections and table models
│   │   ├── ingestion/    # Fetches and stores timing data, standings and the grid
│   │   ├── llm/          # LLM providers and the fallback chain
│   │   └── reports/      # Writes and checks race reports
│   ├── migrations/       # Alembic database migrations
│   ├── scripts/          # Command-line ingestion tools
│   └── tests/
├── frontend/
│   ├── app/              # Pages
│   ├── components/       # Shared interface, chat and charts
│   ├── e2e/              # Playwright layout tests
│   ├── lib/              # API client, hooks and helpers
│   └── public/           # Icons and team logos
├── deploy/               # Hosting guides and Docker Compose setup
├── docs/                 # README images
└── render.yaml           # Render service definition
```

## Roadmap

If you have suggestions, please [open an issue](https://github.com/SandeepKr24/GridMind/issues) in this repo (creator is currently having an early-life crisis).

## Contributing

1. For a bug or an idea, [open an issue](https://github.com/SandeepKr24/GridMind/issues) first.
2. Fork the repository and create a branch from `main`.
3. Make your change, and add or update tests for it.
4. Run the checks below, then open a pull request.

Backend checks, from the repository root:

```bash
cd backend
uv run --extra dev pytest
uv run --extra dev ruff check .
uv run --extra dev ruff format --check .
uv run --extra dev mypy app
```

Tests that need Postgres use the database in `backend/.env` and roll back their changes. They can take over 20 minutes against a remote database. They are skipped if no database is configured.

Frontend checks, from the repository root:

```bash
cd frontend
npm test
npm run typecheck
npm run lint
```

## License

GridMind's code is released under the [MIT License](LICENSE). Team names and logos are not covered by it.

## Acknowledgments

- [FastF1](https://github.com/theOehrly/Fast-F1) for session timing data
- [Jolpica F1](https://github.com/jolpica/jolpica-f1) for championship standings
- [OpenF1](https://openf1.org/) for the current driver line-up

GridMind is an unofficial project and is not associated with the Formula 1 companies. F1 and related marks are trademarks of Formula One Licensing B.V. Team names and logos belong to their owners.
