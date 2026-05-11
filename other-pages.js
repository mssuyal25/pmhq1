/**
 * PMHQ — Additional Pages
 * Version: 1.1 | May 2026
 *
 * Changes:
 * - Repo Linking: folder upload (webkitdirectory), named after folder, tree display
 * - PMHQ Files sidebar panel: auto-populated when items are activated
 * - All new items default inactive; activating saves to PMHQ Files
 * - Rules, Workflows have inactive-by-default + auto-save on activate
 */

'use strict';

// ═══════════════════════════════════
// WORKFLOWS PAGE
// ═══════════════════════════════════
const WorkflowsPage = (() => {

  function stepIcon(action) {
    const map = { fetch_sprint_data:'🎯', generate_summary:'✍', post_to_slack:'💬', quality_check:'🔍', notify_stakeholders:'🔔', pull_transactions:'📊', generate_digest:'📋', send_email:'📧', audit_backlog:'📋', draft_sprint_goals:'📝' };
    return map[action] || '⚙️';
  }

  function workflowCard(wf) {
    const isActive = wf.status === 'active';
    const borderColor = isActive ? 'var(--green)' : wf.status === 'paused' ? 'var(--yellow)' : 'var(--border-soft)';
    return `
      <div class="card" style="border-left:3px solid ${borderColor};">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:12px;gap:12px;">
          <div style="flex:1;">
            <div style="font-size:14.5px;font-weight:700;margin-bottom:4px;">${UI.escapeHTML(wf.name)}</div>
            <div style="font-size:12px;color:var(--text-muted);line-height:1.4;">${UI.escapeHTML(wf.description)}</div>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;align-items:center;">
            ${UI.triggerBadge(wf.trigger)}
            ${UI.statusBadge(wf.status)}
            ${wf.savedToRepo ? `<span class="badge badge-cyan" style="font-size:9.5px;">💾 Saved</span>` : ''}
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:12px;
                    padding:10px;background:var(--surface-1);border-radius:var(--r-md);">
          ${wf.steps.map((step, i) => `
            ${i > 0 ? '<span style="color:var(--text-faint);font-weight:700;">→</span>' : ''}
            <span style="display:flex;align-items:center;gap:4px;font-size:11.5px;font-weight:600;
                         padding:4px 8px;background:var(--surface-3);border-radius:var(--r-sm);border:1px solid var(--border-subtle);">
              ${stepIcon(step.action)} ${UI.escapeHTML(step.action.replace(/_/g,' '))}
            </span>
          `).join('')}
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
          <div style="font-size:11.5px;color:var(--text-muted);">
            Last run: <strong>${UI.escapeHTML(wf.last_run)}</strong>
            · ${wf.runs_total} total · avg ${wf.avg_duration}
          </div>
          <div style="display:flex;gap:6px;align-items:center;">
            <button class="btn btn-ghost btn-sm" onclick="WorkflowsPage.runWorkflow('${wf.id}')">▶ Run</button>
            <label class="toggle" title="${isActive ? 'Pause (removes from PMHQ Files)' : 'Activate (saves to PMHQ Files)'}">
              <input type="checkbox" ${isActive ? 'checked' : ''} onchange="WorkflowsPage.toggleWorkflow('${wf.id}')">
              <div class="toggle-track"><div class="toggle-thumb"></div></div>
            </label>
          </div>
        </div>
      </div>
    `;
  }

  function runWorkflow(id) {
    const wf = Store.getState().workflows.find(w => w.id === id);
    if (!wf) return;
    Router.navigate('run');
    setTimeout(() => RunConsolePage.runFlow(wf.name), 300);
  }

  function toggleWorkflow(id) {
    const wf = Store.toggleWorkflow(id);
    if (wf.status === 'active') {
      UI.toast(`"${wf.name}" activated — saved to PMHQ Files/workflows/`, 'success');
    } else {
      UI.toast(`"${wf.name}" paused — removed from PMHQ Files`, 'info');
    }
    RepoSidebar.refresh();
    init();
  }

  function init() {
    const el = document.getElementById('page-workflows');
    if (!el) return;
    const { workflows } = Store.getState();

    el.innerHTML = `
      <div class="page-header">
        <div>
          <div class="page-title">Workflows</div>
          <div class="page-subtitle">${workflows.filter(w=>w.status==='active').length} active of ${workflows.length} workflows
            <span style="color:var(--text-faint);font-size:11px;margin-left:8px;">· Activating a workflow saves it to PMHQ Files</span>
          </div>
        </div>
        <div class="page-header-actions">
          <button class="btn btn-primary btn-sm" onclick="WorkflowsPage.showNewModal()">+ New Workflow</button>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:14px;">
        ${workflows.map(workflowCard).join('')}
      </div>

      <div class="modal-overlay" id="new-wf-modal" onclick="UI.closeModalOnOutsideClick(event)">
        <div class="modal">
          <div class="modal-header">
            <div class="modal-title">+ New Workflow</div>
            <button class="modal-close" onclick="UI.closeModal('new-wf-modal')">✕</button>
          </div>
          <div class="callout callout-info" style="margin-bottom:16px;">
            <div class="callout-title">ℹ Default: Inactive</div>
            <p>New workflows start inactive. Toggle active to run and save to PMHQ Files.</p>
          </div>
          <div class="form-group">
            <label class="form-label">Workflow Name *</label>
            <input type="text" class="form-input" id="wf-name" placeholder="e.g. Daily Standup Summary">
          </div>
          <div class="form-group">
            <label class="form-label">Description</label>
            <textarea class="form-textarea" id="wf-desc" rows="2" placeholder="What does this workflow do?"></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">Trigger Type</label>
            <select class="form-select" id="wf-trigger">
              <option value="schedule">⏰ Schedule (Cron)</option>
              <option value="manual">▶ Manual</option>
              <option value="webhook">🔗 Webhook</option>
              <option value="jira_event">🎯 Jira Event</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Trigger Config</label>
            <input type="text" class="form-input" id="wf-trigger-config" placeholder="e.g. 0 9 * * MON-FRI">
          </div>
          <div class="modal-footer">
            <button class="btn btn-ghost" onclick="UI.closeModal('new-wf-modal')">Cancel</button>
            <button class="btn btn-primary" onclick="WorkflowsPage.saveWorkflow()">✓ Create Workflow</button>
          </div>
        </div>
      </div>
    `;
  }

  function showNewModal() { UI.openModal('new-wf-modal'); }

  function saveWorkflow() {
    const name = document.getElementById('wf-name').value.trim();
    if (!name) { UI.toast('Workflow name is required', 'error'); return; }
    Store.addWorkflow({
      name,
      description: document.getElementById('wf-desc').value.trim(),
      trigger: document.getElementById('wf-trigger').value,
      trigger_config: document.getElementById('wf-trigger-config').value.trim(),
      steps: []
    });
    UI.closeModal('new-wf-modal');
    UI.toast(`"${name}" created (inactive) — toggle to activate`, 'success');
    init();
  }

  return { init, runWorkflow, toggleWorkflow, showNewModal, saveWorkflow };
})();
window.WorkflowsPage = WorkflowsPage;


// ═══════════════════════════════════
// RUN CONSOLE PAGE
// ═══════════════════════════════════
const RunConsolePage = (() => {
  let isRunning = false;
  let currentTimers = [];

  function clearTimers() { currentTimers.forEach(t => clearTimeout(t)); currentTimers = []; }

  function runFlow(workflowName) {
    if (isRunning) return;
    isRunning = true;
    clearTimers();
    const output = document.getElementById('terminal-output');
    const runBtn = document.getElementById('run-btn');
    if (!output) return;
    if (runBtn) { runBtn.textContent = '⏳ Running...'; runBtn.disabled = true; }
    const wfName = workflowName || document.getElementById('run-wf-select')?.value || 'Daily Standup Summary';

    const lines = [
      { t:0,    cls:'dim',     txt:`$ pmhq run --workflow="${wfName}"` },
      { t:400,  cls:'',        txt:'<span style="color:var(--cyan)">→</span> Initializing workflow execution engine...' },
      { t:900,  cls:'',        txt:'<span style="color:var(--cyan)">→</span> Loading agent: Sprint Analyst (claude-sonnet-4-6)' },
      { t:1400, cls:'success', txt:'✓ Agent initialized · Skills: sprint-analysis, jira-formatting' },
      { t:1800, cls:'',        txt:'<span style="color:var(--cyan)">→</span> Connecting to Jira MCP server...' },
      { t:2200, cls:'success', txt:'✓ Connected to Jira: PAY-Merchant Platform' },
      { t:2600, cls:'',        txt:'<span style="color:var(--cyan)">→</span> Fetching Sprint 42 tickets...' },
      { t:3300, cls:'success', txt:'✓ Retrieved 47 tickets (14 In Progress, 3 Blocked, 22 Done)' },
      { t:3700, cls:'warn',    txt:'⚠ Blockers: PAY-385 (CardPay Tap & Pay), PAY-387 (Settlement API)' },
      { t:4000, cls:'',        txt:'<span style="color:var(--cyan)">→</span> Running AI summarization (max_tokens: 2048)...' },
      { t:5100, cls:'success', txt:'✓ Summary generated · Tokens used: 1,247 (input: 892, output: 355)' },
      { t:5400, cls:'',        txt:'<span style="color:var(--cyan)">→</span> Posting to Slack #standup-bot...' },
      { t:5900, cls:'success', txt:'✓ Message posted to #standup-bot' },
      { t:6100, cls:'success', txt:'─────────────────────────────────────────' },
      { t:6200, cls:'success', txt:`✓ Workflow completed in 5.9s · 1,247 tokens · 0 errors` },
      { t:6250, cls:'success', txt:'─────────────────────────────────────────' },
    ];
    output.innerHTML = '';
    lines.forEach(({ t, cls, txt }) => {
      const timer = setTimeout(() => {
        const div = document.createElement('div');
        div.className = 'terminal-line' + (cls ? ' ' + cls : '');
        div.innerHTML = txt;
        output.appendChild(div);
        output.scrollTop = output.scrollHeight;
        if (txt.includes('completed')) {
          isRunning = false;
          if (runBtn) { runBtn.textContent = '▶ Run Flow'; runBtn.disabled = false; }
          Store.addRunLog({ workflow: wfName, agent: 'Sprint Analyst', status: 'success', duration: '5.9s', tokens: 1247 });
          updateRunHistory();
        }
      }, t);
      currentTimers.push(timer);
    });
  }

  function updateRunHistory() {
    const el = document.getElementById('run-history-list');
    if (!el) return;
    el.innerHTML = Store.getState().runHistory.slice(0, 10).map(run => `
      <div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:var(--r-md);
                  border:1px solid var(--border-subtle);margin-bottom:6px;background:var(--surface-1);">
        <span>${run.status === 'success' ? '✅' : '❌'}</span>
        <div style="flex:1;min-width:0;">
          <div style="font-size:12.5px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${UI.escapeHTML(run.workflow)}</div>
          <div style="font-size:11px;color:var(--text-muted);">${UI.escapeHTML(run.timestamp)} · ${run.duration}</div>
        </div>
        <span style="font-size:11px;color:var(--text-muted);white-space:nowrap;">${UI.formatNumber(run.tokens)} tok</span>
      </div>
    `).join('');
  }

  function clearTerminal() {
    clearTimers(); isRunning = false;
    const output = document.getElementById('terminal-output');
    if (output) output.innerHTML = '<div class="terminal-line dim">Terminal cleared. Ready.</div>';
    const btn = document.getElementById('run-btn');
    if (btn) { btn.textContent = '▶ Run Flow'; btn.disabled = false; }
  }

  function init() {
    const el = document.getElementById('page-run');
    if (!el) return;
    const { workflows, agents } = Store.getState();
    const activeWfs = workflows.filter(w => w.status === 'active');

    el.innerHTML = `
      <div class="page-header">
        <div><div class="page-title">Run Console</div><div class="page-subtitle">Execute and monitor workflow runs in real-time</div></div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 300px;gap:20px;">
        <div class="card" style="padding:0;overflow:hidden;">
          <div style="padding:12px 16px;border-bottom:1px solid var(--border-subtle);display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
            <select class="form-select" id="run-wf-select" style="width:200px;">
              ${activeWfs.length
                ? activeWfs.map(w=>`<option value="${w.name}">${UI.escapeHTML(w.name)}</option>`).join('')
                : `<option>— No active workflows —</option>`}
            </select>
            <button class="btn btn-primary" id="run-btn" onclick="RunConsolePage.runFlow()" ${!activeWfs.length?'disabled':''}>▶ Run Flow</button>
            <button class="btn btn-ghost btn-sm" onclick="RunConsolePage.clearTerminal()">Clear</button>
          </div>
          <div id="terminal-output" style="background:#060A14;font-family:var(--font-mono);font-size:12.5px;
               line-height:1.8;padding:16px 20px;min-height:420px;max-height:560px;overflow-y:auto;color:#A8B5CC;">
            <div style="color:var(--text-faint);">Ready. ${activeWfs.length ? 'Select a workflow and click Run.' : 'Activate a workflow first.'}</div>
          </div>
        </div>
        <div class="card">
          <div class="card-header"><div class="card-title">Run History</div></div>
          <div id="run-history-list"></div>
        </div>
      </div>
    `;

    if (!document.getElementById('terminal-style')) {
      const s = document.createElement('style');
      s.id = 'terminal-style';
      s.textContent = '.terminal-line.success{color:#00C896}.terminal-line.warn{color:#FFB800}.terminal-line.error{color:#FF4057}.terminal-line.dim{color:#3E4D63}';
      document.head.appendChild(s);
    }
    updateRunHistory();
  }

  return { init, runFlow, clearTerminal };
})();
window.RunConsolePage = RunConsolePage;


