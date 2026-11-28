# JobFalcon

An **Agentic AI-Powered Career Opportunity Recommendation System** that builds evidence-backed candidate skill profiles, analyzes empirical labor-market dynamics, and discovers, evaluates, and ranks career opportunities based on deterministic eligibility constraints, multidimensional skill fit, and growth potential.

---

## System Architecture

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                   Next.js 16 Frontend Career Workspace                   │
│             http://localhost:3000 (React 19 • App Router • TW v4)        │
├──────────────────────────────────────────────────────────────────────────┤
│ • Onboarding Wizard (Resume PDF/DOCX/Text parsing & structured builder)  │
│ • Discovery Workspace (Live LangGraph SSE telemetry + 6D fit & filters)  │
│ • My Career Profile (Categorized skills, provenance, & career memory)    │
│ • Market Intelligence (Country/role demand & skill gap analytics)        │
│ • Activity & History (Event-sourced actions ledger & memory lineage)     │
└────────────────────────────────────┬─────────────────────────────────────┘
                                     │ HTTP REST + SSE Telemetry Stream
                                     ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                         FastAPI Backend Gateway                          │
│                   http://localhost:8000 (Python 3.12+)                   │
├──────────────────────────────────────────────────────────────────────────┤
│ • Versioned /api/v1 Routers (profile, discovery, orchestration, ranking, │
│   explanation, career-path, actions, memory, market, health)             │
│ • LangGraph StateGraph Orchestrator (adaptive search-evaluate-adapt)     │
│ • 100% Pure Deterministic Eligibility Gate & 6D MCDA Ranking Engine      │
│ • 128-Permutation MinHash LSH Deduplication & SQLite Persistence (WAL)   │
└──────────────┬───────────────────────────────┬───────────────────────────┘
               │                               │
       ┌───────▼────────┐             ┌────────▼────────┐
       │   AI Gateway   │             │  External Tools │
       │ (Mock / Ollama │             │ & Search Feeds  │
       │ / LiteLLM / OAI│             └────────┬────────┘
       └────────────────┘                      │
                     ┌─────────────────────────┴──────────────────────────┐
                     │                                                    │
             ┌───────▼────────┐                                   ┌───────▼────────┐
             │  Web Search    │                                   │   JobSpy MCP   │
             │(DuckDuckGo/SXG)│                                   │(Stdio JSON-RPC)│
             └────────────────┘                                   └────────────────┘
```

### Core Features & Architectural Invariants

1. **Evidence-Backed Candidate Profiling**: Extracts skills, experience, education, and projects from PDF/DOCX/TXT resumes or manual forms, linking every competency to verifiable `EvidenceRecord` provenance.
2. **Deterministic Primacy**: Hard eligibility constraints (work authorization, visa sponsorship, academic degree, student enrollment, graduation window, experience duration, work mode, location, deadline) execute strictly in pure Python. Ranking uses deterministic 6-dimensional MCDA arithmetic.
3. **Adaptive Multi-Source Discovery**: LangGraph cyclic `StateGraph` orchestrates Web Search (`duckduckgo` / `searxng` / `mock`), JobSpy MCP (`mcp-jobspy` via JSON-RPC 2.0 stdio), and ATS feeds with MinHash LSH deduplication and real-time Server-Sent Events (SSE) progress streaming.
4. **Reason-Aware Actions & Versioned Career Memory**: Event-sourced tracking (`SAVED`, `APPLIED`, `DISMISSED`, `SOFT_OVERRIDDEN`) and immutable versioned career memory facts with lineage tracking.
5. **Grounded Market Intelligence**: Computes empirical skill demand, work-mode split, and confidence tiers (`HIGH`, `MODERATE`, `DIRECTIONAL`, `EMERGING`, `EMPTY`) per role and country (`IN`, `US`, `GB`, `CA`, `DE`, `SG`).

---

## Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js 16.4 (App Router), React 19, TypeScript 5, Tailwind CSS v4, Lucide Icons |
| **Backend** | Python 3.12+, FastAPI, Uvicorn, Pydantic v2, `pydantic-settings`, `sse-starlette` |
| **Orchestration & Tools** | LangGraph (`StateGraph`), MCP (`mcp>=2.3.0`, `mcp-jobspy`), `pypdf`, `httpx` |
| **Persistence** | SQLite (`sqlite:///./jobfalcon_dev.db`, WAL + FK constraints) with PostgreSQL 16 (`pgvector`) DDL foundations |
| **Containers** | Multi-stage Dockerfiles + `docker-compose.yml` (standard & `--profile full`) |

---

## Local Development Setup (Zero-Dependency Mode)

### Prerequisites
- **Python**: `3.12+` (with `uv` or `pip`)
- **Node.js**: `20.x` or `22.x+` with `npm`

### 1. Backend Setup (`backend/`)

```bash
cd backend
python -m venv .venv

# Windows (PowerShell):
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate

pip install -e ".[dev]"
cp .env.example .env
```

Configure `backend/.env` for zero-dependency local execution:
```env
DATABASE_URL=sqlite:///./jobfalcon_dev.db
LLM_PROVIDER=mock
WEB_SEARCH_PROVIDER=duckduckgo
SEED_DEMO_DATA=true
```

Start the FastAPI backend on port `8000`:
```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Verify health:
```bash
curl http://localhost:8000/api/v1/healthz
```

### 2. Frontend Setup (`frontend/`)

```bash
cd frontend
npm install
cp .env.example .env.local
```

Ensure `frontend/.env.local` contains:
```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

Start the Next.js development server on port `3000`:
```bash
npm run dev -- --port 3000
```

Open `http://localhost:3000` in your browser. With `SEED_DEMO_DATA=true`, you can immediately switch to **`Aarav Sharma (aarav-sharma-fresher)`** via the **"Indian Fresher Demo"** button in the header or explore onboarding with the built-in Indian fresher sample resume.

---

## Verification Commands

```bash
# Backend tests
cd backend
pytest tests -q

# Frontend typecheck, lint & production build
cd frontend
npx tsc --noEmit
npm run lint
npm run build
```

---

## My Contributions

**Anuj Tiwari** — *Frontend Hardening, API/SSE Stability, Indian Fresher Demo Data & UI/UX Polish* (`feat/frontend-and-deployment`):

- **Frontend Error Resilience & Stability**:
  - Added a reusable React `ErrorBoundary` wrapping all primary workspaces (`Onboarding`, `Discovery`, `My Career`, `Market Intelligence`, `Activity & History`) and keyed workspaces by active candidate ID so switching profiles never leaks stale state or active streams.
  - Surfaced explicit loading skeletons, API error banners, retry actions, and modal error states across `DiscoveryWorkspace`, `MarketIntelligenceWorkspace`, `ActivityWorkspace`, and `ProfileWorkspace`.
  - Fixed `ProfileWorkspace` manual skill additions so skills added without manual evidence automatically generate a valid `SELF_REPORTED_UNVERIFIED` provenance record, preventing HTTP 422 validation errors on save.
- **SSE & Backend API Hardening**:
  - Fixed `DiscoveryWorkspace` SSE stream cleanup (`clearStreamAndPolling`), corrected the `loadLatestRun()` branch ordering so in-progress runs reconnect reliably, and added `initial_state` handling plus resilient `EventSource` error handling.
  - Hardened FastAPI SSE streaming (`orchestration.py`) against subscribe-time race conditions and client disconnects, ensured background task failures in `workflow.py` transition runs cleanly to `FAILED`, and mapped SQLite foreign-key `IntegrityError`s in `/api/v1/actions` and `/api/v1/memory` to clean `404` responses.
  - Fixed Windows `MCPClient.resolve_launch_parameters()` executable lookup for `mcp-jobspy.exe` so the JobSpy MCP connector passes handshake and live search tests cleanly on Windows.
- **Indian Fresher Demo Data & Onboarding**:
  - Added the `aarav-sharma-fresher` (*Aarav Sharma — B.Tech CSE Fresher, Bengaluru, India*) demo profile along with seeded Indian entry-level SDE-1 and internship listings (`opp-in-sde1-blr`, `opp-in-backend-intern-hyd`, `opp-in-fullstack-pune`) and offline fallback support.
  - Enhanced `OnboardingScreen` with country authorization selection (`IN`, `US`, `GB`, `CA`, `DE`, `SG`, `AU`), opportunity type toggles (`FULL_TIME_JOB`, `INTERNSHIP`), full extracted career history persistence, and 1-click Indian fresher sample resume/demo loading.
- **UI/UX Polish & Filtering**:
  - Added a 1-click **"Indian Fresher Demo"** switcher in `Header` and `IN Demo` profile badges, pre-seeded ranking auto-display in `DiscoveryWorkspace`, and unified multi-criteria job filtering (search query, location/country, work mode, opportunity type) with clear empty states and filter reset actions.
