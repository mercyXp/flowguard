# FlowGuard

**See delivery risks before they become delivery failures.**

FlowGuard is an Atlassian Forge application for **Codegeist 2026 (Apps for Software Teams)**. It brings Jira Cloud delivery signals and Confluence Cloud project context together into explainable delivery risks, reproducible project health metrics, an evidence-backed assistant, and confirmation-gated Jira follow-up actions.

---

## Key Features

- **Project Overview Dashboard (`jira:globalPage` & `jira:projectPage`):**
  - Deterministic health score (`0–100`) with a full formula breakdown — never unexplained AI scores.
  - Project KPIs (open, completed, overdue, blocked, high-priority unresolved, unassigned critical).
  - Visual charts for issue status distribution, risk severity distribution, work completion, and overdue age breakdown.
  - Prioritized recommended actions and recent Jira/Confluence activity.
- **Delivery Risk Register (8 Deterministic Risk Rules):**
  - Overdue work, blocked work, aging unresolved work, high-priority unresolved work, dependency risk, unassigned critical work, release deadline risk, and Confluence-evidenced unresolved decisions.
  - Filter by severity, category, issue status, assignee, or text search; click any issue chip to open it in Jira.
- **Project Context (Permission-Aware Confluence Integration):**
  - Searches accessible Confluence pages using CQL and matches requirements, technical decisions, and release plans back to Jira issues.
  - Distinguishes confirmed unresolved decisions from resolved decisions or casual mentions.
- **Delivery Assistant & Native Rovo Integration:**
  - In-app Delivery Assistant separates **Verified Facts**, **Data Gaps & Assumptions**, **Recommended Next Steps**, and clickable **Sources**.
  - Native `rovo:agent` (`flowguard-delivery-agent`) and `action` modules declared in `manifest.yml`.
- **Confirmation-Gated Jira Write Action:**
  - Create follow-up Jira tasks directly from a risk only after reviewing the draft and explicitly confirming (`confirmed === true`).
- **Settings & Thresholds:**
  - Configure aging threshold (default `14` days), release warning window, high-priority names, blocked status names, max issues analyzed, and auto-refresh interval persisted via `@forge/kvs`.

---

## Technology Stack

- **Platform:** Atlassian Forge (`nodejs24.x` runtime), `jira:globalPage`, `jira:projectPage`, `rovo:agent`, `action`
- **Backend:** TypeScript, `@forge/resolver`, `@forge/api`, `@forge/kvs`
- **Frontend (Custom UI):** React 18, TypeScript, Vite, `@forge/bridge`, `lucide-react`
- **Testing:** Vitest, `@testing-library/react`, `@testing-library/jest-dom`, `@forge/manifest` schema validator

---

## Prerequisites

- **Node.js:** `22.x` (`22.23.4+`) or `24.x` (`24.22.1+`) LTS recommended for `@forge/cli`
- **Forge CLI:** `@forge/cli@16.1.0+` (`npm install -g @forge/cli`)
- **Atlassian Account:** Logged in via `forge login`, member of a Forge Developer Space, with access to a Jira Cloud site (and optionally Confluence Cloud / Rovo)

---

## Installation & Local Development

```powershell
# 1. Install backend and root dependencies
npm install

# 2. Install Custom UI dependencies
npm --prefix static/flowguard-ui install

# 3. Build Custom UI bundle
npm run build:ui

# 4. Run full typecheck, unit/UI tests, and build verification
npm run check:all
```

To preview the React UI locally outside Jira Cloud (using explicitly labeled Demonstration Mode):

```powershell
npm run dev:ui
```

---

## Testing

```powershell
# Backend TypeScript check & tests
npm run typecheck
npm test

# Frontend TypeScript check, UI tests & production build
npm run typecheck:ui
npm run test:ui
npm run build:ui
```

See [docs/TESTING.md](docs/TESTING.md) for full test results and verification scope.

---

## Deployment to Atlassian Cloud

See [docs/SETUP.md](docs/SETUP.md) for step-by-step instructions covering Developer Space setup, `forge register`, `forge lint`, `forge deploy`, and `forge install`.

Additional documentation:
- [Architecture](docs/ARCHITECTURE.md)
- [Permissions & Security](docs/PERMISSIONS.md)
- [Demo Script](docs/DEMO-SCRIPT.md)
- [Known Limitations](docs/KNOWN-LIMITATIONS.md)