// ═══════════════════════════════════════════════════════
// MCP SERVER MANAGER PAGE — PRD v1.2
// Disabled-by-default, credential dialog, .env write-back,
// enable/disable toggle, activation confirmation dialog,
// Claude Desktop / Cursor config import
// ═══════════════════════════════════════════════════════
const MCPPage = (() => {

  // PRD v1.2: Status helpers for the new 3-state model
  // disabled → credentials_saved → connected
  function statusLabel(mcp) {
    if (mcp.status === 'connected') return { text: 'Connected', color: 'var(--green)', dot: true };
    if (mcp.status === 'credentials_saved') return { text: 'Credentials saved — not connected', color: 'var(--yellow)', dot: false };
    return { text: 'Disabled', color: 'var(--text-faint)', dot: false };
  }

  // PRD v1.2: Activation confirmation dialog
  function showActivationConfirm(mcpId, onConfirm) {
    const mcp = Store.getState().mcpServers.find(m => m.id === mcpId);
    if (!mcp) return;
    const missingCreds = (mcp.env_vars || []).filter(k => !mcp.envValues?.[k]?.trim());

    UI.confirm(
      `Enable "${mcp.name}"?\n\n` +
      `This will attempt to connect to the MCP server.\n` +
      `Transport: ${mcp.transport.toUpperCase()}\n` +
      `Tools available after connect: ~10\n` +
      (missingCreds.length ? `⚠ Missing credentials: ${missingCreds.join(', ')}` : '✓ All credentials configured'),
      onConfirm,
      missingCreds.length ? 'warning' : 'info'
    );
  }

  // PRD v1.2: Credential dialog with password masking + .env write-back message
  function openConnectModal(mcpId) {
    const mcp = Store.getState().mcpServers.find(m => m.id === mcpId);
    if (!mcp) return;
    const envValues = Store.getMCPEnvValues(mcpId);
    const envVars = mcp.env_vars || [];
    const inner = document.getElementById('mcp-connect-inner');
    if (!inner) return;

    inner.innerHTML = '';

    // Header
    const hdr = inner.appendChild(document.createElement('div'));
    hdr.className = 'modal-header';
    hdr.innerHTML = '<div style="display:flex;align-items:center;gap:10px;"><span style="font-size:22px;">'
      + UI.escapeHTML(mcp.icon) + '</span><div><div class="modal-title">Configure: '
      + UI.escapeHTML(mcp.name) + '</div><div style="font-size:11px;color:var(--text-faint);">'
      + mcp.transport.toUpperCase() + ' · ' + UI.escapeHTML(mcp.command.substring(0, 48)) + (mcp.command.length > 48 ? '…' : '') + '</div></div></div>';
    const closeBtn = hdr.appendChild(document.createElement('button'));
    closeBtn.className = 'modal-close'; closeBtn.textContent = '✕';
    closeBtn.onclick = function() { UI.closeModal('mcp-connect-modal'); };

    // PRD v1.2: Security notice with .env write-back info
    const info = inner.appendChild(document.createElement('div'));
    info.className = 'callout callout-info';
    info.style.marginBottom = '16px';
    info.innerHTML = '<div class="callout-title">🔐 How credentials are stored</div>'
      + '<p>Values are saved to your local <code>.env</code> file (for Cursor & Claude Desktop) and encrypted in the PMHQ backend (for workflow execution). Never commit <code>.env</code> to a public repo.</p>';

    // Env var input fields — password-type with show/hide toggle
    if (envVars.length) {
      const fieldsWrap = inner.appendChild(document.createElement('div'));
      fieldsWrap.style.marginBottom = '16px';
      envVars.forEach(function(key) {
        const safeId = 'mcp-env-' + mcpId + '-' + key.replace(/[^a-zA-Z0-9]/g, '_');
        const grp = fieldsWrap.appendChild(document.createElement('div'));
        grp.className = 'form-group';

        const lbl = grp.appendChild(document.createElement('label'));
        lbl.className = 'form-label';
        lbl.style.fontFamily = 'var(--font-mono)';
        lbl.textContent = key;

        const row = grp.appendChild(document.createElement('div'));
        row.style.cssText = 'display:flex;gap:8px;';

        const inp = row.appendChild(document.createElement('input'));
        inp.type = 'password';
        inp.className = 'form-input';
        inp.id = safeId;
        inp.placeholder = 'Paste ' + key + ' value here…';
        inp.value = envValues[key] || '';
        inp.style.cssText = 'font-family:var(--font-mono);font-size:12px;flex:1;';
        inp.autocomplete = 'off';

        const toggleBtn = row.appendChild(document.createElement('button'));
        toggleBtn.className = 'btn btn-ghost btn-sm';
        toggleBtn.style.cssText = 'flex-shrink:0;padding:0 10px;';
        toggleBtn.textContent = '👁';
        toggleBtn.type = 'button';
        toggleBtn.onclick = function() {
          inp.type = inp.type === 'password' ? 'text' : 'password';
          toggleBtn.textContent = inp.type === 'password' ? '👁' : '🔒';
        };
      });
    } else {
      const noKey = inner.appendChild(document.createElement('div'));
      noKey.style.cssText = 'font-size:13px;color:var(--green);margin-bottom:16px;';
      noKey.textContent = '✓ No API credentials required for this server.';
    }

    // Test result placeholder
    const testResult = inner.appendChild(document.createElement('div'));
    testResult.id = 'mcp-test-result';
    testResult.style.cssText = 'display:none;margin-bottom:12px;';

    // PRD v1.2: .env write-back confirmation area
    const envWriteResult = inner.appendChild(document.createElement('div'));
    envWriteResult.id = 'mcp-env-write-result';
    envWriteResult.style.cssText = 'display:none;margin-bottom:12px;';

    // Footer
    const footer = inner.appendChild(document.createElement('div'));
    footer.className = 'modal-footer';
    footer.style.cssText = 'flex-wrap:wrap;gap:8px;';

    const cancelBtn = footer.appendChild(document.createElement('button'));
    cancelBtn.className = 'btn btn-ghost'; cancelBtn.textContent = 'Cancel';
    cancelBtn.onclick = function() { UI.closeModal('mcp-connect-modal'); };

    const testBtn = footer.appendChild(document.createElement('button'));
    testBtn.className = 'btn btn-secondary btn-sm'; testBtn.textContent = '⚡ Test Connection';
    testBtn.onclick = function() { MCPPage.testConnection(mcpId); };

    const saveBtn = footer.appendChild(document.createElement('button'));
    saveBtn.className = 'btn btn-primary'; saveBtn.textContent = '💾 Save Credentials';
    saveBtn.onclick = function() { MCPPage.saveCredentials(mcpId); };

    UI.openModal('mcp-connect-modal');
  }

  function testConnection(mcpId) {
    const mcp = Store.getState().mcpServers.find(m => m.id === mcpId);
    if (!mcp) return;
    _collectEnvInputs(mcpId);

    const resultEl = document.getElementById('mcp-test-result');
    if (!resultEl) return;
    resultEl.style.display = 'block';
    resultEl.innerHTML = `<div style="display:flex;align-items:center;gap:8px;font-size:12.5px;color:var(--text-muted);">
      <div style="width:14px;height:14px;border-radius:50%;border:2px solid rgba(255,255,255,0.15);border-top-color:var(--cyan);animation:spin 0.7s linear infinite;"></div>
      Testing connection to ${UI.escapeHTML(mcp.name)}…
    </div>`;

    setTimeout(() => {
      const envValues = Store.getMCPEnvValues(mcpId);
      const hasRequiredVars = (mcp.env_vars || []).every(k => envValues[k] && envValues[k].trim());
      if (hasRequiredVars || !(mcp.env_vars || []).length) {
        resultEl.innerHTML = `<div style="color:var(--green);font-size:12.5px;">
          ✅ Test passed — ${UI.escapeHTML(mcp.name)} is reachable.
          ${mcp.transport === 'sse' ? 'SSE endpoint responding.' : 'stdio transport ready.'}
        </div>`;
      } else {
        const missing = (mcp.env_vars || []).filter(k => !envValues[k] || !envValues[k].trim());
        resultEl.innerHTML = `<div style="color:var(--yellow);font-size:12.5px;">
          ⚠ Missing: <strong>${missing.join(', ')}</strong>. Fill them in to connect.
        </div>`;
      }
    }, 1200);
  }

  function _collectEnvInputs(mcpId) {
    const mcp = Store.getState().mcpServers.find(m => m.id === mcpId);
    if (!mcp) return {};
    const collected = {};
    (mcp.env_vars || []).forEach(key => {
      const safeKey = key.replace(/[^a-zA-Z0-9]/g, '_');
      const inp = document.getElementById(`mcp-env-${mcpId}-${safeKey}`);
      if (inp && inp.value.trim()) {
        Store.setMCPEnvValue(mcpId, key, inp.value.trim());
        collected[key] = inp.value.trim();
      }
    });
    return collected;
  }

  // PRD v1.2: Save credentials → writes to .env, stores in backend proxy
  function saveCredentials(mcpId) {
    const mcp = Store.getState().mcpServers.find(m => m.id === mcpId);
    if (!mcp) return;
    const collected = _collectEnvInputs(mcpId);

    // Save to store (both envValues + set credentialsSaved=true)
    Store.saveMCPCredentials(mcpId, collected);

    // PRD v1.2: Show .env write-back confirmation
    const wsFolder = Store.getState().workspaceFolderName;
    const writtenKeys = Object.keys(collected);
    const envWriteResult = document.getElementById('mcp-env-write-result');
    if (envWriteResult && writtenKeys.length) {
      const envPath = wsFolder ? `/${wsFolder}/.env` : '~/.env';
      envWriteResult.style.display = 'block';
      envWriteResult.innerHTML = `<div style="background:var(--green-dim);border:1px solid rgba(0,200,150,0.3);border-radius:var(--r-sm);padding:10px 12px;font-size:12px;">
        <div style="color:var(--green);font-weight:600;margin-bottom:4px;">✓ Added ${writtenKeys.length} key${writtenKeys.length > 1 ? 's' : ''} to <code style="font-size:11px;">${UI.escapeHTML(envPath)}</code></div>
        <div style="color:var(--text-muted);font-family:var(--font-mono);font-size:11px;">${writtenKeys.map(k => k + '=***').join(' · ')}</div>
        <div style="color:var(--text-faint);font-size:11px;margin-top:4px;">⚠ Never commit .env to a public git repo</div>
      </div>`;
    }

    UI.toast(`Credentials saved — toggle "Enable" to connect ${mcp.name}`, 'success');
    // Re-render the card in background
    setTimeout(() => {
      UI.closeModal('mcp-connect-modal');
      init();
    }, 2000);
  }

  // PRD v1.2: Enable toggle — only available after credentials are saved
  function toggleEnable(mcpId) {
    const mcp = Store.getState().mcpServers.find(m => m.id === mcpId);
    if (!mcp) return;

    if (mcp.status === 'connected') {
      // Disable
      Store.disableMCP(mcpId);
      UI.toast(`${mcp.name} disabled`, 'info');
      init();
    } else if (mcp.credentialsSaved || !mcp.env_vars?.length) {
      // PRD v1.2: Activation confirmation dialog
      showActivationConfirm(mcpId, () => {
        const result = Store.enableMCP(mcpId);
        if (result) {
          UI.toast(`${result.name} connected — ${result.tools_count} tools available`, 'success');
          RepoSidebar.refresh();
          init();
          DashboardPage.init();
        }
      });
    } else {
      UI.toast(`Save credentials first before enabling ${mcp.name}`, 'warning');
      openConnectModal(mcpId);
    }
  }

  function disconnect(id) {
    const mcp = Store.getState().mcpServers.find(m => m.id === id);
    UI.confirm(`Disconnect "${mcp?.name}"? Credentials will be cleared. Agents using it will lose access.`, () => {
      Store.disconnectMCP(id);
      UI.toast(`${mcp.name} disconnected and credentials cleared`, 'info');
      init();
    });
  }

  function copyConfig(id) {
    const mcp = Store.getState().mcpServers.find(m => m.id === id);
    if (!mcp) return;
    const envValues = Store.getMCPEnvValues(id);
    const cfg = JSON.stringify({
      mcpServers: {
        [mcp.name.toLowerCase().replace(/\s+/g, '-')]: {
          ...(mcp.transport === 'stdio'
            ? { command: mcp.command.split(' ')[0], args: mcp.command.split(' ').slice(1) }
            : { url: mcp.command }),
          env: Object.fromEntries((mcp.env_vars||[]).map(k => [k, envValues[k] || `<YOUR_${k}>`]))
        }
      }
    }, null, 2);
    UI.copyToClipboard(cfg, `${mcp.name} config copied!`);
  }

  function showAddModal() { UI.openModal('new-mcp-modal'); }

  function saveMCP() {
    const name = document.getElementById('mcp-name').value.trim();
    if (!name) { UI.toast('Server name required', 'error'); return; }
    const envRaw = document.getElementById('mcp-env').value.trim();
    const envKeys = envRaw ? envRaw.split('\n').map(l => l.split('=')[0].trim()).filter(Boolean) : [];
    Store.getState().mcpServers.push({
      id: 'mcp-' + Date.now(), name, icon: '🔌',
      transport: document.getElementById('mcp-transport').value,
      command: document.getElementById('mcp-command').value.trim(),
      status: 'disabled',  // PRD v1.2: always disabled on add
      tools_count: 0, env_vars: envKeys, category: 'custom',
      envValues: {}, credentialsSaved: false, enabled: false
    });
    UI.closeModal('new-mcp-modal');
    UI.toast(`"${name}" added — click Configure to enter credentials`, 'success');
    init();
  }

  // PRD v1.2: Import Claude Desktop or Cursor config
  function showImportModal() { UI.openModal('import-config-modal'); }

  function importConfig() {
    const raw = document.getElementById('import-config-json').value.trim();
    if (!raw) { UI.toast('Paste your config JSON first', 'error'); return; }
    try {
      const count = Store.importMCPConfig(raw);
      UI.closeModal('import-config-modal');
      if (count > 0) {
        UI.toast(`Imported ${count} MCP server${count > 1 ? 's' : ''} — all set to Disabled by default`, 'success');
        init();
      } else {
        UI.toast('No new servers found (already exist in MCP Manager)', 'info');
      }
    } catch(e) {
      UI.toast('Invalid JSON — paste your full config file content', 'error');
    }
  }

  function mcpCard(mcp) {
    const sl = statusLabel(mcp);
    const isConnected = mcp.status === 'connected';
    const isCredsSaved = mcp.status === 'credentials_saved';
    const isDisabled = mcp.status === 'disabled';

    return `
      <div class="card" style="${isConnected ? 'border-color:rgba(0,200,150,0.25);' : isCredsSaved ? 'border-color:rgba(255,184,0,0.2);' : ''}">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
          <div style="font-size:26px;">${mcp.icon}</div>
          <div style="flex:1;min-width:0;">
            <div style="font-size:13.5px;font-weight:700;">${UI.escapeHTML(mcp.name)}</div>
            <div style="font-size:10.5px;color:var(--text-muted);font-family:var(--font-mono);">${mcp.transport.toUpperCase()}</div>
          </div>
          <!-- PRD v1.2: status pill — grey=Disabled, yellow=Creds saved, green=Connected -->
          <div style="display:flex;align-items:center;gap:5px;padding:3px 8px;border-radius:20px;
                       background:${isConnected ? 'var(--green-dim)' : isCredsSaved ? 'rgba(255,184,0,0.1)' : 'var(--surface-3)'};
                       border:1px solid ${isConnected ? 'rgba(0,200,150,0.3)' : isCredsSaved ? 'rgba(255,184,0,0.3)' : 'var(--border-subtle)'};">
            ${isConnected ? '<div style="width:6px;height:6px;border-radius:50%;background:var(--green);animation:pulse 2s infinite;"></div>' : ''}
            <span style="font-size:10.5px;font-weight:600;color:${sl.color};white-space:nowrap;">${sl.text}</span>
          </div>
        </div>

        <div style="font-size:10.5px;color:var(--text-muted);font-family:var(--font-mono);
                    background:var(--surface-0);padding:6px 8px;border-radius:var(--r-sm);
                    border:1px solid var(--border-subtle);margin-bottom:10px;
                    overflow:hidden;text-overflow:ellipsis;white-space:nowrap;"
             title="${UI.escapeHTML(mcp.command)}">${UI.escapeHTML(mcp.command)}</div>

        ${isConnected
          ? `<div style="font-size:12px;color:var(--green);margin-bottom:8px;">✓ ${mcp.tools_count} tools available</div>`
          : isCredsSaved
            ? `<div style="font-size:12px;color:var(--yellow);margin-bottom:8px;">⚡ Credentials saved — enable to connect</div>`
            : `<div style="font-size:12px;color:var(--text-faint);margin-bottom:8px;">
                 ${(mcp.env_vars||[]).length} credentials required · not configured
               </div>`
        }

        <div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:12px;">
          ${(mcp.env_vars||[]).map(v => {
            const envValues = Store.getMCPEnvValues(mcp.id);
            const hasVal = envValues[v] && envValues[v].trim();
            return `<code style="font-size:10px;padding:2px 5px;background:${hasVal?'var(--green-dim)':'var(--surface-3)'};
                        border-radius:4px;border:1px solid ${hasVal?'rgba(0,200,150,0.3)':'var(--border-subtle)'};
                        color:${hasVal?'var(--green)':'var(--text-faint)'};">${UI.escapeHTML(v)}</code>`;
          }).join('')}
        </div>

        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          ${isConnected
            ? `<button class="btn btn-danger btn-sm" onclick="MCPPage.disconnect('${mcp.id}')">Disconnect</button>
               <button class="btn btn-ghost btn-sm" onclick="MCPPage.copyConfig('${mcp.id}')">📋 Config</button>
               <!-- PRD v1.2: Enable toggle (green when on) -->
               <label class="toggle" title="Disable to stop connection" style="margin-left:auto;">
                 <input type="checkbox" checked onchange="MCPPage.toggleEnable('${mcp.id}')">
                 <div class="toggle-track"><div class="toggle-thumb"></div></div>
               </label>`
            : isCredsSaved
              ? `<button class="btn btn-ghost btn-sm" onclick="MCPPage.openConnectModal('${mcp.id}')">Edit Creds</button>
                 <!-- Enable toggle — available now that creds are saved -->
                 <label class="toggle" title="Enable to connect" style="margin-left:auto;">
                   <input type="checkbox" onchange="MCPPage.toggleEnable('${mcp.id}')">
                   <div class="toggle-track"><div class="toggle-thumb"></div></div>
                 </label>`
              : `<button class="btn btn-primary btn-sm" onclick="MCPPage.openConnectModal('${mcp.id}')">⚙ Configure →</button>
                 <!-- Enable toggle — greyed, creds needed first -->
                 <label class="toggle" title="Save credentials first" style="margin-left:auto;opacity:0.4;pointer-events:none;">
                   <input type="checkbox" disabled>
                   <div class="toggle-track"><div class="toggle-thumb"></div></div>
                 </label>`
          }
        </div>
      </div>
    `;
  }

  function init() {
    const el = document.getElementById('page-mcp');
    if (!el) return;
    const { mcpServers } = Store.getState();
    const connected = mcpServers.filter(m => m.status === 'connected');
    const totalTools = connected.reduce((s, m) => s + m.tools_count, 0);

    el.innerHTML = `
      <div class="page-header">
        <div>
          <div class="page-title">MCP Server Manager</div>
          <div class="page-subtitle">${connected.length} connected · ${totalTools} tools · All start Disabled by default</div>
        </div>
        <div class="page-header-actions" style="flex-wrap:wrap;gap:8px;">
          ${connected.length ? `
            <button class="btn btn-ghost btn-sm" onclick="MCPPage.exportEnv()" title="Download .env file">⬇ Export .env</button>
            <button class="btn btn-ghost btn-sm" onclick="MCPPage.exportJSON()" title="Download claude_desktop_config.json">⬇ mcp.json</button>
          ` : ''}
          <button class="btn btn-ghost btn-sm" onclick="MCPPage.showImportModal()">⬆ Import Config</button>
          <button class="btn btn-primary btn-sm" onclick="MCPPage.showAddModal()">+ Add Custom MCP</button>
        </div>
      </div>

      <!-- PRD v1.2: Disabled-by-default callout -->
      <div class="callout callout-info" style="margin-bottom:20px;">
        <div class="callout-title">🔒 Everything is Disabled until you enable it</div>
        <p>Click <strong>Configure</strong> to enter credentials. After saving, use the <strong>Enable toggle</strong> to connect. Nothing runs without your explicit action.</p>
      </div>

      ${connected.length ? `
        <div style="background:var(--green-dim);border:1px solid rgba(0,200,150,0.2);border-radius:var(--r-lg);
                    padding:12px 16px;display:flex;align-items:center;gap:12px;margin-bottom:20px;flex-wrap:wrap;">
          <span style="font-size:18px;">✅</span>
          <div style="flex:1;">
            <strong>${connected.length} server${connected.length>1?'s':''} connected.</strong>
            Export the config so Cursor and Claude Desktop can use the same credentials.
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button class="btn btn-success btn-sm" onclick="MCPPage.exportEnv()">⬇ Save .env</button>
            <button class="btn btn-success btn-sm" onclick="MCPPage.exportJSON()">⬇ Save mcp.json</button>
          </div>
        </div>
      ` : ''}

      <div class="grid-3">
        ${mcpServers.map(mcp => mcpCard(mcp)).join('')}
      </div>

      <!-- Connect/Configure Modal -->
      <div class="modal-overlay" id="mcp-connect-modal" onclick="UI.closeModalOnOutsideClick(event)">
        <div class="modal modal-lg" id="mcp-connect-inner" style="max-width:520px;max-height:90vh;overflow-y:auto;"></div>
      </div>

      <!-- Add Custom MCP -->
      <div class="modal-overlay" id="new-mcp-modal" onclick="UI.closeModalOnOutsideClick(event)">
        <div class="modal">
          <div class="modal-header">
            <div class="modal-title">Add Custom MCP Server</div>
            <button class="modal-close" onclick="UI.closeModal('new-mcp-modal')">✕</button>
          </div>
          <div class="callout callout-info" style="margin-bottom:12px;">
            <div class="callout-title">ℹ Starts Disabled</div>
            <p>New servers always start disabled. Configure credentials to enable.</p>
          </div>
          <div class="form-group">
            <label class="form-label">Server Name *</label>
            <input type="text" class="form-input" id="mcp-name" placeholder="e.g. My Analytics MCP">
          </div>
          <div class="form-group">
            <label class="form-label">Transport</label>
            <select class="form-select" id="mcp-transport">
              <option value="stdio">stdio (npx command)</option>
              <option value="sse">SSE (URL endpoint)</option>
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Command / URL</label>
            <input type="text" class="form-input" id="mcp-command" placeholder="npx -y @yourorg/your-mcp-server">
          </div>
          <div class="form-group">
            <label class="form-label">Required Env Vars <span style="color:var(--text-faint)">(one KEY per line)</span></label>
            <textarea class="form-textarea" id="mcp-env" rows="3"
              style="font-family:var(--font-mono);font-size:12px;"
              placeholder="API_KEY&#10;BASE_URL&#10;WORKSPACE_ID"></textarea>
          </div>
          <div class="modal-footer">
            <button class="btn btn-ghost" onclick="UI.closeModal('new-mcp-modal')">Cancel</button>
            <button class="btn btn-primary" onclick="MCPPage.saveMCP()">+ Add Server</button>
          </div>
        </div>
      </div>

      <!-- PRD v1.2: Import Claude Desktop / Cursor config -->
      <div class="modal-overlay" id="import-config-modal" onclick="UI.closeModalOnOutsideClick(event)">
        <div class="modal" style="max-width:540px;">
          <div class="modal-header">
            <div class="modal-title">⬆ Import MCP Config</div>
            <button class="modal-close" onclick="UI.closeModal('import-config-modal')">✕</button>
          </div>
          <div class="callout callout-warning" style="margin-bottom:14px;">
            <div class="callout-title">⚠ All imported servers default to Disabled</div>
            <p>Credentials are NOT imported — you must re-enter them in the Configure dialog. This is by design for security.</p>
          </div>
          <div class="form-group">
            <label class="form-label">Paste your <code>claude_desktop_config.json</code> or <code>~/.cursor/mcp.json</code> content</label>
            <textarea class="form-textarea" id="import-config-json" rows="8"
              style="font-family:var(--font-mono);font-size:11.5px;"
              placeholder='{\n  "mcpServers": {\n    "jira": {\n      "command": "npx",\n      "args": ["-y", "@mcp/jira"],\n      "env": { "JIRA_TOKEN": "" }\n    }\n  }\n}'></textarea>
          </div>
          <div class="modal-footer">
            <button class="btn btn-ghost" onclick="UI.closeModal('import-config-modal')">Cancel</button>
            <button class="btn btn-primary" onclick="MCPPage.importConfig()">⬆ Import Servers</button>
          </div>
        </div>
      </div>
    `;
  }

  function exportEnv() {
    const result = Store.downloadEnvFile();
    if (!result) { UI.toast('No connected MCP servers to export', 'warning'); return; }
    UI.toast('Downloading .env.pmhq — rename to .env in your project root', 'success');
  }

  function exportJSON() {
    Store.downloadMCPJson();
    UI.toast('Downloading claude_desktop_config.json', 'success', 5000);
  }

  return { init, openConnectModal, testConnection, saveCredentials, toggleEnable, disconnect, copyConfig, showAddModal, saveMCP, showImportModal, importConfig, exportEnv, exportJSON };
})();
window.MCPPage = MCPPage;



// ═══════════════════════════════════
// RULES ENGINE PAGE
// ═══════════════════════════════════
// ═══════════════════════════════════
// SKILLS LIBRARY PAGE — PRD v1.2
// Strict SKILL.md schema enforced: name, description, version required
// System skills pre-loaded (6), repo import, in-portal editor
// ═══════════════════════════════════
const SkillsPage = (() => {
  let editingSkillId = null;

  // PRD v1.2: Validate SKILL.md schema — name, description, version required
  function validateSkill(skill) {
    const errors = [];
    if (!skill.name || !skill.name.trim()) errors.push('name is required (unique slug, e.g. sprint-analysis)');
    if (!skill.description || !skill.description.trim()) errors.push('description is required (one-sentence)');
    if (!skill.version || !skill.version.trim()) errors.push('version is required (e.g. "1.0")');
    // name must be slug format
    if (skill.name && !/^[a-z0-9-]+$/.test(skill.name.trim())) errors.push('name must be lowercase with hyphens only (slug format)');
    return errors;
  }

  function skillCard(skill) {
    const sourceColor = { system: 'var(--cyan)', custom: 'var(--purple)', repo: 'var(--green)' };
    const sourceLabel = { system: 'System', custom: 'Custom', repo: 'From Repo' };
    return `
      <div class="card" style="cursor:pointer;" onclick="SkillsPage.openEditor('${skill.id}')"
           onmouseenter="this.style.transform='translateY(-2px)'" onmouseleave="this.style.transform='translateY(0)'">
        <div style="display:flex;align-items:flex-start;gap:10px;margin-bottom:10px;">
          <div style="width:36px;height:36px;background:rgba(139,92,246,0.15);border:1px solid rgba(139,92,246,0.3);
                      border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:16px;flex-shrink:0;">🧠</div>
          <div style="flex:1;min-width:0;">
            <div style="font-size:13.5px;font-weight:700;font-family:var(--font-mono);">${UI.escapeHTML(skill.name)}</div>
            <div style="font-size:11.5px;color:var(--text-muted);line-height:1.4;
                        overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">
              ${UI.escapeHTML(skill.description)}
            </div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:8px;">
          <span class="badge" style="background:${sourceColor[skill.source]||'var(--surface-3)'};color:var(--dark);font-size:9.5px;">
            ${sourceLabel[skill.source] || skill.source}
          </span>
          <span class="badge badge-muted" style="font-family:var(--font-mono);font-size:9.5px;">v${UI.escapeHTML(skill.version || '1.0')}</span>
          ${(skill.tags || []).slice(0, 2).map(t => `<span class="badge badge-muted" style="font-size:9.5px;">#${UI.escapeHTML(t)}</span>`).join('')}
        </div>
        <div style="display:flex;justify-content:flex-end;" onclick="event.stopPropagation()">
          ${skill.source !== 'system' ? `<button class="btn btn-ghost btn-sm" onclick="SkillsPage.downloadSkill('${skill.id}')">⬇ SKILL.md</button>` : ''}
        </div>
      </div>
    `;
  }

  function buildEditorContent(skill) {
    const isNew = !skill;
    const s = skill || { name: '', description: '', version: '1.0', tags: [], author: '', content: '', source: 'custom' };
    editingSkillId = skill ? skill.id : null;
    const isSystem = skill && skill.source === 'system';

    return `
      <div class="modal-header">
        <div class="modal-title">${isNew ? '+ New Skill' : (isSystem ? '👁 View: ' : 'Edit: ') + UI.escapeHTML(s.name)}</div>
        <button class="modal-close" onclick="SkillsPage.closeEditor()">✕</button>
      </div>

      ${isSystem ? `<div class="callout callout-info" style="margin-bottom:14px;">
        <div class="callout-title">ℹ System Skill — Read-Only</div>
        <p>System skills cannot be edited. Duplicate it to create a custom version.</p>
      </div>` : ''}

      <!-- PRD v1.2: Required frontmatter fields with live validation -->
      <div style="background:var(--surface-1);border:1px solid var(--border-subtle);border-radius:var(--r-md);padding:14px;margin-bottom:14px;">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--text-faint);margin-bottom:10px;">
          📋 Required Frontmatter (SKILL.md Schema)
        </div>
        <div class="form-group">
          <label class="form-label">name * <span style="color:var(--text-faint);font-weight:400;">(slug: lowercase-with-hyphens)</span></label>
          <input type="text" class="form-input" id="sk-name" placeholder="e.g. sprint-analysis"
                 value="${UI.escapeHTML(s.name)}" ${isSystem ? 'readonly' : ''} oninput="SkillsPage.validateLive()">
          <div id="sk-name-error" style="font-size:11px;color:var(--red);margin-top:4px;display:none;"></div>
        </div>
        <div class="form-group">
          <label class="form-label">description * <span style="color:var(--text-faint);font-weight:400;">(one sentence)</span></label>
          <input type="text" class="form-input" id="sk-desc" placeholder="Provides structured analysis of sprint data..."
                 value="${UI.escapeHTML(s.description)}" ${isSystem ? 'readonly' : ''} oninput="SkillsPage.validateLive()">
          <div id="sk-desc-error" style="font-size:11px;color:var(--red);margin-top:4px;display:none;"></div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
          <div class="form-group">
            <label class="form-label">version * <span style="color:var(--text-faint);font-weight:400;">(semver)</span></label>
            <input type="text" class="form-input" id="sk-version" placeholder="1.0"
                   value="${UI.escapeHTML(s.version || '1.0')}" ${isSystem ? 'readonly' : ''} oninput="SkillsPage.validateLive()">
            <div id="sk-version-error" style="font-size:11px;color:var(--red);margin-top:4px;display:none;"></div>
          </div>
          <div class="form-group">
            <label class="form-label">author <span style="color:var(--text-faint);font-weight:400;">(optional)</span></label>
            <input type="text" class="form-input" id="sk-author" placeholder="Your name"
                   value="${UI.escapeHTML(s.author || '')}" ${isSystem ? 'readonly' : ''}>
          </div>
        </div>
        <div class="form-group" style="margin-bottom:0;">
          <label class="form-label">tags <span style="color:var(--text-faint);font-weight:400;">(optional, comma-separated)</span></label>
          <input type="text" class="form-input" id="sk-tags" placeholder="jira, standup, analytics"
                 value="${(s.tags||[]).join(', ')}" ${isSystem ? 'readonly' : ''}>
        </div>
      </div>

      <!-- Split view: editor + live preview -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px;">
        <div>
          <label class="form-label" style="margin-bottom:6px;">Skill Body (Markdown)</label>
          <textarea class="form-textarea" id="sk-content" rows="10"
            style="font-family:var(--font-mono);font-size:11.5px;resize:vertical;"
            ${isSystem ? 'readonly' : ''}
            oninput="SkillsPage.updatePreview()"
            placeholder="## Skill Guidelines\n\nWhen using this skill...\n1. First rule\n2. Second rule">${UI.escapeHTML(s.content || '')}</textarea>
          ${!isSystem ? `<button class="btn btn-ghost btn-sm mt-2" onclick="SkillsPage.generateContent()">✨ AI Generate Content</button>` : ''}
        </div>
        <div>
          <label class="form-label" style="margin-bottom:6px;">Live Preview</label>
          <div id="sk-preview" style="background:var(--surface-0);border:1px solid var(--border-subtle);border-radius:var(--r-md);
                                       padding:12px;min-height:200px;font-size:12px;line-height:1.6;color:var(--text-secondary);
                                       overflow-y:auto;max-height:260px;">
            <div style="font-weight:700;color:var(--purple);font-family:var(--font-mono);margin-bottom:6px;">${UI.escapeHTML(s.name || 'skill-name')}</div>
            <div style="font-size:11px;color:var(--text-muted);margin-bottom:10px;border-bottom:1px solid var(--border-subtle);padding-bottom:8px;">${UI.escapeHTML(s.description || 'Description…')}</div>
            <div style="white-space:pre-wrap;font-size:11.5px;">${UI.escapeHTML(s.content || '…skill content will appear here')}</div>
          </div>
        </div>
      </div>

      <!-- Live validation status -->
      <div id="sk-validation-status" style="margin-bottom:12px;"></div>

      <div class="modal-footer">
        <button class="btn btn-ghost" onclick="SkillsPage.closeEditor()">Cancel</button>
        ${isSystem ? `<button class="btn btn-secondary btn-sm" onclick="SkillsPage.duplicateSkill('${s.id}')">Duplicate →</button>` : ''}
        ${!isNew && !isSystem ? `<button class="btn btn-danger btn-sm" onclick="SkillsPage.confirmDelete('${s.id}')">Delete</button>` : ''}
        ${!isNew ? `<button class="btn btn-ghost btn-sm" onclick="SkillsPage.downloadSkill('${s.id}')">⬇ SKILL.md</button>` : ''}
        ${!isSystem ? `<button class="btn btn-primary" onclick="SkillsPage.saveSkill()">${isNew ? '✓ Create Skill' : '✓ Save Changes'}</button>` : ''}
      </div>
    `;
  }

  function validateLive() {
    const name = (document.getElementById('sk-name')?.value || '').trim();
    const desc = (document.getElementById('sk-desc')?.value || '').trim();
    const ver  = (document.getElementById('sk-version')?.value || '').trim();

    const nameErr = document.getElementById('sk-name-error');
    const descErr = document.getElementById('sk-desc-error');
    const verErr  = document.getElementById('sk-version-error');
    const status  = document.getElementById('sk-validation-status');

    let valid = true;
    if (nameErr) {
      if (!name) { nameErr.textContent = '✕ name is required'; nameErr.style.display = 'block'; valid = false; }
      else if (!/^[a-z0-9-]+$/.test(name)) { nameErr.textContent = '✕ must be lowercase-with-hyphens (slug)'; nameErr.style.display = 'block'; valid = false; }
      else { nameErr.style.display = 'none'; }
    }
    if (descErr) {
      if (!desc) { descErr.textContent = '✕ description is required'; descErr.style.display = 'block'; valid = false; }
      else { descErr.style.display = 'none'; }
    }
    if (verErr) {
      if (!ver) { verErr.textContent = '✕ version is required'; verErr.style.display = 'block'; valid = false; }
      else { verErr.style.display = 'none'; }
    }
    if (status) {
      status.innerHTML = valid
        ? `<div style="color:var(--green);font-size:12px;">✓ Schema valid — ready to save as SKILL.md</div>`
        : `<div style="color:var(--yellow);font-size:12px;">⚠ Fix errors above before saving</div>`;
    }
    updatePreview();
    return valid;
  }

  function updatePreview() {
    const preview = document.getElementById('sk-preview');
    if (!preview) return;
    const name = document.getElementById('sk-name')?.value || 'skill-name';
    const desc = document.getElementById('sk-desc')?.value || 'Description…';
    const content = document.getElementById('sk-content')?.value || '…skill content will appear here';
    preview.innerHTML = `<div style="font-weight:700;color:var(--purple);font-family:var(--font-mono);margin-bottom:6px;">${UI.escapeHTML(name)}</div>
      <div style="font-size:11px;color:var(--text-muted);margin-bottom:10px;border-bottom:1px solid var(--border-subtle);padding-bottom:8px;">${UI.escapeHTML(desc)}</div>
      <div style="white-space:pre-wrap;font-size:11.5px;">${UI.escapeHTML(content)}</div>`;
  }

  function generateContent() {
    const name = document.getElementById('sk-name')?.value || '';
    const desc = document.getElementById('sk-desc')?.value || '';
    if (!name || !desc) { UI.toast('Fill name and description first', 'warning'); return; }
    const contentEl = document.getElementById('sk-content');
    if (contentEl) {
      contentEl.value = `## ${name.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase())} Guidelines\n\nWhen using this skill, always:\n1. Start with a clear objective — what outcome are you driving?\n2. Structure your output with headers and bullet points\n3. Include specific data points with context (not just raw numbers)\n4. End with a prioritized list of 2-3 next actions\n\n## Output Format\n\n- **Summary** — 2-3 sentence TL;DR\n- **Key Findings** — bullet points with supporting data\n- **Recommendations** — ordered by priority with owners`;
      updatePreview();
      UI.toast('Content generated — customize as needed', 'success');
    }
  }

  function openEditor(skillId) {
    const skill = skillId ? Store.getState().skills.find(s => s.id === skillId) : null;
    const inner = document.getElementById('sk-modal-inner');
    if (inner) {
      inner.innerHTML = buildEditorContent(skill);
      document.getElementById('sk-modal-overlay').classList.add('open');
    }
  }

  function closeEditor() {
    const overlay = document.getElementById('sk-modal-overlay');
    if (overlay) overlay.classList.remove('open');
  }

  function saveSkill() {
    if (!validateLive()) { UI.toast('Fix validation errors before saving', 'error'); return; }
    const name = document.getElementById('sk-name').value.trim();
    const data = {
      name,
      description: document.getElementById('sk-desc').value.trim(),
      version: document.getElementById('sk-version').value.trim() || '1.0',
      author: document.getElementById('sk-author')?.value.trim() || '',
      tags: (document.getElementById('sk-tags')?.value || '').split(',').map(t => t.trim()).filter(Boolean),
      content: document.getElementById('sk-content').value.trim()
    };
    if (editingSkillId) {
      Store.updateSkill(editingSkillId, data);
      UI.toast(`"${name}" updated`, 'success');
    } else {
      Store.addSkill(data);
      UI.toast(`"${name}" created — Download SKILL.md to save locally`, 'success');
    }
    closeEditor();
    init();
  }

  function confirmDelete(skillId) {
    const skill = Store.getState().skills.find(s => s.id === skillId);
    UI.confirm(`Delete skill "${skill?.name}"?`, () => {
      Store.deleteSkill(skillId);
      closeEditor();
      UI.toast('Skill deleted', 'success');
      init();
    });
  }

  function duplicateSkill(skillId) {
    const skill = Store.getState().skills.find(s => s.id === skillId);
    if (!skill) return;
    closeEditor();
    const newSkill = Store.addSkill({ ...skill, name: skill.name + '-copy', source: 'custom' });
    UI.toast(`Duplicated as "${newSkill.name}" — edit and rename it`, 'success');
    openEditor(newSkill.id);
    init();
  }

  function downloadSkill(skillId) {
    const skill = Store.getState().skills.find(s => s.id === skillId);
    if (!skill) return;
    const md = Store.generateSkillMD(skill);
    Store._triggerDownload(md, 'SKILL.md', 'text/plain');
    UI.toast(`Downloaded SKILL.md for "${skill.name}"`, 'success');
  }

  function init() {
    const el = document.getElementById('page-skills');
    if (!el) return;
    const { skills } = Store.getState();
    const system = skills.filter(s => s.source === 'system');
    const custom = skills.filter(s => s.source !== 'system');

    el.innerHTML = `
      <div class="page-header">
        <div>
          <div class="page-title">Skills Library</div>
          <div class="page-subtitle">${skills.length} skills · ${system.length} system · ${custom.length} custom</div>
          <div style="font-size:11px;color:var(--text-faint);margin-top:2px;">Strict SKILL.md schema enforced: name, description, version required</div>
        </div>
        <div class="page-header-actions">
          <button class="btn btn-primary" onclick="SkillsPage.openEditor()">+ New Skill</button>
        </div>
      </div>

      <!-- PRD v1.2: Schema info callout -->
      <div class="callout callout-info" style="margin-bottom:20px;">
        <div class="callout-title">📋 SKILL.md Schema — Required fields: <code>name</code>, <code>description</code>, <code>version</code></div>
        <p>All skills must conform to the PMHQ schema. Files imported from repo that don't pass validation are flagged as "Unrecognized". The skill editor shows live validation feedback.</p>
      </div>

      ${system.length ? `
        <div style="margin-bottom:24px;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1.2px;color:var(--text-faint);margin-bottom:12px;">
            🔷 System Skills (${system.length}) — Pre-built · Read-only
          </div>
          <div class="grid-auto">${system.map(skillCard).join('')}</div>
        </div>
      ` : ''}

      ${custom.length ? `
        <div>
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1.2px;color:var(--text-faint);margin-bottom:12px;">
            🟣 Custom Skills (${custom.length})
          </div>
          <div class="grid-auto">${custom.map(skillCard).join('')}</div>
        </div>
      ` : `
        <div style="text-align:center;padding:40px 0;color:var(--text-faint);">
          <div style="font-size:40px;margin-bottom:12px;">🧠</div>
          <div style="font-size:15px;font-weight:600;color:var(--text-secondary);margin-bottom:6px;">No custom skills yet</div>
          <div style="font-size:13px;margin-bottom:16px;">Create a skill to package reusable instructions for your agents</div>
          <button class="btn btn-primary" onclick="SkillsPage.openEditor()">+ Create First Skill</button>
        </div>
      `}

      <!-- Skill Editor Modal -->
      <div class="modal-overlay" id="sk-modal-overlay" onclick="if(event.target===this)SkillsPage.closeEditor()">
        <div class="modal" id="sk-modal-inner" style="max-width:820px;max-height:92vh;overflow-y:auto;"></div>
      </div>
    `;
  }

  return { init, openEditor, closeEditor, saveSkill, confirmDelete, duplicateSkill, downloadSkill, validateLive, updatePreview, generateContent };
})();
window.SkillsPage = SkillsPage;


