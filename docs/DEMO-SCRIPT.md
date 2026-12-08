# FlowGuard Codegeist 2026 Demo Script (Under 5 Minutes)

**Goal:** Show how FlowGuard unifies Jira delivery signals, Confluence decisions, explainable risk rules, and confirmation-gated action in one workspace.

---

### 0:00 – 0:40 | Problem & Introduction
- **Narration:** *"Engineering leads and release managers often miss delivery risks because signals are scattered—overdue tasks in Jira, hidden blocking links, unassigned bugs, and unapproved decisions buried in Confluence. FlowGuard brings these signals together and explains **why** each risk exists."*
- **Action:** Open Jira Cloud -> click **Apps -> FlowGuard** (or the **FlowGuard** tab inside your target Jira project).
- **Point out:** The **LIVE JIRA DATA** indicator, Project Selector dropdown, and last-updated timestamp.

### 0:40 – 1:45 | Screen 1: Project Overview
- **Show:**
  - **Delivery Health Score & Explanation:** Point out the deterministic formula (`Starts at 100 and subtracts capped rule-based deductions...`) — no black-box AI score.
  - **KPI Cards & Risk Summary Cards:** Open, Completed, Overdue, Blocked, High-Priority Open, and Critical/High/Medium/Low counts.
  - **Charts:** Issue Status Distribution, Risk Distribution, Work Completion Donut, and Overdue Age Breakdown.
  - **Recommended Actions:** Show the prioritized action list linked directly to evidence.

### 1:45 – 2:55 | Screen 2: Delivery Risks & Follow-Up Action
- **Action:** Click **Delivery Risks** in the navy sidebar (or click the **Critical Risks** card).
- **Show:**
  - Filter by Severity (`Critical`) or search an issue key.
  - Expand/read a risk card showing **Why detected**, **Evidence**, clickable Jira issue chips, and linked Confluence pages.
  - Click a Jira issue chip to show it opens the real Jira issue.
  - Click **Create Follow-Up Task** on a risk -> review the pre-filled summary/description -> check the explicit confirmation box -> click **Confirm & Create Task** -> show the newly created real Jira issue key and link.

### 2:55 – 3:40 | Screen 3: Project Context (Confluence)
- **Action:** Click **Project Context** in the sidebar.
- **Show:**
  - Accessible Confluence pages automatically matched to the project (Technical Decisions, Release Plans, Requirements).
  - Highlight how FlowGuard distinguishes **Unresolved Decisions** (e.g., pending approval) from approved docs or casual mentions, strictly under user permissions.

### 3:40 – 4:30 | Screen 4: Delivery Assistant & Rovo + Screen 5: Settings
- **Action:** Click **Delivery Assistant**.
- **Ask:** Click *"What is putting this project at risk?"* and *"What decisions could delay the release?"*.
- **Show:** Structured **Verified Facts**, **Recommended Next Steps**, **Data Gaps & Assumptions**, and clickable **Sources**. *(If Rovo is enabled on the site, also show **FlowGuard Delivery Assistant** in Rovo Chat calling `get-project-health` / `get-delivery-risks`.)*
- **Quickly show Settings:** Aging threshold (14 days), Release warning window, High-priority names, and Forge KVS integration status.

### 4:30 – 4:50 | Closing
- **Narration:** *"FlowGuard turns scattered Jira and Confluence signals into transparent, actionable delivery decisions — helping teams see delivery risks before they become delivery failures."*
