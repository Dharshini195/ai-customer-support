# Harbor & Pine Customer Support Automation

[![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/API-FastAPI-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/UI-React-149ECA?logo=react&logoColor=white)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

An email-support automation service for Harbor & Pine. It reads new Gmail messages, classifies customer requests, drafts or sends responses based on a product knowledge base, and escalates cases that need a person. A React dashboard provides event, ticket, and knowledge-base views.

> **Use with care:** the worker can send real email replies. Start with a dedicated test mailbox and review the escalation rules and knowledge-base content before connecting a customer-facing account.

## What it does

- Polls the Gmail inbox and tracks message-processing attempts.
- Skips messages sent by the support account, automated messages, and bulk/list mail.
- Uses Pydantic AI classification and response agents with explicit escalation and reply rules.
- Sends a reply or an escalation acknowledgement, labels processed messages, and marks escalated threads for human follow-up.
- Stores events, tickets, messages, and editable knowledge-base entries in a SQLAlchemy database.
- Serves a dashboard for event history, ticket conversations, and knowledge-base editing.

The knowledge base is stored as Markdown under [`knowledge_base/`](knowledge_base/). Current topics cover brand and tone, escalation rules, paddle boards, shelving, returns and warranty, and shipping.

## Architecture and message flow

```mermaid
flowchart TD
    Gmail[Gmail inbox] --> Poller[Poll worker or dashboard poll]
    Poller --> Claim[Claim message and record event]
    Claim --> Guards{Skip guard matches?}
    Guards -->|Yes| Skip[Record skipped result]
    Guards -->|No| Thread[Load message and conversation]
    Thread --> Escalated{Already marked needs-human?}
    Escalated -->|Yes| Skip
    Escalated -->|No| Classifier[Classify latest customer request]
    Classifier --> Decision[Apply escalation and issue rules]
    Decision -->|Needs a colleague| Ack[Use escalation acknowledgement]
    Decision -->|Can answer safely| Agent[Compose answer from knowledge base]
    Agent --> Decision
    Ack --> Send[Send reply in Gmail thread]
    Decision -->|Reply| Send
    Send --> Labels[Apply ai-processed / needs-human labels]
    Skip --> Store[(SQLite database)]
    Send --> Store
    Dashboard[React dashboard] <--> API[FastAPI]
    API <--> Store
    API -->|POST /api/poll| Poller
```

For each message, the pipeline records an event and updates the related ticket and message history. Messages that are escalated receive an acknowledgement and the `needs-human` Gmail label; the worker skips that conversation until a colleague removes the label. Some issue-resolution steps can ask the customer for details or request a valve check. Actions such as shipping, exchange, or replacement are proposed for a colleague and are not carried out by the application.

## Technology

| Area | Technologies |
| --- | --- |
| Backend | Python 3.11+, FastAPI, Pydantic Settings, Pydantic AI |
| Email | Gmail API, Google OAuth refresh-token credentials |
| Persistence | SQLAlchemy, Alembic, SQLite in the current implementation |
| Dashboard | React 19, TypeScript, Vite 8, Tailwind CSS 4, shadcn/Radix UI |
| Evaluation | `pydantic-evals` golden-email dataset |
| Python environment | `uv` with `uv.lock` |

## Repository map

```text
app/
  ai/                 Classification, response agent, schemas, and decision rules
  database/           SQLAlchemy models and database session
  config.py           Environment-backed application settings
  gmail.py            Gmail API, labels, message parsing, and replies
  guards.py           Rules for messages the automation must skip
  pipeline.py         Per-message processing and persistence
  poller.py           Continuous polling worker
  main.py             FastAPI routes and optional built-dashboard mount
dashboard/
  src/pages/          Login, events, tickets, and knowledge-base screens
  src/components/     Shared and shadcn UI components
  package.json        Frontend scripts and dependencies
evals/
  golden_emails.py    Representative email cases and expected outcomes
  run_evals.py        LLM-backed classification/action evaluation
knowledge_base/       Markdown source entries loaded into the database
migrations/           Alembic environment and schema migration
scripts/
  get_refresh_token.py  Local Google OAuth refresh-token helper
  gmail_check.py        Manual Gmail check; sends a test reply
  seed_knowledge_base.py  Upsert Markdown entries into the database
.env.example          Environment-variable template
pyproject.toml        Python dependencies and project metadata
uv.lock               Locked Python dependency graph
```

## Prerequisites

- Python 3.11 or newer (`.python-version` currently selects 3.11).
- [`uv`](https://docs.astral.sh/uv/) for the Python environment.
- Node.js and npm for the dashboard (`dashboard/package-lock.json` is provided).
- A Google OAuth client and Gmail account authorized for the `gmail.modify` scope.
- An API key and a Pydantic AI provider/model combination that is installed and configured.

Google OAuth setup and model-provider credentials are external to this repository; the project does not provision them.

## Setup

Run Python commands from the repository root.

### 1. Install Python dependencies

```sh
uv sync --group dev
```

This installs the project dependencies and the development tools used by the OAuth helper and evaluation runner.

### 2. Configure environment variables

Copy the template and edit `.env`:

```sh
cp .env.example .env
```

PowerShell equivalent:

```powershell
Copy-Item .env.example .env
```

| Variable | Required | Code default / purpose |
| --- | --- | --- |
| `GOOGLE_CLIENT_ID` | Yes | Google OAuth client ID. |
| `GOOGLE_CLIENT_SECRET` | Yes | Google OAuth client secret. |
| `GOOGLE_REFRESH_TOKEN` | Yes | Refresh token for the authorized Gmail account. |
| `DATABASE_URL` | Yes by settings validation | Set to `sqlite:///./customer_support.db` for the current SQLite setup. The configured value is **not currently used** by the database engine; see [configuration notes](#configuration-notes). |
| `GOOGLE_API_KEY` | Needed by the default model names | Read by the Google model provider |
| `CLASSIFIER_MODEL` | No | `google:gemini-3.5-flash-lite` |
| `AGENT_MODEL` | No | `google:gemini-3.5-flash-lite` |
| `POLL_INTERVAL_SECONDS` | No | `60` in code; `.env.example` overrides it to `30`. |
| `DASHBOARD_USERNAME` | No | `admin` |
| `DASHBOARD_PASSWORD` | Set a non-empty value | Empty by default; API requests are rejected when it is empty. |
| `PYDANTIC_AI_NO_BANNER` | No | Set to `1` in the example environment. |

The three Google credential values can be obtained with `scripts/get_refresh_token.py`. That helper expects a Google OAuth client file named `credentials.json` in the repository root and prints the client ID, secret, and refresh token. Keep its output private; never paste credentials into issues, logs, or documentation.

### 3. Create and seed the database

From the repository root:

```sh
uv run alembic upgrade head
uv run python scripts/seed_knowledge_base.py
```

Alembic creates the schema. The seed script reads each `knowledge_base/*.md` file and inserts or updates one row per `##` heading; rerunning it updates existing matching entries.

### 4. Start the backend and poller

Start the API in one terminal:

```sh
uv run uvicorn app.main:app --reload
```

Start the continuous Gmail worker in a second terminal:

```sh
uv run python -m app.poller
```

The poller checks every `POLL_INTERVAL_SECONDS` (60 seconds by default in code; the sample `.env` sets 30). Stop it with Ctrl+C. The API can also trigger a single poll with `POST /api/poll`.

### 5. Start the dashboard

The Vite development server proxies `/api` requests to `http://127.0.0.1:8000`; keep the backend running.

```sh
cd dashboard
npm ci
npm run dev
```

Vite uses port 5173 by default. To build the frontend for the FastAPI app to serve:

```sh
cd dashboard
npm ci
npm run build
```

Then start FastAPI from the repository root. `app.main` mounts `dashboard/dist` at `/` only when that build directory exists.

## HTTP API

All `/api/*` routes require HTTP Basic authentication using `DASHBOARD_USERNAME` and `DASHBOARD_PASSWORD`. `GET /health` is public. The API is also documented by FastAPI at `/docs` while the server is running.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Public health response: `{"status":"ok"}`. |
| `GET` | `/api/login` | Validate Basic credentials; returns `{"ok":true}`. |
| `GET` | `/api/events` | List up to 100 newest processing events. |
| `GET` | `/api/tickets` | List up to 100 tickets, most recently updated first. |
| `GET` | `/api/tickets/{ticket_id}/messages` | List messages for a ticket. |
| `GET` | `/api/knowledge-base` | List knowledge-base entries. |
| `PUT` | `/api/knowledge-base/{entry_id}` | Update an entry’s `title` and `content` using a JSON body. |
| `POST` | `/api/poll` | Poll Gmail once; returns `{"messages": <count>}`. This can process and send real email. |

Example request from a terminal (replace the placeholder; on Windows PowerShell, use `curl.exe`):

```sh
curl --user "admin:YOUR_PASSWORD" http://127.0.0.1:8000/api/events
```

Update a knowledge-base entry with a JSON body shaped like:

```json
{
  "title": "Updated entry title",
  "content": "Updated entry text."
}
```

For example, send that body with `PUT /api/knowledge-base/42` and the same Basic credentials. The API returns `404` when the entry ID does not exist.

## Evaluation and frontend checks

There is no pytest suite in the repository. The Python evaluation runner compares the model’s section and action against the golden-email cases; it calls the configured AI models and may incur provider usage.

```sh
uv sync --group dev
uv run python -m evals.run_evals
```

Dashboard checks (from `dashboard/`):

```sh
npm run build
npm run lint
```

`npm run build` runs the TypeScript project build before producing the Vite bundle.

The separate `scripts/gmail_check.py` helper connects to Gmail, selects the first new inbox message, and sends a reply. Only use it with a controlled test account.

## Security

Keep `.env` and `credentials.json` private. Both are listed in `.gitignore`, but ignore rules do not untrack files that were already committed. This checkout currently has a tracked file named `credentials.json`; verify and remove it from the Git index/history, and revoke or rotate its credentials if it contains live OAuth secrets before publishing the repository.