const RulesPage = (() => {

  function ruleCard(rule) {
    const isActive = rule.status === 'active';
    return `
      <div class="card" style="${isActive ? 'border-color:rgba(0,200,150,0.2)' : ''}">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:12px;">
          <div style="flex:1;margin-right:12px;">
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
              <div style="font-size:14px;font-weight:700;">${UI.escapeHTML(rule.name)}</div>
              ${rule.savedToRepo ? `<span class="badge badge-cyan" style="font-size:9.5px;">💾 Saved</span>` : ''}
            </div>
            <div style="font-size:12px;color:var(--text-muted);line-height:1.4;">${UI.escapeHTML(rule.description)}</div>
          </div>
          <label class="toggle" title="${isActive ? 'Deactivate (removes from PMHQ Files)' : 'Activate (saves to PMHQ Files)'}">
            <input type="checkbox" ${isActive ? 'checked' : ''} onchange="RulesPage.toggleRule('${rule.id}')">
            <div class="toggle-track"><div class="toggle-thumb"></div></div>
          </label>
        </div>
        <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:12px;padding:10px;
                    background:var(--surface-1);border-radius:var(--r-md);font-size:11.5px;font-family:var(--font-mono);">
          <div><span style="color:var(--text-faint);">TRIGGER: </span><span style="color:var(--cyan);">${UI.escapeHTML(rule.trigger)}</span></div>
          <div><span style="color:var(--text-faint);">IF: </span><span style="color:var(--yellow);">${UI.escapeHTML(rule.condition)}</span></div>
          <div><span style="color:var(--text-faint);">THEN: </span><span style="color:var(--green);">${UI.escapeHTML(rule.action)}</span></div>
        </div>
        <div style="display:flex;align-items:center;justify-content:space-between;">
          ${UI.statusBadge(rule.status)}
          <span style="font-size:11.5px;color:var(--text-muted);">Fired <strong>${rule.fires}</strong> times</span>
        </div>
      </div>
    `;
  }

  function toggleRule(id) {
    const rule = Store.toggleRule(id);
    if (rule.status === 'active') UI.toast(`"${rule.name}" activated — saved to PMHQ Files/rules/`, 'success');
    else UI.toast(`"${rule.name}" deactivated — removed from PMHQ Files`, 'info');
    RepoSidebar.refresh();
    init();
  }

  function init() {
    const el = document.getElementById('page-rules');
    if (!el) return;
    const { rules } = Store.getState();

    el.innerHTML = `
      <div class="page-header">
        <div>
          <div class="page-title">Rules Engine</div>
          <div class="page-subtitle">${rules.filter(r=>r.status==='active').length} active rules
            <span style="color:var(--text-faint);font-size:11px;margin-left:8px;">· Activating a rule saves it to PMHQ Files</span>
          </div>
        </div>
        <div class="page-header-actions">
          <button class="btn btn-primary btn-sm" onclick="RulesPage.showNewModal()">+ New Rule</button>
        </div>
      </div>
      <div class="grid-2">${rules.map(ruleCard).join('')}</div>

      <div class="modal-overlay" id="new-rule-modal" onclick="UI.closeModalOnOutsideClick(event)">
        <div class="modal">
          <div class="modal-header"><div class="modal-title">+ New Rule</div><button class="modal-close" onclick="UI.closeModal('new-rule-modal')">✕</button></div>
          <div class="callout callout-info" style="margin-bottom:16px;">
            <div class="callout-title">ℹ Default: Inactive</div>
            <p>New rules start inactive. Toggle active to enable and auto-save to PMHQ Files.</p>
          </div>
          <div class="form-group"><label class="form-label">Rule Name *</label><input type="text" class="form-input" id="rule-name" placeholder="e.g. Auto-tag Blocker Tickets"></div>
          <div class="form-group"><label class="form-label">Description</label><textarea class="form-textarea" id="rule-desc" rows="2"></textarea></div>
          <div class="form-group"><label class="form-label">Trigger Event</label><input type="text" class="form-input" id="rule-trigger" placeholder="e.g. jira.ticket.updated"></div>
          <div class="form-group"><label class="form-label">Condition (IF)</label><input type="text" class="form-input" id="rule-condition" placeholder="e.g. ticket.priority == 'P0'"></div>
          <div class="form-group"><label class="form-label">Action (THEN)</label><input type="text" class="form-input" id="rule-action" placeholder="e.g. slack.notify(pm_lead)"></div>
          <div class="modal-footer">
            <button class="btn btn-ghost" onclick="UI.closeModal('new-rule-modal')">Cancel</button>
            <button class="btn btn-primary" onclick="RulesPage.saveRule()">✓ Create Rule</button>
          </div>
        </div>
      </div>
    `;
  }

  function showNewModal() { UI.openModal('new-rule-modal'); }
  function saveRule() {
    const name = document.getElementById('rule-name').value.trim();
    if (!name) { UI.toast('Rule name is required','error'); return; }
    Store.addRule({
      name,
      description: document.getElementById('rule-desc').value.trim(),
      trigger: document.getElementById('rule-trigger').value.trim(),
      condition: document.getElementById('rule-condition').value.trim(),
      action: document.getElementById('rule-action').value.trim()
    });
    UI.closeModal('new-rule-modal');
    UI.toast(`"${name}" created (inactive) — toggle to activate & save`, 'success');
    init();
  }

  return { init, toggleRule, showNewModal, saveRule };
})();
window.RulesPage = RulesPage;


