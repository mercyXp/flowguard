# FlowGuard Setup & Deployment Guide

## 1. Prerequisites

- **Operating System:** Windows 11 (or macOS / Linux)
- **Node.js:** **Node.js 22.x (22.23.4+) or Node.js 24.x (24.22.1+)** LTS is officially supported by `@forge/cli`.
  - *Note:* If your machine runs a newer non-LTS version (such as `26.x`), Forge CLI prints a warning. To switch cleanly to Node 24 LTS on Windows:
    ```powershell
    winget install CoreyButler.NVMforWindows
    nvm install 24
    nvm use 24
    ```
    Verify with `node -v` (expected `v24.x.x`).
- **npm:** `10+` or `11+`
- **Atlassian Forge CLI:** `@forge/cli@16.1.0` or newer (`npm install -g @forge/cli`)
- **Atlassian Account & Site:**
  - An Atlassian Developer account authenticated via `forge login`.
  - Membership in a Forge Developer Space (`forge developer-spaces list` or `forge developer-spaces create "FlowGuard Dev"`).
  - A Jira Cloud site (and optionally Confluence Cloud / Rovo) for installation, or a Forge demo site provisioned with `forge site provision`.

## 2. Local Installation & Build

Run from `C:\flowguard`:

```powershell
# 1. Install backend & root test dependencies
npm install

# 2. Install Custom UI frontend dependencies
npm --prefix static/flowguard-ui install

# 3. Build the Custom UI static bundle (required before Forge deploy/tunnel)
npm run build:ui
```

Expected build output: `static/flowguard-ui/dist/index.html` and bundled assets under `static/flowguard-ui/dist/assets/`.

## 3. Local Browser Preview (Demonstration Mode)

To inspect the React UI locally outside Jira Cloud:

```powershell
npm run dev:ui
```

Open the local Vite URL printed in the terminal. Because Jira's Forge iframe is not present in standalone browser mode, FlowGuard explicitly reports that live Jira is unreachable and lets you switch to **Demo Data** (`CORE` and `WEB` sample projects).

## 4. Registering, Deploying, and Installing on Jira Cloud

> **Important:** Run these commands only when you are ready to register and install into your Atlassian site.

1. **Authenticate & verify Developer Space:**
   ```powershell
   forge whoami
   forge developer-spaces list
   ```
   If you have no Developer Space yet:
   ```powershell
   forge developer-spaces create "FlowGuard Dev"
   ```

2. **Register FlowGuard** (replaces the placeholder `app.id` in `manifest.yml` with your real Forge App ID):
   ```powershell
   forge register
   ```

3. **Lint & build UI:**
   ```powershell
   npm run build:ui
   forge lint
   ```

4. **Deploy to development environment:**
   ```powershell
   forge deploy
   ```

5. **Install onto your Jira Cloud site** (and Confluence Cloud if present on the same site):
   ```powershell
   forge install --site your-site.atlassian.net --product jira
   ```
   If Confluence is on the same site and you use Rovo/Confluence features, verify permissions prompted during `forge install`.

6. **Live tunneling during development (optional):**
   ```powershell
   forge tunnel
   ```

## 5. Post-Install Verification Checklist

1. Open Jira (`https://your-site.atlassian.net`) -> **Apps** -> **FlowGuard** (or open any Jira project and click the **FlowGuard** tab).
2. Confirm the top banner reads **LIVE JIRA DATA** and projects appear in the **Jira Project** dropdown.
3. Verify issues, risks, and Confluence **Project Context** pages match your current user permissions.
4. Test **Create Follow-Up Task** from a risk and verify the created Jira key opens in Jira.
5. If Rovo is enabled on your site, open Rovo Chat, select **FlowGuard Delivery Assistant**, and ask *"What is putting `<KEY>` at risk?"*.
