# FlowGuard Known Limitations & Pending Setup

## 1. Environment & Registration Prerequisites

- **Placeholder App ID in `manifest.yml`:** `manifest.yml` currently uses placeholder ID `ari:cloud:ecosystem::app/00000000-0000-4000-8000-000000000000`. Before `forge deploy` or `forge lint` remote verification can succeed, you must create/join a Forge Developer Space and run `forge register`.
- **Node.js Version Warning:** The local environment tested here uses Node.js `v26.14.0`. `@forge/cli@16.1.0` prints a warning because Forge CLI officially supports **Node.js 22.x or 24.x LTS**. Switching to Node 24 LTS is recommended before deploying or tunneling.

## 2. Live Atlassian Integration Verification

- Live Jira Cloud, Confluence Cloud, Forge KVS (`@forge/kvs`), and Rovo Agent execution have **not** been tested against a live Atlassian Cloud site yet, because no app has been registered, deployed, or installed into your Atlassian environment.
- Unit and integration tests verify Jira pagination, Confluence CQL parsing, error handling, and confirmation-gated task creation using mocked `Response` objects.

## 3. Product & Platform Constraints

- **Confluence Availability:** If your Atlassian site does not include Confluence Cloud or the signed-in user lacks access to matching pages, **Project Context** displays a clear unavailable/empty state while all Jira risk features continue operating normally.
- **Rovo Availability:** Native Rovo Chat integration (`rovo:agent`) requires Atlassian Rovo to be enabled and licensed on the target site. FlowGuard's in-app **Delivery Assistant** screen provides grounded Q&A independently of Rovo licensing.
- **Historical Trend Data:** Jira issue search returns current issue state rather than historical daily snapshots. Rather than fabricating trend lines, FlowGuard displays current overdue age buckets (`1-3`, `4-7`, `8-14`, `15+` days) and notes this limitation explicitly.
- **Issue Fetch Cap:** To keep Forge resolver latency predictable, `maxIssuesToAnalyze` defaults to `200` most recently updated issues (configurable up to `500` in Settings). Projects exceeding that cap display a warning banner.
- **Unresolved Decision Detection:** Rule H flags Confluence pages only when explicit open/pending decision markers appear in the searchable title or excerpt; pages that mention decisions without explicit open-status phrasing are classified as `mentioned_only` and do not generate false-positive risks.