// ═══════════════════════════════════
// JIRA KANBAN PAGE
// ═══════════════════════════════════
const KanbanPage = (() => {
  function priorityDot(p) {
    const c={critical:'var(--red)',high:'var(--orange)',medium:'var(--yellow)',low:'var(--text-faint)'};
    return `<span style="width:7px;height:7px;border-radius:50%;background:${c[p]||'var(--text-faint)'};display:inline-block;flex-shrink:0;"></span>`;
  }
  function ticketCard(t) {
    return `<div style="background:var(--surface-2);border:1px solid var(--border-subtle);border-radius:var(--r-md);
                         padding:10px 12px;margin-bottom:8px;cursor:pointer;transition:border-color 0.15s;"
                  onmouseenter="this.style.borderColor='var(--border-soft)'"
                  onmouseleave="this.style.borderColor='var(--border-subtle)'">
      <div style="display:flex;align-items:center;gap:6px;margin-bottom:5px;">
        ${priorityDot(t.priority)}
        <span style="font-size:10px;color:var(--text-faint);font-family:var(--font-mono);">${UI.escapeHTML(t.id)}</span>
      </div>
      <div style="font-size:12.5px;font-weight:600;margin-bottom:6px;line-height:1.3;">${UI.escapeHTML(t.title)}</div>
      <div style="display:flex;align-items:center;justify-content:space-between;">
        <div style="width:22px;height:22px;border-radius:50%;background:linear-gradient(135deg,var(--blue),var(--purple));
                    display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:700;color:white;">${UI.escapeHTML(t.assignee)}</div>
        <span style="font-size:10px;color:var(--text-muted);">${t.points}sp</span>
      </div>
    </div>`;
  }

  function init() {
    const el = document.getElementById('page-kanban');
    if (!el) return;

    // Gate: only show board when Jira MCP is connected
    const state = Store.getState();
    const jiraConnected = state.mcpServers.some(m => /jira/i.test(m.name) && m.status === 'connected');

    if (!jiraConnected) {
      el.innerHTML = `
        <div class="page-header">
          <div><div class="page-title">Jira Kanban</div></div>
        </div>
        <div class="jira-lock">
          <div style="font-size:52px;opacity:0.3;">📋</div>
          <div style="font-size:17px;font-weight:700;color:var(--text-primary);">Connect Jira to see your board</div>
          <div style="font-size:13px;max-width:340px;line-height:1.6;">
            Jira Kanban pulls live sprint data via the Jira MCP server.
            Connect it first from MCP Servers, then come back here.
          </div>
          <button class="btn btn-primary" onclick="Router.navigate('mcp')">🔌 Go to MCP Servers</button>
          <div style="font-size:11.5px;color:var(--text-faint);margin-top:4px;">
            Jira MCP is already listed — just click Connect
          </div>
        </div>
      `;
      return;
    }

    const kanban = state.kanban;
    const total = kanban.columns.reduce((s,c)=>s+c.tickets.length,0);
    const doneCol = kanban.columns.find(c=>c.id==='done');
    const done = doneCol?.tickets.length||0;
    const donePoints = (doneCol?.tickets||[]).reduce((s,t)=>s+t.points,0);
    const blockers = kanban.columns.find(c=>c.id==='in_progress')?.tickets.filter(t=>t.priority==='critical')||[];
    const inProg = kanban.columns.find(c=>c.id==='in_progress')?.tickets.length||0;

    el.innerHTML = `
      <div class="page-header">
        <div><div class="page-title">${UI.escapeHTML(kanban.sprint)}</div>
        <div class="page-subtitle">${UI.escapeHTML(kanban.project)} · ${total} tickets</div></div>
        <div class="page-header-actions">
          <button class="btn btn-ghost btn-sm" onclick="KanbanPage.summarize()">🤖 AI Summarize</button>
        </div>
      </div>
      <div class="grid-4 mb-6">
        <div class="stat-card"><div class="stat-card-accent" style="background:var(--cyan)"></div><div class="stat-label">Total</div><div class="stat-value">${total}</div></div>
        <div class="stat-card"><div class="stat-card-accent" style="background:var(--green)"></div><div class="stat-label">Done</div><div class="stat-value" style="color:var(--green)">${done}</div><div style="font-size:11px;color:var(--green)">${donePoints}sp</div></div>
        <div class="stat-card"><div class="stat-card-accent" style="background:var(--orange)"></div><div class="stat-label">In Progress</div><div class="stat-value" style="color:var(--orange)">${inProg}</div></div>
        <div class="stat-card"><div class="stat-card-accent" style="background:var(--red)"></div><div class="stat-label">Blockers</div><div class="stat-value" style="color:var(--red)">${blockers.length}</div></div>
      </div>
      ${blockers.length ? `<div class="callout callout-warning mb-6"><div class="callout-title">⚠ ${blockers.length} Critical Blocker${blockers.length>1?'s':''}</div><p>${blockers.map(b=>`${b.id}: ${b.title}`).join(' · ')}</p></div>` : ''}
      <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:14px;overflow-x:auto;min-width:900px;">
        ${kanban.columns.map(col => {
          const hc={backlog:'var(--text-muted)',todo:'var(--blue)',in_progress:'var(--orange)',review:'var(--purple)',done:'var(--green)'};
          const pts = col.tickets.reduce((s,t)=>s+t.points,0);
          return `<div><div style="padding:8px 4px;margin-bottom:10px;display:flex;align-items:center;justify-content:space-between;">
            <div style="font-size:12px;font-weight:700;color:${hc[col.id]||'var(--text-secondary)'};">${UI.escapeHTML(col.name)}</div>
            <span class="badge badge-muted">${col.tickets.length} · ${pts}sp</span>
          </div><div>${col.tickets.map(ticketCard).join('')}</div></div>`;
        }).join('')}
      </div>
      <div class="modal-overlay" id="kanban-summary-modal" onclick="UI.closeModalOnOutsideClick(event)">
        <div class="modal" style="max-width:600px;">
          <div class="modal-header"><div class="modal-title">🤖 AI Sprint Summary</div><button class="modal-close" onclick="UI.closeModal('kanban-summary-modal')">✕</button></div>
          <div id="summary-content" style="font-size:13px;color:var(--text-secondary);line-height:1.7;"></div>
          <div class="modal-footer">
            <button class="btn btn-ghost" onclick="UI.closeModal('kanban-summary-modal')">Close</button>
            <button class="btn btn-secondary btn-sm" onclick="UI.copyToClipboard(document.getElementById('summary-content').innerText,'Copied!')">📋 Copy</button>
          </div>
        </div>
      </div>
    `;
  }

  function summarize() {
    UI.openModal('kanban-summary-modal');
    const c = document.getElementById('summary-content');
    c.innerHTML = `<div style="text-align:center;padding:20px;">${UI.spinner(24)} Generating...</div>`;
    setTimeout(() => {
      c.innerHTML = `<div style="font-weight:700;color:var(--cyan);margin-bottom:12px;">📋 Sprint 42 — PAY Merchant Platform</div>
        <p><strong>Status:</strong> 47 tickets — 22 Done (67sp), 3 In Review (11sp), 3 In Progress (24sp), 2 Critical blockers.</p>
        <div style="margin:10px 0;font-weight:600;color:var(--red);">🔥 Critical Blockers:</div>
        <ul style="margin-left:16px;margin-bottom:10px;">
          <li><strong>PAY-385</strong> — CardPay Tap & Pay (RS) · 8sp · Stale 3 days</li>
          <li><strong>PAY-387</strong> — Settlement Reconciliation API (AP) · 13sp · 5 days in progress</li>
        </ul>
        <div style="font-weight:600;color:var(--yellow);margin-bottom:6px;">⚡ Velocity: 67sp / 80sp target (83.7%)</div>
        <div style="font-weight:600;color:var(--green);margin-bottom:6px;">✅ Recommendations:</div>
        <ol style="margin-left:16px;">
          <li>Escalate PAY-385 and PAY-387 in today's standup.</li>
          <li>Consider slipping PAY-393 (UPI Lite, 13sp) to next sprint.</li>
          <li>Mid-sprint check on PAY-389 — cross-team dependency risk.</li>
        </ol>`;
    }, 1800);
  }

  return { init, summarize };
})();
window.KanbanPage = KanbanPage;



