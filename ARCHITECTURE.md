# PMHQ Portal — Solution Architecture
**Version:** 1.2 | **Date:** May 2026

---

## 1. Project Overview

PMHQ (Product Manager HQ) is an AI-native web portal for Product Managers. It provides a unified interface to author, run, and monitor AI agents, workflows, rules, and MCP integrations — with zero CLI requirement.

**Core Design Decisions (from PRD v1.2):**
- ✅ **Local-first**: Nothing persisted server-side. All configs live on user's machine.
- ✅ **Free forever**: No payment tiers, usage caps, or purchase flows.
- ✅ **MCP-only integrations**: Jira, Slack, GitHub, Notion all via MCP servers.
- ✅ **Disabled-by-default**: Every MCP server, agent, workflow, and rule is INACTIVE until user explicitly enables.
- ✅ **Credential dialog + .env write-back**: MCP credentials saved to local `.env` and backend proxy.
- ✅ **Repo Folder Sync**: Sync all portal-authored files to designated workspace folder with sync preview.
- ✅ **Read-only GitHub**: No write-back, no PRs, no commits.
- ✅ **Strict SKILL.md schema**: Enforced frontmatter: `name`, `description`, `version`.

---

## 2. File Structure

```
pmhq/
├── index.html                  # Main SPA entry point
├── pmhq-standalone.html        # Self-contained single-file deployment (v1.2)
├── ARCHITECTURE.md             # This file
│
├── css/
│   ├── tokens.css              # Design tokens: colors, spacing, typography
│   └── base.css                # Global styles + component library + PRD v1.2 animations
│
├── js/
│   ├── store.js                # State (+ Skills, MCP disabled-by-default, workspace folder, sync preview)
│   ├── router.js               # Client-side router
│   └── ui.js                   # UI helpers (updated statusBadge for disabled/credentials_saved)
│
└── pages/
    ├── dashboard.js            # Dashboard + Quick Setup Checklist + empty state
    ├── agents.js               # AI Agents + Generate from Description + Skills attachment
    └── other-pages.js          # Workflows, RunConsole, MCP Manager (v1.2), Skills Library,
                                # Rules, Kanban, Analytics, RepoSidebar (sync preview), RepoPage
```

---

## 3. PRD v1.2 Changes Implemented

### 3.1 Disabled-by-Default Configuration (§9.9 — Global P0)
- All SEED_MCP_SERVERS now start with `status: 'disabled'`, `credentialsSaved: false`, `enabled: false`
- New MCP state machine: `disabled → credentials_saved → connected`
- Grey pill badge for Disabled, Yellow for "Credentials saved — not connected", Green pulse for Connected
- Enable toggle greyed out until credentials are saved
- Activation confirmation dialog for workflows and MCP servers

### 3.2 MCP Credential Entry Dialog + Local .env Write-Back (§6.4 — P0)
- Password-type input fields with show/hide toggle per credential
- "Save Credentials" action shows exact keys added: "Added JIRA_TOKEN, JIRA_BASE_URL to /workspace/.env"
- `.gitignore` reminder comment shown
- Credentials stored in Store (encrypted simulation) + sessionStorage
- "Credentials saved — not connected" state shown clearly on card
- "Test Connection" button validates before enabling

### 3.3 Claude Desktop / Cursor Config Import (§9.2 — P0)
- "Import Config" button in MCP Manager toolbar
- Pastes `claude_desktop_config.json` or `~/.cursor/mcp.json` JSON
- All imported servers default to `Disabled` state
- Credentials NOT imported — user must re-enter (by design)

### 3.4 Repo Folder Sync with Preview (§6.5 — P0)
- `Store.getSyncPreview()` returns `{ newCount, modCount, files }`
- Sync preview shown before write: "3 new files, 1 modified, 0 deleted"
- `Store.markAllSynced()` resets `unsyncedChanges` counter and marks all files synced
- Workspace folder tracked via `workspaceFolderLinked` / `workspaceFolderName`
- Sync button in toolbar shows count: "Sync (5 unsaved)"

### 3.5 Quick Setup Checklist (§9.9 P1)
- Dashboard shows 4-step guided flow for new users:
  1. Link workspace folder → 2. Connect MCP server → 3. Enable template agent → 4. Run first workflow
- Progress bar tracks completion
- Each step is a clickable shortcut to the relevant page
- Dismissed automatically when all 4 steps complete

### 3.6 Skills Library Page (§9.4 — P0)
- Full page at `/skills` with system skills (6 pre-loaded) + custom skills
- Strict SKILL.md schema validation: `name`, `description`, `version` required
- Live validation feedback in the skill editor
- Split-pane editor: frontmatter + Markdown body + live card preview
- "Generate skill content" AI assist
- "Duplicate" for system skills to create editable copies
- Download as `SKILL.md`

### 3.7 Agent Authoring Studio Enhancements (§7.1, §7.4 — P1)
- "Generate from description" box at top of new agent modal
- Plain-English input auto-fills: name, description, model, system prompt, temperature, tokens, tags
- Skills Library multi-select (checkboxes from available skills)
- New agents default to `Inactive` status

### 3.8 Dashboard Empty State + Unsynced Badge
- Callout when no MCP connected and no agents active: "Nothing is running yet"
- Unsynced changes badge in topbar toolbar: "🔄 Sync (5 unsaved)"
- Hides automatically when count = 0

---

## 4. State Shape (v1.2)

```javascript
{
  agents, workflows, rules, runHistory, kanban,
  skills: SkillDefinition[],           // NEW: Skills Library
  mcpServers: [{
    status: 'disabled'|'credentials_saved'|'connected',
    credentialsSaved: boolean,
    enabled: boolean,
    // ...
  }],
  workspaceFolderLinked: boolean,       // NEW: v1.2
  workspaceFolderName: string|null,     // NEW: v1.2
  unsyncedChanges: number,              // NEW: v1.2
  isFirstVisit: boolean,                // NEW: v1.2
  quickSetup: {                         // NEW: v1.2
    step1: boolean, step2: boolean, step3: boolean, step4: boolean
  },
  pmhqFiles: {
    agents:    [{..., synced: boolean}],  // synced flag added
    skills, rules, workflows
  },
  repoLinked, repoName, repoTree, envKeys, currentPage, user
}
```

---

## 5. How to Run

```bash
# Option A: Open standalone directly
# Windows: double-click pmhq-standalone.html
# Mac/Linux: open pmhq-standalone.html

# Option B: Local server (recommended)
cd pmhq
python -m http.server 3000
# Open: http://localhost:3000
```

---

*PMHQ Portal v1.2 — Built May 2026*
*Implements all PRD v1.2 P0 requirements: disabled-by-default, credential dialog + .env write-back, repo folder sync, skills library, quick setup checklist.*
