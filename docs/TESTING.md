# FlowGuard Testing Report

## 1. Test Commands

Run everything from `C:\flowguard`:

```powershell
npm run check:all
```

This executes in order:
1. `npm run typecheck` — Backend & test TypeScript verification (`tsc --noEmit`)
2. `npm run test` — Backend unit & mocked integration tests (`vitest run`)
3. `npm run typecheck:ui` — Custom UI React TypeScript verification (`tsc --noEmit`)
4. `npm run test:ui` — Frontend component & screen flow tests (`vitest run`)
5. `npm run build:ui` — Production Custom UI build (`tsc -b && vite build`)

Offline Forge manifest validation against `@forge/manifest@13.10.0`:

```powershell
node --input-type=module -e "import { validate } from 'file:///C:/Users/munze/AppData/Roaming/npm/node_modules/@forge/cli/node_modules/@forge/manifest/out/index.js'; const res = await validate(false, 'C:/flowguard/manifest.yml'); console.log(res);"
```

---

## 2. Test Coverage & Verified Results

| Check | Scope | Result |
| :--- | :--- | :--- |
| `npm run typecheck` | `src/**/*.ts`, `tests/**/*.ts`, `vitest.config.ts` | Passed (`0` errors) |
| `tests/validation.test.ts` | Settings validation, confirmation requirement on Jira task creation, query sanitization | Passed (`3/3` tests) |
| `tests/riskEngine.test.ts` | Empty projects, duplicate deduplication, completed issue exclusion, missing/invalid dates, all 8 risk rules, configurable aging threshold, release versions, Confluence decision distinction | Passed (`9/9` tests) |
| `tests/assistantService.test.ts` | Risk summary citations, issue-key lookup & unknown keys, empty-project honesty | Passed (`3/3` tests) |
| `tests/jiraConfluence.test.ts` | Mocked Jira `/rest/api/3/search/jql` `nextPageToken` pagination, ADF parsing, `403` error propagation, confirmation-gated Jira issue creation, Confluence `403` handling & CQL result parsing | Passed (`4/4` tests) |
| `npm run typecheck:ui` | `static/flowguard-ui/src/**/*.{ts,tsx}` | Passed (`0` errors) |
| `static/flowguard-ui/src/__tests__/App.test.tsx` | Non-Forge error handling, Demo Preview switching, all 5 screens, Risk Register, Follow-Up Task modal confirmation guard, Assistant Q&A, Settings screen | Passed (`1/1` suite, `1` integration test) |
| `npm run build:ui` | Vite production bundle to `static/flowguard-ui/dist/` | Passed (`0` errors) |
| `@forge/manifest` schema check | `manifest.yml` modules, function key limits, actions, scopes | Passed (`success: true`, `0` errors) |

---

## 3. Tests Not Run / Pending Live Site Verification

The following checks could **not** be executed automatically because the app has not yet been registered (`forge register`), deployed (`forge deploy`), or installed (`forge install`) onto a live Jira Cloud site (all Atlassian environment modifications require explicit user approval):

1. **`forge lint` (remote app lookup):** Passed YAML parsing locally, but stops at `Your app could not be found` until `forge register` replaces the placeholder `app.id` in `manifest.yml`.
2. **Live Jira Cloud REST calls:** End-to-end execution of `/rest/api/3/project/search`, `/rest/api/3/search/jql`, `/rest/api/3/project/{key}/versions`, and `POST /rest/api/3/issue` inside a deployed Forge environment.
3. **Live Confluence Cloud & Rovo Chat:** End-to-end execution of `/wiki/rest/api/search` and `rovo:agent` (`flowguard-delivery-agent`) inside Jira/Confluence Cloud (requires Confluence and Rovo enabled on the target site).
4. **Live `@forge/kvs` persistence:** Settings persistence across Jira reloads inside deployed Forge storage.

---

## 4. Required Manual Verification Checklist (After Approved Deploy & Install)

1. Open FlowGuard from Jira **Apps -> FlowGuard** and inside a project's **FlowGuard** tab.
2. Confirm the **LIVE JIRA DATA** banner and real project list appear.
3. Select a project with open/overdue/blocked issues and verify all risk counts and clickable issue links open the real Jira issues.
4. Open **Project Context** and verify accessible Confluence pages appear (and restricted pages remain hidden).
5. Trigger **Create Follow-Up Task** from a risk, confirm creation, and verify the new Jira issue exists in Jira.
6. Test **FlowGuard Delivery Assistant** in Rovo Chat (if Rovo is enabled on your site).