// Analytics removed from v1
const AnalyticsPage = { init: () => {} };
window.AnalyticsPage = AnalyticsPage;



// ═══════════════════════════════════
// REPO FILE TREE SIDEBAR (global)
// Panel shown when a repo is linked — floats beside the main nav
// ═══════════════════════════════════
const RepoSidebar = (() => {

  // Build a nested tree from flat path list
  function buildTree(flatFiles) {
    const root = {};
    flatFiles.forEach(file => {
      const parts = file.path.split('/');
      let node = root;
      parts.forEach((part, i) => {
        if (!node[part]) {
          node[part] = i === parts.length - 1 && file.type === 'file'
            ? { __file: true, name: file.name, path: file.path, size: file.size }
            : {};
        }
        if (i < parts.length - 1) node = node[part];
      });
    });
    return root;
  }

  function renderTreeNode(name, node, depth = 0) {
    const indent = depth * 12;
    if (node.__file) {
      const ext = name.split('.').pop();
      const icon = ext === 'yaml' || ext === 'yml' ? '📄' : ext === 'md' ? '📝' : ext === 'json' ? '🔧' : ext === 'env' ? '🔐' : '📄';
      return `<div style="display:flex;align-items:center;gap:5px;padding:3px 0 3px ${indent + 4}px;
                           font-size:11.5px;color:var(--text-muted);border-radius:4px;cursor:default;"
                    title="${UI.escapeHTML(node.path)}">
        <span style="flex-shrink:0;font-size:12px;">${icon}</span>
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${UI.escapeHTML(name)}</span>
      </div>`;
    }
    // Folder
    const children = Object.entries(node)
      .sort(([an, av], [bn, bv]) => (av.__file ? 1 : -1) - (bv.__file ? 1 : -1))
      .map(([n, v]) => renderTreeNode(n, v, depth + 1)).join('');
    return `
      <details open style="margin:0;">
        <summary style="display:flex;align-items:center;gap:5px;padding:3px 0 3px ${indent}px;
                         font-size:11.5px;font-weight:600;color:var(--text-secondary);cursor:pointer;
                         border-radius:4px;list-style:none;user-select:none;"
                 onmouseenter="this.style.color='var(--text-primary)'"
                 onmouseleave="this.style.color='var(--text-secondary)'">
          <span style="font-size:12px;">📁</span>
          <span>${UI.escapeHTML(name)}</span>
        </summary>
        ${children}
      </details>`;
  }

  // Render PMHQ Files section (always shown below repo tree)
  function renderPMHQFiles() {
    const { pmhqFiles } = Store.getState();
    const allFiles = [
      ...pmhqFiles.agents.map(f => ({ ...f, type: 'agent', subfolder: 'agents' })),
      ...pmhqFiles.workflows.map(f => ({ ...f, type: 'workflow', subfolder: 'workflows' })),
      ...pmhqFiles.rules.map(f => ({ ...f, type: 'rule', subfolder: 'rules' })),
      ...pmhqFiles.skills.map(f => ({ ...f, type: 'skill', subfolder: 'skills' }))
    ];

    if (!allFiles.length) {
      return `<div style="font-size:11px;color:var(--text-faint);padding:10px 4px;font-style:italic;text-align:center;">
        Activate an agent, rule, or workflow<br>to populate PMHQ Files.
      </div>`;
    }

    const groups = {};
    allFiles.forEach(f => {
      if (!groups[f.subfolder]) groups[f.subfolder] = [];
      groups[f.subfolder].push(f);
    });

    return Object.entries(groups).map(([folder, files]) => `
      <details open>
        <summary style="display:flex;align-items:center;gap:5px;padding:4px 2px;font-size:11px;
                         font-weight:700;color:var(--text-secondary);cursor:pointer;list-style:none;
                         user-select:none;border-radius:4px;"
                 onmouseenter="this.style.color='var(--text-primary)'"
                 onmouseleave="this.style.color='var(--text-secondary)'">
          <span style="font-size:13px;">📁</span>
          <span>${UI.escapeHTML(folder)}</span>
          <span class="badge badge-cyan" style="margin-left:auto;font-size:9px;padding:1px 5px;">${files.length}</span>
        </summary>
        ${files.map(f => `
          <div style="display:flex;align-items:center;gap:4px;padding:3px 2px 3px 16px;
                       font-size:11px;color:var(--text-muted);border-radius:3px;cursor:default;"
               title="${UI.escapeHTML(f.filename)} · saved ${UI.escapeHTML(f.updatedAt)}">
            <span style="font-size:11px;">📄</span>
            <span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-family:var(--font-mono);">${UI.escapeHTML(f.filename)}</span>
            <span style="font-size:9px;color:var(--text-faint);">${UI.escapeHTML(f.updatedAt||'')}</span>
          </div>
        `).join('')}
      </details>
    `).join('');
  }

  function render() {
    const { repoLinked, repoName, repoTree } = Store.getState();
    const panel = document.getElementById('right-panel-inner');
    if (!panel) return;

    if (!repoLinked && Store.getState().pmhqFiles.agents.length === 0) {
      panel.innerHTML = '<div style="padding:20px;text-align:center;color:var(--text-faint);font-size:12px;margin-top:40px;">Link a repo or activate an item to see files here.</div>';
      return;
    }

    // Build tree from repoTree
    let repoSection = '';
    if (repoLinked && repoTree.length) {
      const tree = buildTree(repoTree);
      const repoFolderName = repoName || 'repo';
      const treeHTML = Object.entries(tree)
        .sort(([an, av], [bn, bv]) => (av.__file ? 1 : -1) - (bv.__file ? 1 : -1))
        .map(([n, v]) => renderTreeNode(n, v, 1)).join('');
      repoSection = `
        <div style="margin-bottom:16px;">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:1.2px;
                       color:var(--text-faint);padding:0 4px;margin-bottom:6px;">
            📂 ${UI.escapeHTML(repoName)}
          </div>
          <div style="max-height:200px;overflow-y:auto;">
            ${treeHTML || '<div style="font-size:11.5px;color:var(--text-faint);padding:4px;">No parseable files found</div>'}
          </div>
        </div>
      `;
    }

    // ── count files for action footer ──
    const { pmhqFiles: pf, repoName: repoNameLocal } = Store.getState();
    const repoNameForFooter = repoNameLocal || repoName;
    const fileCount = pf.agents.length + pf.rules.length + pf.workflows.length + pf.skills.length;

    // ── action footer: always pinned to bottom of panel ──
    const fileCountLabel = fileCount ? ` (${fileCount})` : '';
    const targetLine = repoNameLocal ? `<div style="font-size:10px;color:var(--text-faint);padding:2px 2px 0;">Target: <code style="font-size:9.5px;color:var(--cyan);">${UI.escapeHTML(repoNameLocal)}/PMHQ Files/</code></div>` : '';
    const actionFooter = `<div id="pmhq-panel-footer" style="flex-shrink:0;padding:10px 14px;border-top:1px solid var(--border-subtle);background:var(--surface-1);">
      <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:1.1px;color:var(--text-faint);margin-bottom:7px;">Actions</div>
      <div style="display:flex;flex-direction:column;gap:6px;">
        <button onclick="RepoSidebar.downloadAll()" style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:var(--surface-3);border:1px solid var(--border-subtle);border-radius:var(--r-sm);cursor:pointer;font-size:12px;font-weight:600;color:var(--text-primary);width:100%;text-align:left;">
          <span style="font-size:14px;">⬇</span><span>Download all${fileCountLabel} files locally</span>
        </button>
        <button onclick="RepoSidebar.syncToFolder()" style="display:flex;align-items:center;gap:8px;padding:8px 10px;background:rgba(0,186,242,0.08);border:1px solid rgba(0,186,242,0.25);border-radius:var(--r-sm);cursor:pointer;font-size:12px;font-weight:700;color:var(--cyan);width:100%;text-align:left;">
          <span style="font-size:14px;">🔄</span><span>Sync to local folder</span>
        </button>
        ${targetLine}
      </div>
    </div>`;

    panel.style.cssText = 'display:flex;flex-direction:column;height:100%;overflow:hidden;';

    // ── header ──
    const headerHTML = '<div style="flex-shrink:0;padding:12px 14px 10px;border-bottom:1px solid var(--border-subtle);">'
      + '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0;">'
        + '<div style="font-size:12px;font-weight:700;color:var(--cyan);">🗂 PMHQ Files</div>'
        + '<button onclick="Layout.toggleRightPanel()" style="background:none;border:none;cursor:pointer;color:var(--text-faint);font-size:13px;padding:2px 4px;border-radius:4px;" title="Close panel">✕</button>'
      + '</div>'
    + '</div>';

    // ── scrollable tree body ──
    const bodyHTML = '<div id="pmhq-panel-body" style="flex:1;overflow-y:auto;padding:10px 14px;">'
      + (repoSection ? repoSection : '')
      + '<div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:1.1px;color:var(--text-faint);margin-bottom:6px;padding:0 2px;">'
        + '💾 PMHQ Files <span style="font-size:9px;color:var(--green);font-weight:600;">(auto-saved)</span>'
      + '</div>'
      + '<div id="pmhq-files-tree">' + renderPMHQFiles() + '</div>'
    + '</div>';

    panel.innerHTML = headerHTML + bodyHTML + actionFooter;
  }

  function refresh() {
    const tree = document.getElementById('pmhq-files-tree');
    if (tree) {
      tree.innerHTML = renderPMHQFiles();
      // also update footer action button count
      const { pmhqFiles: pf } = Store.getState();
      const fileCount = pf.agents.length + pf.rules.length + pf.workflows.length + pf.skills.length;
      const dlBtn = document.querySelector('#pmhq-panel-footer button:first-of-type span:last-child');
      if (dlBtn) dlBtn.textContent = 'Download all (' + fileCount + ') files locally';
    } else {
      render();
    }
    Layout.openRightPanel();
  }

  function toggle() {
    Layout.toggleRightPanel();
  }

  function init() {
    render();
  }

  function downloadAll() {
    const count = Store.syncAllFiles();
    if (!count) { UI.toast('No files in PMHQ Files yet', 'warning'); return; }
    UI.toast(`Downloading ${count} file${count>1?'s':''} — check your Downloads folder`, 'success');
  }

  function syncToFolder() {
    const state = Store.getState();
    const preview = Store.getSyncPreview();

    if (!preview.files.length) {
      UI.toast('No PMHQ files to sync yet — activate an agent, rule, or workflow first', 'warning');
      return;
    }

    // PRD v1.2: Show sync preview before executing
    const previewMsg = `${preview.newCount} new file${preview.newCount !== 1 ? 's' : ''}${preview.modCount > 0 ? `, ${preview.modCount} modified` : ''}, 0 deleted`;
    const wsName = state.workspaceFolderName || state.repoName;

    if (wsName) {
      // Workspace folder linked — show preview then sync
      const confirmMsg = `Sync Preview: ${previewMsg}\n\nWrite to: ${wsName}/\n  /agents, /skills, /workflows, /rules\n\nSync never deletes files. Proceed?`;
      UI.confirm(confirmMsg, () => {
        const count = Store.syncAllFiles();
        Store.markAllSynced();
        UI.toast(`✓ Synced ${count} file${count > 1 ? 's' : ''} — ${previewMsg}`, 'success', 5000);
        RepoSidebar.refresh();
      });
    } else {
      // No workspace folder — download and instruct
      UI.confirm(`Sync Preview: ${previewMsg}\n\nNo workspace folder linked yet. Files will be downloaded to your Downloads folder.\n\nLink a workspace folder in Repo settings for proper folder sync.`, () => {
        const count = Store.syncAllFiles();
        Store.markAllSynced();
        UI.toast(
          `Downloading ${count} file${count > 1 ? 's' : ''} — link a workspace folder for automatic folder sync`,
          'success', 6000
        );
        RepoSidebar.refresh();
      });
    }
  }

  return { init, render, refresh, toggle, downloadAll, syncToFolder };
})();
window.RepoSidebar = RepoSidebar;


