# FlowGuard Architecture

**Tagline:** See delivery risks before they become delivery failures.

## 1. High-Level System Overview

FlowGuard is an Atlassian Forge Custom UI application targeting `nodejs24.x`. It combines Jira Cloud delivery signals with Confluence Cloud project context through permission-aware backend resolvers and a deterministic risk engine.

```text
Jira Cloud UI (Global Page / Project Page)
   │  (@forge/bridge: view.getContext, invoke, router.open)
   ▼
Custom UI React + TypeScript App (static/flowguard-ui/dist)
   │  invoke('<resolverKey>', payload)
   ▼
Forge Backend Resolver (src/index.ts)
   ├── JiraService (src/services/jiraService.ts)
   │     └── api.asUser().requestJira(...) -> Projects, Versions, /rest/api/3/search/jql, POST /rest/api/3/issue
   ├── ConfluenceService (src/services/confluenceService.ts)
   │     └── api.asUser().requestConfluence(...) -> /wiki/rest/api/search (CQL)
   ├── RiskEngine (src/services/riskEngine.ts)
   │     └── Deterministic 8-category risk evaluation + explainable health scoring
   ├── AssistantService (src/services/assistantService.ts)
   │     └── Evidence-backed Q&A grounded strictly in retrieved Jira & Confluence data
   └── SettingsStore (src/services/storageService.ts)
         └── @forge/kvs (storage:app) for validated threshold configuration

Atlassian Rovo Chat (optional when site Rovo is licensed)
   └── rovo:agent (flowguard-delivery-agent)
         ├── get-project-health (GET)
         ├── get-delivery-risks (GET)
         ├── search-project-context (GET)
         └── create-followup-task (CREATE, requires confirmed=true)
```

## 2. Forge Manifest Modules (`manifest.yml`)

- **`jira:globalPage` (`flowguard-global-page`):** Exposes FlowGuard from Jira's top **Apps** navigation with a cross-project selector.
- **`jira:projectPage` (`flowguard-project-page`):** Exposes FlowGuard directly inside a Jira project's navigation and reads `req.context.extension.project.key` to auto-select that project.
- **`rovo:agent` (`flowguard-delivery-agent`) + `action` modules:** Connects FlowGuard's deterministic backend functions to Atlassian Rovo. Core dashboard features remain fully operational when Rovo is unavailable.

## 3. Frontend Structure (`static/flowguard-ui/src/`)

- `services/bridgeClient.ts`: Wraps `@forge/bridge` (`invoke`, `view.getContext`, `router.open`). When loaded outside an Atlassian Forge iframe (e.g., local Vite preview), live mode clearly informs the user and offers an explicitly labeled Demonstration Mode rather than faking live Jira connectivity.
- `components/`: Reusable enterprise UI primitives (`Sidebar`, `Header`, `Card`, `KpiCard`, `Badge`, `Charts`, `StatusStates`, `FollowUpModal`).
- `screens/`:
  - `OverviewScreen.tsx` — Delivery health score & explanation, KPIs, charts, evidence-backed recommended actions, and recent activity.
  - `RisksScreen.tsx` — Filterable, sortable, searchable risk register with clickable Jira & Confluence references and confirmation-gated follow-up task creation.
  - `ContextScreen.tsx` — Permission-aware Confluence search, document categorization, and decision status badges.
  - `AssistantScreen.tsx` — Structured Q&A separating verified facts, data gaps/assumptions, recommended next steps, and cited sources.
  - `SettingsScreen.tsx` — Validated risk thresholds, auto-refresh, and live integration diagnostics.

## 4. Backend Services (`src/`)

- **Jira Integration (`src/services/jiraService.ts`):**
  - Paginated project listing via `GET /rest/api/3/project/search`.
  - Release version lookup via `GET /rest/api/3/project/{projectKey}/versions`.
  - Token-paginated issue retrieval via `POST /rest/api/3/search/jql` requesting explicit fields (`summary`, `description`, `status`, `priority`, `issuetype`, `assignee`, `reporter`, `duedate`, `created`, `updated`, `resolutiondate`, `labels`, `fixVersions`, `issuelinks`).
  - Plain-text excerpt extraction from Atlassian Document Format (ADF) descriptions.
  - Explicit-confirmation Jira task creation via `POST /rest/api/3/issue` with server-side validation and ADF formatting.
- **Confluence Integration (`src/services/confluenceService.ts`):**
  - Escaped CQL queries against `GET /wiki/rest/api/search` under `api.asUser()`.
  - Categorizes pages into requirements, technical decisions, release plans, risk notes, or general docs.
  - Distinguishes confirmed unresolved decisions (`decisionStatus === 'unresolved'`) from resolved decisions or pages that merely mention a decision (`mentioned_only`).
- **Deterministic Risk Engine (`src/services/riskEngine.ts`):**
  - Evaluates 8 categories: Overdue Work, Blocked Work, Aging Unresolved Work, High-Priority Unresolved Work, Unassigned Critical Work, Dependency Risk, Release Deadline Risk, and Unresolved Decisions.
  - Health score starts at `100` and applies capped, documented deductions (`critical` -15 max 45, `high` -8 max 32, `medium` -4 max 16, `low` -2 max 7). Empty projects return `healthScore: null` (`overallStatus: 'unknown'`) without fabricating risks.
