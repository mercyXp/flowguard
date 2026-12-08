# FlowGuard Permissions & Security Model

FlowGuard follows least-privilege access control and never embeds credentials, tokens, or personal account data in source code.

## 1. Declared Forge Scopes (`manifest.yml`)

| Scope | Why It Is Needed | Data Accessed |
| :--- | :--- | :--- |
| `read:jira-work` | Read accessible Jira projects, versions, issues, statuses, priorities, assignees, due dates, and issue links. | Jira project metadata, release versions, and issue fields for the currently signed-in user. |
| `write:jira-work` | Execute the user-confirmed **Create Follow-Up Jira Task** workflow (`POST /rest/api/3/issue`). | Creates a new Jira issue only after explicit user confirmation (`confirmed === true`). |
| `search:confluence` | Run CQL search queries (`/wiki/rest/api/search`) for project-relevant documentation. | Search index entries and excerpts of Confluence pages the user is authorized to view. |
| `read:confluence-content.summary` | Read page titles, space metadata, and update timestamps returned with Confluence context. | Confluence page summary metadata visible to the signed-in user. |
| `storage:app` | Persist FlowGuard threshold configuration (aging days, release warning window, high-priority names, blocked statuses) in Forge Key-Value Store (`@forge/kvs`). | Non-sensitive app threshold preferences only. No Jira issue payloads or Confluence content are persisted. |

## 2. Permission Enforcement (`api.asUser()`)

- Every Jira and Confluence REST API request in `src/services/jiraService.ts` and `src/services/confluenceService.ts` uses `api.asUser()`, never `api.asApp()`.
- Users can **only** see Jira projects, Jira issues, and Confluence pages that their own Atlassian account already has permission to view.
- Restricted Confluence pages are automatically excluded by Atlassian Cloud's permission enforcement before FlowGuard receives any response.
- Creating a Jira follow-up task runs under `api.asUser()`, so users without *Create Issues* permission in Jira cannot create tasks through FlowGuard.

## 3. Input Validation & Write Guardrails

- All inputs (`projectKey`, `summary`, `description`, `settings`, CQL/search strings) are validated server-side in `src/types/validation.ts`.
- CQL search literals are escaped via `escapeCqlLiteral` to prevent malformed queries.
- Follow-up task creation requires `confirmed === true` in both the Custom UI confirmation modal (`FollowUpModal.tsx`) and the backend/Rovo handlers (`validateCreateFollowUpInput`, `handleRovoCreateFollowupTask`).
- No privileged Atlassian REST requests occur directly from the browser; all API calls flow through Forge backend resolvers (`@forge/resolver`).