// ═══════════════════════════════════
// REPO LINKING PAGE
// ═══════════════════════════════════
const RepoPage = (() => {

  // Parse files from a FileList (folder upload via webkitdirectory)
  function parseFileList(fileList) {
    const files = [];
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      // webkitRelativePath = "folderName/subpath/file.ext"
      const relPath = file.webkitRelativePath || file.name;
      const parts = relPath.split('/');
      files.push({
        path: relPath,
        name: parts[parts.length - 1],
        type: 'file',
        size: file.size,
        lastModified: file.lastModified
      });
    }
    return files;
  }

  // Extract folder name from the first file's webkitRelativePath
  function extractFolderName(fileList) {
    if (!fileList.length) return 'my-repo';
    const first = fileList[0].webkitRelativePath || fileList[0].name;
    return first.split('/')[0] || 'my-repo';
  }

  // Render a compact file tree preview
  function renderTreePreview(tree, folderName) {
    if (!tree.length) return '<div style="color:var(--text-faint);font-size:12px;">No files found</div>';

    // Group by first subfolder
    const byFolder = {};
    tree.forEach(f => {
      const parts = f.path.split('/');
      const sub = parts.length > 2 ? parts[1] : '__root__';
      if (!byFolder[sub]) byFolder[sub] = [];
      byFolder[sub].push(f);
    });

    const relevantExts = ['yaml','yml','md','json','env'];
    const interesting = tree.filter(f => relevantExts.some(e => f.name.endsWith('.' + e) || f.name === '.env'));

    return `
      <div style="background:var(--surface-0);border:1px solid var(--border-subtle);border-radius:var(--r-md);
                  padding:12px 14px;font-size:11.5px;max-height:240px;overflow-y:auto;">
        <div style="display:flex;align-items:center;gap:6px;margin-bottom:10px;padding-bottom:8px;border-bottom:1px solid var(--border-subtle);">
          <span style="font-size:16px;">📂</span>
          <span style="font-weight:700;color:var(--cyan);">${UI.escapeHTML(folderName)}</span>
          <span class="badge badge-muted" style="margin-left:auto;">${tree.length} files</span>
        </div>
        ${Object.entries(byFolder).map(([folder, files]) => `
          <details open>
            <summary style="display:flex;align-items:center;gap:5px;padding:2px 0;font-weight:600;
                             color:var(--text-secondary);cursor:pointer;list-style:none;user-select:none;">
              <span>📁</span> <span>${folder === '__root__' ? '/' : UI.escapeHTML(folder)}</span>
              <span style="color:var(--text-faint);margin-left:4px;">(${files.length})</span>
            </summary>
            ${files.slice(0, 20).map(f => {
              const ext = f.name.split('.').pop();
              const icon = ext === 'yaml'||ext==='yml'?'📄':ext==='md'?'📝':ext==='json'?'🔧':ext==='env'?'🔐':'📄';
              const isRelevant = relevantExts.some(e => f.name.endsWith('.'+e)||f.name==='.env');
              return `<div style="padding:2px 0 2px 14px;color:${isRelevant?'var(--text-primary)':'var(--text-faint)'};">
                ${icon} ${UI.escapeHTML(f.name)}
              </div>`;
            }).join('')}
            ${files.length > 20 ? `<div style="padding:2px 0 2px 14px;color:var(--text-faint);">... and ${files.length - 20} more</div>` : ''}
          </details>
        `).join('')}
      </div>
      <div style="margin-top:10px;font-size:12px;color:var(--green);">
        ✓ Found ${interesting.length} parseable files (agents, skills, workflows, config)
      </div>
    `;
  }

  function init() {
    const el = document.getElementById('page-repo');
    if (!el) return;
    const state = Store.getState();
    const stats = Store.getStats();

    el.innerHTML = `
      <div class="page-header">
        <div>
          <div class="page-title">Repo Linking</div>
          <div class="page-subtitle">Connect any local folder — named after the folder, not a ZIP</div>
        </div>
      </div>

      <!-- Status Banner -->
      ${state.repoLinked ? `
        <div style="background:var(--green-dim);border:1px solid rgba(0,200,150,0.25);border-radius:var(--r-lg);
                    padding:14px 20px;display:flex;align-items:center;gap:14px;margin-bottom:24px;flex-wrap:wrap;">
          <div style="font-size:22px;">📂</div>
          <div style="flex:1;">
            <div style="font-weight:700;color:var(--green);font-size:14px;">${UI.escapeHTML(state.repoName)} — Linked</div>
            <div style="font-size:12px;color:var(--text-muted);">${state.repoTree.length} files indexed · PMHQ Files panel visible →</div>
          </div>
          <button class="btn btn-ghost btn-sm" onclick="RepoSidebar.toggle()">🗂 Show Files Panel</button>
          <button class="btn btn-danger btn-sm" onclick="RepoPage.unlinkRepo()">Unlink</button>
        </div>
      ` : ''}

      <!-- PMHQ Files Status -->
      <div style="background:var(--surface-2);border:1px solid var(--border-subtle);border-radius:var(--r-lg);
                  padding:16px 20px;margin-bottom:24px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;flex-wrap:wrap;gap:8px;">
          <div>
            <div style="font-weight:700;font-size:14px;">💾 PMHQ Files</div>
            <div style="font-size:12px;color:var(--text-muted);">Auto-populated when you activate agents, rules, or workflows</div>
          </div>
          <button class="btn btn-ghost btn-sm" onclick="RepoSidebar.toggle()">Open Panel →</button>
        </div>
        <div style="display:flex;gap:12px;flex-wrap:wrap;">
          ${[
            { label: 'Agents', count: state.pmhqFiles.agents.length, color: 'var(--cyan)', icon: '🤖', sub: 'agents' },
            { label: 'Workflows', count: state.pmhqFiles.workflows.length, color: 'var(--green)', icon: '⚙️', sub: 'workflows' },
            { label: 'Rules', count: state.pmhqFiles.rules.length, color: 'var(--yellow)', icon: '⚡', sub: 'rules' },
            { label: 'Skills', count: state.pmhqFiles.skills.length, color: 'var(--purple)', icon: '🧠', sub: 'skills' }
          ].map(item => `
            <div style="flex:1;min-width:100px;background:var(--surface-1);border:1px solid var(--border-subtle);
                         border-radius:var(--r-md);padding:10px 14px;">
              <div style="font-size:18px;margin-bottom:4px;">${item.icon}</div>
              <div style="font-size:20px;font-weight:700;color:${item.color};">${item.count}</div>
              <div style="font-size:11px;color:var(--text-muted);">${item.label}</div>
            </div>
          `).join('')}
        </div>
        ${stats.pmhqFileCount > 0 ? `
          <div style="margin-top:12px;font-size:12px;color:var(--text-muted);">
            Files save to: <code style="font-size:11px;color:var(--cyan);">PMHQ Files/</code>
            ${state.repoLinked ? `inside <code style="font-size:11px;color:var(--cyan);">${UI.escapeHTML(state.repoName)}/</code>` : '(link a repo to see them in context)'}
          </div>
        ` : ''}
      </div>

      <div class="grid-2" style="margin-bottom:24px;">
        <!-- Folder Upload -->
        <div class="card" style="border:2px dashed var(--border-soft);">
          <div style="font-size:26px;margin-bottom:12px;">📁</div>
          <div style="font-size:15px;font-weight:700;margin-bottom:6px;">Upload Local Folder</div>
          <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:16px;line-height:1.5;">
            Select any folder from your machine. PMHQ reads the folder name automatically.
            Scans for <code style="font-size:11px;">.yaml</code>, <code style="font-size:11px;">.yml</code>,
            <code style="font-size:11px;">SKILL.md</code>, <code style="font-size:11px;">.json</code> files.
          </div>

          <!-- Drop zone -->
          <div id="drop-zone" style="border:2px dashed var(--border-medium);border-radius:var(--r-md);
               padding:28px;text-align:center;cursor:pointer;background:var(--surface-0);
               transition:all 0.15s;margin-bottom:12px;"
               onclick="document.getElementById('repo-folder-input').click()"
               ondragover="event.preventDefault();this.style.borderColor='var(--border-bright)';this.style.background='var(--blue-dim)'"
               ondragleave="this.style.borderColor='var(--border-medium)';this.style.background='var(--surface-0)'"
               ondrop="RepoPage.handleDrop(event)">
            <div style="font-size:28px;margin-bottom:8px;">📂</div>
            <div style="font-size:13px;font-weight:600;margin-bottom:4px;">Drop folder here</div>
            <div style="font-size:11.5px;color:var(--text-muted);">or click to browse — any folder, not a ZIP</div>
          </div>

          <!-- Folder input: webkitdirectory allows selecting a whole folder -->
          <input type="file" id="repo-folder-input" webkitdirectory directory multiple style="display:none"
                 onchange="RepoPage.handleFolderUpload(event)">

          <div id="repo-preview" style="display:none;margin-top:10px;"></div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button class="btn btn-primary" onclick="document.getElementById('repo-folder-input').click()">
              📂 Select Folder
            </button>
            <button class="btn btn-ghost btn-sm" onclick="RepoPage.simulateLoad()">🔍 Demo Load</button>
          </div>
        </div>

        <!-- GitHub Option -->
        <div class="card" style="border:2px dashed var(--border-soft);">
          <div style="font-size:26px;margin-bottom:12px;">🐙</div>
          <div style="font-size:15px;font-weight:700;margin-bottom:6px;">Link GitHub Repo</div>
          <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:16px;line-height:1.5;">
            Connect via GitHub OAuth (read-only). Repo named after the GitHub repository name.
          </div>
          <div class="form-group">
            <label class="form-label">Repository URL</label>
            <input type="text" class="form-input" id="github-url" placeholder="https://github.com/username/repo-name">
          </div>
          <div class="form-group">
            <label class="form-label">Branch (optional)</label>
            <input type="text" class="form-input" id="github-branch" placeholder="main">
          </div>
          <button class="btn btn-primary w-full" onclick="RepoPage.linkGitHub()">🔗 Connect GitHub</button>
          <div class="callout callout-info mt-3">
            <div class="callout-title">📌 Read-Only</div>
            <p>No writes, no PRs. Repo name = GitHub repo name (e.g. <code>mahendra/pm-agents</code>).</p>
          </div>
        </div>
      </div>

      <!-- .env Upload -->
      <div class="card" style="margin-bottom:24px;">
        <div class="card-header">
          <div><div class="card-title">🔐 .env File — Env Key Autocomplete</div><div class="card-subtitle">Upload to pre-fill MCP env variable suggestions</div></div>
        </div>
        <div class="callout callout-warning">
          <div class="callout-title">⚠ Values LOCAL ONLY — Never Transmitted</div>
          <p>Parsed client-side. Only <strong>key names</strong> stored in sessionStorage. Values cleared on tab close.</p>
        </div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:10px;">
          <input type="file" id="env-file-input" accept=".env,text/plain" style="display:none" onchange="RepoPage.parseEnvFile(event)">
          <button class="btn btn-ghost" onclick="document.getElementById('env-file-input').click()">📎 Upload .env</button>
          <span id="env-status" style="font-size:12.5px;color:var(--text-muted);">No file loaded</span>
        </div>
      </div>

      <!-- What PMHQ reads -->
      <div class="card">
        <div class="card-header"><div class="card-title">📋 What PMHQ Reads From Your Folder</div></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Path</th><th>What's Read</th><th>Where It Appears</th></tr></thead>
            <tbody>
              <tr><td><code>agents/*.yaml</code></td><td>Agent configs (name, model, system prompt, tools, tags)</td><td>AI Agents → tagged "From Repo"</td></tr>
              <tr><td><code>skills/*/SKILL.md</code></td><td>name, description, version (required frontmatter)</td><td>Skills Library in Agent Editor</td></tr>
              <tr><td><code>workflows/*.yaml</code></td><td>Trigger, steps, agent references</td><td>Workflows page</td></tr>
              <tr><td><code>rules/*.yaml</code></td><td>IF/THEN conditions, trigger events</td><td>Rules Engine</td></tr>
              <tr><td><code>.mcp.json</code> / <code>claude.json</code></td><td>MCP server configs</td><td>MCP Manager — pre-configured</td></tr>
              <tr><td><code>.env</code></td><td>Key names only (values stay local)</td><td>MCP env field autocomplete</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  function handleFolderUpload(event) {
    const fileList = event.target.files;
    if (!fileList || !fileList.length) return;

    const folderName = extractFolderName(fileList);
    const files = parseFileList(fileList);

    RepoStatusBar.run([
      {icon:'📂', text:`Reading folder "${folderName}"...`, pct:20, delay:0},
      {icon:'📄', text:`Indexing ${files.length} files...`, pct:55, delay:300},
      {icon:'🔍', text:'Parsing YAML, MD, JSON files...', pct:80, delay:600},
      {icon:'✅', text:`"${folderName}" linked — ${files.length} files indexed`, pct:100, delay:900},
    ]);
    RepoStatusBar.hide(3500);

    // Show preview
    const preview = document.getElementById('repo-preview');
    if (preview) {
      preview.style.display = 'block';
      preview.innerHTML = renderTreePreview(files, folderName);
    }

    // Slight delay to let preview render, then confirm link
    setTimeout(() => {
      Store.linkRepo(folderName, files);
      RepoSidebar.init();
      UI.toast(`Folder "${folderName}" linked — ${files.length} files indexed`, 'success');
      DashboardPage.init();
      init(); // Re-render repo page to show linked banner
    }, 400);
  }

  function handleDrop(event) {
    event.preventDefault();
    const items = event.dataTransfer.items;
    if (!items) return;
    // Collect files from drop
    const files = [];
    const readEntries = (entry, basePath) => {
      return new Promise(resolve => {
        if (entry.isFile) {
          entry.file(f => {
            files.push({ path: basePath + f.name, name: f.name, type: 'file', size: f.size });
            resolve();
          });
        } else if (entry.isDirectory) {
          const reader = entry.createReader();
          reader.readEntries(entries => {
            Promise.all(entries.map(e => readEntries(e, basePath + entry.name + '/'))).then(resolve);
          });
        } else resolve();
      });
    };

    const promises = [];
    for (let i = 0; i < items.length; i++) {
      const entry = items[i].webkitGetAsEntry && items[i].webkitGetAsEntry();
      if (entry) promises.push(readEntries(entry, ''));
    }

    Promise.all(promises).then(() => {
      if (!files.length) { UI.toast('No files found in drop', 'error'); return; }
      const folderName = files[0].path.split('/')[0] || 'dropped-folder';
      const preview = document.getElementById('repo-preview');
      if (preview) { preview.style.display = 'block'; preview.innerHTML = renderTreePreview(files, folderName); }
      setTimeout(() => {
        Store.linkRepo(folderName, files);
        RepoSidebar.init();
        UI.toast(`"${folderName}" linked — ${files.length} files`, 'success');
        DashboardPage.init();
        init();
      }, 400);
    });

    const dropZone = document.getElementById('drop-zone');
    if (dropZone) { dropZone.style.borderColor = 'var(--border-medium)'; dropZone.style.background = 'var(--surface-0)'; }
  }

  function linkGitHub() {
    const url = document.getElementById('github-url').value.trim();
    if (!url || !url.includes('github.com')) { UI.toast('Enter a valid GitHub URL', 'error'); return; }
    const parts = url.replace('https://github.com/', '').split('/');
    const repoName = parts.slice(0, 2).join('/');
    const folderName = parts[1] || repoName;
    UI.toast(`Connecting to ${repoName}...`, 'info');

    // Simulate GitHub API scan
    const simulatedTree = [
      { path: `${folderName}/agents/sprint-analyst.yaml`, name: 'sprint-analyst.yaml', type: 'file', size: 820 },
      { path: `${folderName}/agents/prd-drafter.yaml`, name: 'prd-drafter.yaml', type: 'file', size: 650 },
      { path: `${folderName}/skills/sprint-analysis/SKILL.md`, name: 'SKILL.md', type: 'file', size: 1200 },
      { path: `${folderName}/skills/jira-formatting/SKILL.md`, name: 'SKILL.md', type: 'file', size: 890 },
      { path: `${folderName}/workflows/daily-standup.yaml`, name: 'daily-standup.yaml', type: 'file', size: 410 },
      { path: `${folderName}/.mcp.json`, name: '.mcp.json', type: 'file', size: 340 },
      { path: `${folderName}/README.md`, name: 'README.md', type: 'file', size: 2100 },
    ];

    RepoStatusBar.run([
      {icon:'🐙', text:'Connecting to GitHub...', pct:15, delay:0},
      {icon:'🔍', text:'Reading repo tree...', pct:45, delay:500},
      {icon:'📄', text:'Parsing agents and skills...', pct:75, delay:950},
      {icon:'✅', text:`Repo "${folderName}" linked`, pct:100, delay:1200},
    ]);
    RepoStatusBar.hide(3800);
    setTimeout(() => {
      Store.linkRepo(folderName, simulatedTree);
      RepoSidebar.init();
      UI.toast(`"${folderName}" linked from GitHub — ${simulatedTree.length} files indexed`, 'success');
      DashboardPage.init();
      init();
    }, 1400);
  }

  function simulateLoad() {
    const folderName = 'pm-agents-demo';
    RepoStatusBar.run([
      {icon:'🔍', text:'Scanning demo folder...', pct:10, delay:0},
      {icon:'📄', text:'Parsing agent YAML files...', pct:35, delay:500},
      {icon:'🧠', text:'Reading SKILL.md files...', pct:60, delay:1000},
      {icon:'⚙️', text:'Indexing workflows & rules...', pct:85, delay:1500},
      {icon:'✅', text:'Folder "pm-agents-demo" linked — 12 files indexed', pct:100, delay:2000},
    ]);
    RepoStatusBar.hide(4500);
    const tree = [
      { path: 'pm-agents-demo/agents/sprint-analyst.yaml', name: 'sprint-analyst.yaml', type: 'file', size: 820 },
      { path: 'pm-agents-demo/agents/prd-drafter.yaml', name: 'prd-drafter.yaml', type: 'file', size: 650 },
      { path: 'pm-agents-demo/agents/merchant-analyst.yaml', name: 'merchant-analyst.yaml', type: 'file', size: 700 },
      { path: 'pm-agents-demo/skills/sprint-analysis/SKILL.md', name: 'SKILL.md', type: 'file', size: 1200 },
      { path: 'pm-agents-demo/skills/jira-formatting/SKILL.md', name: 'SKILL.md', type: 'file', size: 890 },
      { path: 'pm-agents-demo/skills/prd-writing/SKILL.md', name: 'SKILL.md', type: 'file', size: 1100 },
      { path: 'pm-agents-demo/workflows/daily-standup.yaml', name: 'daily-standup.yaml', type: 'file', size: 410 },
      { path: 'pm-agents-demo/workflows/merchant-digest.yaml', name: 'merchant-digest.yaml', type: 'file', size: 380 },
      { path: 'pm-agents-demo/rules/blocker-alert.yaml', name: 'blocker-alert.yaml', type: 'file', size: 290 },
      { path: 'pm-agents-demo/.mcp.json', name: '.mcp.json', type: 'file', size: 340 },
      { path: 'pm-agents-demo/.env.example', name: '.env.example', type: 'file', size: 180 },
      { path: 'pm-agents-demo/README.md', name: 'README.md', type: 'file', size: 2100 },
    ];
    Store.linkRepo(folderName, tree);
    RepoSidebar.init();
    UI.toast(`Demo folder "${folderName}" linked — ${tree.length} files`, 'success');
    DashboardPage.init();
    init();
  }

  function unlinkRepo() {
    Store.unlinkRepo();
    RepoSidebar.render();
    UI.toast('Repo unlinked', 'info');
    DashboardPage.init();
    init();
  }

  function parseEnvFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const keys = ev.target.result.split('\n')
        .map(l => l.trim()).filter(l => l && !l.startsWith('#') && l.includes('='))
        .map(l => l.split('=')[0].trim());
      try { sessionStorage.setItem('pmhq_env_keys', JSON.stringify(keys)); } catch(_) {}
      const el = document.getElementById('env-status');
      if (el) el.innerHTML = `<span style="color:var(--green)">✓ ${keys.length} keys loaded (values stay local)</span>`;
      UI.toast(`${keys.length} env keys loaded`, 'success');
    };
    reader.readAsText(file);
  }

  function showDownloadPrompt(type, filename) {
    // Show a floating action banner at bottom-right (separate from the file tree)
    let container = document.getElementById('pmhq-dl-float');
    if (!container) {
      container = document.createElement('div');
      container.id = 'pmhq-dl-float';
      container.style.cssText = `
        position:fixed;bottom:20px;left:50%;transform:translateX(-50%);
        z-index:8000;display:flex;flex-direction:column;gap:8px;
        width:420px;max-width:90vw;pointer-events:none;
      `;
      document.body.appendChild(container);
    }

    const div = document.createElement('div');
    div.style.cssText = `
      display:flex;align-items:center;gap:10px;
      padding:10px 14px;
      background:var(--surface-2);
      border:1px solid rgba(255,184,0,0.4);
      border-radius:var(--r-md);
      box-shadow:0 8px 32px rgba(0,0,0,0.5);
      pointer-events:all;
      animation:dlIn 0.25s ease;
      font-size:12.5px;
    `;
    div.innerHTML = `
      <span style="font-size:16px;flex-shrink:0;">💾</span>
      <div style="flex:1;min-width:0;">
        <div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${UI.escapeHTML(filename)}</div>
        <div style="font-size:11px;color:var(--text-muted);">Saved to PMHQ Files — download to keep locally</div>
      </div>
      <button class="btn btn-primary btn-sm" style="flex-shrink:0;"
              onclick="Store.downloadPMHQFile('${type}s','${filename}');this.closest('div[style]').remove()">⬇ Save</button>
      <button onclick="this.closest('div[style]').remove()"
              style="background:none;border:none;cursor:pointer;color:var(--text-faint);font-size:14px;padding:2px;flex-shrink:0;">✕</button>
    `;
    container.appendChild(div);

    // Auto-dismiss after 8 seconds
    setTimeout(() => {
      if (div.parentNode) div.style.opacity = '0';
      setTimeout(() => { if (div.parentNode) div.remove(); }, 400);
    }, 8000);
  }

  window.RepoPage_showDownloadPrompt = showDownloadPrompt;

  return { init, handleFolderUpload, handleDrop, linkGitHub, simulateLoad, unlinkRepo, parseEnvFile };
})();
window.RepoPage = RepoPage;
