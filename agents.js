/**
 * PMHQ — AI Agents Page
 * Version: 1.0 | May 2026
 */

'use strict';

const AgentsPage = (() => {
  let editingAgentId = null;
  let filterStatus = 'all';

  /* ── Tag chips ── */
  function tagChips(tags) {
    if (!tags || !tags.length) return '';
    return tags.map(t => `<span class="badge badge-muted">#${UI.escapeHTML(t)}</span>`).join(' ');
  }

  /* ── Single Agent Card ── */
  function agentCard(agent) {
    return `
      <div class="card" style="cursor:pointer;" onclick="AgentsPage.openEditor('${agent.id}')"
           onmouseenter="this.style.transform='translateY(-2px)'"
           onmouseleave="this.style.transform='translateY(0)'">
        <div style="display:flex;align-items:flex-start;gap:12px;margin-bottom:12px;">
          <div style="width:40px;height:40px;background:var(--blue-dim);border:1px solid var(--border-soft);
                      border-radius:10px;display:flex;align-items:center;justify-content:center;
                      font-size:18px;flex-shrink:0;">🤖</div>
          <div style="flex:1;min-width:0;">
            <div style="font-size:14px;font-weight:700;margin-bottom:3px;">${UI.escapeHTML(agent.name)}</div>
            <div style="font-size:11.5px;color:var(--text-muted);line-height:1.4;
                        overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;">
              ${UI.escapeHTML(agent.description)}
            </div>
          </div>
        </div>

        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:10px;">
          ${UI.statusBadge(agent.status)}
          ${UI.sourceBadge(agent.source)}
          ${agent.savedToRepo ? '<span class="badge badge-cyan" style="font-size:9.5px;">💾 Saved</span>' : ''}
          <span class="badge badge-muted" style="font-family:var(--font-mono);font-size:10px;">
            ${UI.escapeHTML(agent.model.replace('claude-','').replace(/-(\d)/g,' $1'))}
          </span>
        </div>

        <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:12px;">
          ${tagChips(agent.tags)}
        </div>

        <div style="display:flex;align-items:center;justify-content:space-between;
                    padding-top:10px;border-top:1px solid var(--border-subtle);">
          <div style="font-size:11.5px;color:var(--text-muted);">
            <span style="color:var(--text-primary);font-weight:600;">${agent.runs}</span> runs
            &nbsp;·&nbsp;${UI.escapeHTML(agent.last_run)}
          </div>
          <div style="display:flex;gap:6px;" onclick="event.stopPropagation()">
            <button class="btn btn-ghost btn-sm" onclick="AgentsPage.downloadYAML('${agent.id}')">📥</button>
            <label class="toggle">
              <input type="checkbox" ${agent.status === 'active' ? 'checked' : ''}
                     onchange="AgentsPage.toggleAgent('${agent.id}')">
              <div class="toggle-track"><div class="toggle-thumb"></div></div>
            </label>
          </div>
        </div>
      </div>
    `;
  }

  /* ── Build editor content (injected into modal inner) ── */
  function buildEditorContent(agent) {
    const isNew = !agent;
    const a = agent || {
      name:'', description:'', model:'claude-sonnet-4-6', status:'inactive',
      tags:[], tools:[], skills:[], temperature:0.5, max_tokens:1024,
      system_prompt:'', source:'portal'
    };
    editingAgentId = agent ? agent.id : null;

    const availableTools = Store.getState().mcpServers
      .filter(m => m.status === 'connected').map(m => m.name);
    const availableSkills = Store.getState().skills;

    return `
      <div class="modal-header">
        <div class="modal-title">${isNew ? '+ New Agent' : 'Edit: ' + UI.escapeHTML(a.name)}</div>
        <button class="modal-close" onclick="AgentsPage.closeEditor()">✕</button>
      </div>

      ${isNew ? `
      <!-- PRD v1.2: AI-assist "Generate from description" (US-020) -->
      <div style="background:linear-gradient(135deg,rgba(0,186,242,0.06),rgba(139,92,246,0.06));
                  border:1px solid var(--border-soft);border-radius:var(--r-md);padding:12px 14px;margin-bottom:16px;">
        <div style="font-size:12.5px;font-weight:600;margin-bottom:8px;">✨ Generate from description</div>
        <div style="display:flex;gap:8px;">
          <input type="text" class="form-input" id="ae-gen-desc" style="flex:1;"
                 placeholder="e.g. An agent that summarizes Jira sprint data and posts to Slack">
          <button class="btn btn-secondary btn-sm" style="white-space:nowrap;" onclick="AgentsPage.generateFromDescription()">✨ Generate</button>
        </div>
        <div style="font-size:11px;color:var(--text-faint);margin-top:6px;">Describe the agent in plain English — AI fills all fields</div>
      </div>
      ` : ''}

      <div class="form-group">
        <label class="form-label">Agent Name *</label>
        <input type="text" class="form-input" id="ae-name"
               placeholder="e.g. Sprint Analyst" value="${UI.escapeHTML(a.name)}">
      </div>

      <div class="form-group">
        <label class="form-label">Description</label>
        <textarea class="form-textarea" id="ae-desc" rows="2"
                  placeholder="What does this agent do?">${UI.escapeHTML(a.description)}</textarea>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div class="form-group">
          <label class="form-label">Model</label>
          <select class="form-select" id="ae-model">
            ${['claude-sonnet-4-6','claude-opus-4-6','claude-haiku-4-5','gpt-4o','gemini-2.0-flash']
              .map(m=>`<option value="${m}" ${a.model===m?'selected':''}>${m}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Status <span style="color:var(--text-faint);font-size:10px;">(new = Inactive by default)</span></label>
          <select class="form-select" id="ae-status">
            <option value="inactive" ${(!a.status || a.status==='inactive')?'selected':''}>⚫ Inactive</option>
            <option value="active" ${a.status==='active'?'selected':''}>🟢 Active</option>
          </select>
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">System Prompt</label>
        <textarea class="form-textarea" id="ae-prompt" rows="5"
          style="font-family:var(--font-mono);font-size:12px;resize:vertical;"
          placeholder="You are an expert... When given... always...">${UI.escapeHTML(a.system_prompt)}</textarea>
        <button class="btn btn-ghost btn-sm mt-2" onclick="AgentsPage.improvePrompt()">✨ AI Improve Prompt</button>
      </div>

      <!-- PRD v1.2: Skills Library multi-select (US-021) -->
      <div class="form-group">
        <label class="form-label">Skills <span style="color:var(--text-faint);font-size:10.5px;">(reusable instruction modules)</span></label>
        <div style="display:flex;flex-wrap:wrap;gap:6px;padding:10px;background:var(--surface-1);
                    border-radius:var(--r-md);border:1px solid var(--border-subtle);max-height:110px;overflow-y:auto;">
          ${availableSkills.length
            ? availableSkills.map(sk => {
                const checked = (a.skills||[]).includes(sk.name);
                return `<label style="display:flex;align-items:center;gap:5px;cursor:pointer;font-size:11.5px;
                                      padding:3px 8px;background:${checked?'rgba(139,92,246,0.18)':'var(--surface-2)'};
                                      border-radius:var(--r-sm);border:1px solid ${checked?'rgba(139,92,246,0.4)':'var(--border-subtle)'};">
                  <input type="checkbox" data-skill="${UI.escapeHTML(sk.name)}" ${checked?'checked':''}> 🧠 ${UI.escapeHTML(sk.name)}
                </label>`;
              }).join('')
            : `<span style="font-size:12px;color:var(--text-muted);">No skills yet. <button class="btn btn-ghost btn-sm" onclick="AgentsPage.closeEditor();Router.navigate('skills')">Create skills →</button></span>`
          }
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;">
        <div class="form-group">
          <label class="form-label">Max Tokens: <span id="ae-tokens-val">${a.max_tokens}</span></label>
          <input type="range" class="form-range" id="ae-tokens"
                 min="256" max="8192" step="256" value="${a.max_tokens}"
                 oninput="document.getElementById('ae-tokens-val').textContent=this.value">
        </div>
        <div class="form-group">
          <label class="form-label">Temperature: <span id="ae-temp-val">${a.temperature}</span></label>
          <input type="range" class="form-range" id="ae-temp"
                 min="0" max="1" step="0.05" value="${a.temperature}"
                 oninput="document.getElementById('ae-temp-val').textContent=parseFloat(this.value).toFixed(2)">
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">Tools / MCP Servers <span style="color:var(--text-faint);font-size:10.5px;">(connected only)</span></label>
        <div style="display:flex;flex-wrap:wrap;gap:8px;padding:10px;background:var(--surface-1);
                    border-radius:var(--r-md);border:1px solid var(--border-subtle);">
          ${availableTools.length
            ? availableTools.map(t => {
                const key = t.toLowerCase().replace(/ /g,'_').replace(/-/g,'_');
                const checked = (a.tools||[]).some(k => k === key || k === t.toLowerCase().replace(/ /g,'_'));
                return `<label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:12.5px;">
                  <input type="checkbox" data-tool="${key}" ${checked?'checked':''}> ${UI.escapeHTML(t)}
                </label>`;
              }).join('')
            : `<span style="font-size:12.5px;color:var(--text-muted);">No MCP servers connected.
                <button class="btn btn-ghost btn-sm" onclick="AgentsPage.closeEditor();Router.navigate('mcp')">Connect one →</button>
               </span>`
          }
        </div>
      </div>

      <div class="form-group">
        <label class="form-label">Tags <span style="color:var(--text-faint)">(comma-separated)</span></label>
        <input type="text" class="form-input" id="ae-tags"
               placeholder="jira, standup, analytics"
               value="${(a.tags||[]).join(', ')}">
      </div>

      <div class="modal-footer">
        <button class="btn btn-ghost" onclick="AgentsPage.closeEditor()">Cancel</button>
        ${!isNew
          ? `<button class="btn btn-danger btn-sm" onclick="AgentsPage.confirmDelete('${a.id}')">Delete</button>
             <button class="btn btn-secondary btn-sm" onclick="AgentsPage.downloadYAML('${a.id}')">📥 YAML</button>`
          : ''}
        <button class="btn btn-primary" onclick="AgentsPage.saveAgent()">
          ${isNew ? '✓ Create Agent' : '✓ Save Changes'}
        </button>
      </div>
    `;
  }

  /* ── Filtered list ── */
  function getFiltered() {
    return Store.getState().agents.filter(a =>
      filterStatus === 'all' || a.status === filterStatus
    );
  }

  /* ── Render grid ── */
  function renderGrid() {
    const agents = getFiltered();
    const grid = document.getElementById('agents-grid');
    if (!grid) return;

    document.getElementById('agents-count').textContent =
      `${agents.length} of ${Store.getState().agents.length} agents`;

    if (!agents.length) {
      grid.innerHTML = UI.emptyState('🤖','No agents match your filter',
        'Try a different filter or create a new agent',
        `<button class="btn btn-primary" onclick="AgentsPage.openEditor()">+ New Agent</button>`);
    } else {
      grid.innerHTML = `<div class="grid-auto" style="transition:none">${agents.map(agentCard).join('')}</div>`;
    }
  }

  /* ── Public API ── */

  function openEditor(agentId) {
    const agent = agentId ? Store.getState().agents.find(a => a.id === agentId) : null;
    const inner = document.getElementById('ae-modal-inner');
    if (inner) {
      inner.innerHTML = buildEditorContent(agent);
      document.getElementById('ae-modal-overlay').classList.add('open');
    }
  }

  function closeEditor() {
    const overlay = document.getElementById('ae-modal-overlay');
    if (overlay) overlay.classList.remove('open');
  }

  function generateFromDescription() {
    const desc = document.getElementById('ae-gen-desc')?.value.trim();
    if (!desc) { UI.toast('Write a description first', 'warning'); return; }

    // AI-assist: populate fields from plain-English description
    const btn = document.querySelector('[onclick="AgentsPage.generateFromDescription()"]');
    if (btn) { btn.textContent = '⏳ Generating…'; btn.disabled = true; }

    setTimeout(() => {
      // Simulate AI generation (in production: calls Claude API)
      const words = desc.toLowerCase();
      const isJira = words.includes('jira') || words.includes('sprint') || words.includes('ticket');
      const isSlack = words.includes('slack') || words.includes('notify') || words.includes('post');
      const isData = words.includes('data') || words.includes('analyt') || words.includes('metric');
      const isPRD = words.includes('prd') || words.includes('document') || words.includes('requir');

      const suggestedName = desc.split(' ').slice(0, 3).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ').substring(0, 30) + ' Agent';
      const model = isPRD ? 'claude-opus-4-6' : isData ? 'claude-sonnet-4-6' : 'claude-sonnet-4-6';
      const temp = isPRD ? 0.7 : isData ? 0.2 : 0.5;
      const tokens = isPRD ? 4096 : isData ? 2048 : 1536;
      const tags = [isJira && 'jira', isSlack && 'slack', isData && 'analytics', isPRD && 'prd'].filter(Boolean);

      const prompt = `You are a specialized AI agent. ${desc}\n\n# Behavior Guidelines\n1. Be concise and structured in all outputs\n2. Always include a summary section\n3. Flag blockers or issues with clear priority labels\n4. Close with 2-3 actionable recommendations`;

      const nameEl = document.getElementById('ae-name');
      const descEl = document.getElementById('ae-desc');
      const modelEl = document.getElementById('ae-model');
      const promptEl = document.getElementById('ae-prompt');
      const tempEl = document.getElementById('ae-temp');
      const tempValEl = document.getElementById('ae-temp-val');
      const tokensEl = document.getElementById('ae-tokens');
      const tokensValEl = document.getElementById('ae-tokens-val');
      const tagsEl = document.getElementById('ae-tags');

      if (nameEl) nameEl.value = suggestedName;
      if (descEl) descEl.value = desc;
      if (modelEl) modelEl.value = model;
      if (promptEl) promptEl.value = prompt;
      if (tempEl) { tempEl.value = temp; if (tempValEl) tempValEl.textContent = temp.toFixed(2); }
      if (tokensEl) { tokensEl.value = tokens; if (tokensValEl) tokensValEl.textContent = tokens; }
      if (tagsEl) tagsEl.value = tags.join(', ');

      if (btn) { btn.textContent = '✨ Generate'; btn.disabled = false; }
      UI.toast('Agent fields populated! Review and customize before saving.', 'success', 4000);
    }, 1400);
  }

  function saveAgent() {
    const nameEl = document.getElementById('ae-name');
    const name = nameEl ? nameEl.value.trim() : '';
    if (!name) { UI.toast('Agent name is required', 'error'); return; }

    const checkedTools = [...document.querySelectorAll('[data-tool]:checked')]
      .map(el => el.dataset.tool);
    // PRD v1.2: Capture selected skills
    const checkedSkills = [...document.querySelectorAll('[data-skill]:checked')]
      .map(el => el.dataset.skill);
    const tags = (document.getElementById('ae-tags').value||'')
      .split(',').map(t => t.trim()).filter(Boolean);

    const data = {
      name,
      description: document.getElementById('ae-desc').value.trim(),
      model:       document.getElementById('ae-model').value,
      status:      document.getElementById('ae-status').value,
      system_prompt: document.getElementById('ae-prompt').value.trim(),
      max_tokens:  parseInt(document.getElementById('ae-tokens').value),
      temperature: parseFloat(document.getElementById('ae-temp').value),
      tools:       checkedTools,
      skills:      checkedSkills,
      tags
    };

    if (editingAgentId) {
      Store.updateAgent(editingAgentId, data);
      UI.toast(`"${name}" updated${data.status==='active'?' — re-saved to PMHQ Files':''}`, 'success');
    } else {
      Store.addAgent(data);
      Store.getState().agents[Store.getState().agents.length-1].status === "active" ?
      UI.toast(`"${name}" created & saved to PMHQ Files/agents/`, "success") :
      UI.toast(`"${name}" created (inactive) — toggle to activate & save`, "success");
    }
    closeEditor();
    renderGrid();

    // Update sidebar badge
    document.getElementById('agents-badge').textContent =
      Store.getStats().activeAgents;
  }

  function confirmDelete(agentId) {
    const agent = Store.getState().agents.find(a => a.id === agentId);
    UI.confirm(`Delete agent "${agent?.name}"? This cannot be undone.`, () => {
      Store.deleteAgent(agentId);
      closeEditor();
      UI.toast('Agent deleted', 'success');
      renderGrid();
    });
  }

  function toggleAgent(agentId) {
    const agent = Store.toggleAgent(agentId);
    if (agent.status === 'active') {
      UI.toast(`"${agent.name}" activated — saved to PMHQ Files/agents/`, 'success');
    } else {
      UI.toast(`"${agent.name}" deactivated — removed from PMHQ Files`, 'info');
    }
    RepoSidebar.refresh();
    renderGrid();
  }

  function downloadYAML(agentId) {
    const agent = Store.getState().agents.find(a => a.id === agentId);
    if (!agent) return;
    const yaml = Store.generateAgentYAML(agent);
    const filename = agent.name.toLowerCase().replace(/\s+/g, '-') + '.yaml';
    UI.downloadFile(yaml, filename, 'text/yaml');
    UI.toast(`Downloaded: ${filename}`, 'success');
  }

  function improvePrompt() {
    const promptEl = document.getElementById('ae-prompt');
    const original = (promptEl?.value || '').trim();
    if (!original) { UI.toast('Write a system prompt first', 'warning'); return; }
    promptEl.value = original + `\n\n# Formatting Guidelines\nAlways structure your output as:\n1. **Summary** — 2-3 sentence TL;DR\n2. **Key Findings** — bullet points with specific data\n3. **Blockers / Risks** — flagged with 🔴 if critical\n4. **Recommended Actions** — prioritized, with owners`;
    UI.toast('Prompt improved! Customize as needed.', 'success');
  }

  function setFilter(status) {
    filterStatus = status;
    // Update tab buttons
    document.querySelectorAll('#agents-filter-tabs .tab-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.filter === status);
    });
    renderGrid();
  }

  function init() {
    const el = document.getElementById('page-agents');
    if (!el) return;

    el.innerHTML = `
      <div class="page-header">
        <div class="page-header-left">
          <div class="page-title">AI Agents</div>
          <div class="page-subtitle" id="agents-count">Loading...</div>
          <div style="font-size:11px;color:var(--text-faint);margin-top:2px;">New agents start inactive · Toggle active to save to PMHQ Files</div>
        </div>
        <div class="page-header-actions">
          <div class="tabs" id="agents-filter-tabs">
            <button class="tab-btn active" data-filter="all"     onclick="AgentsPage.setFilter('all')">All</button>
            <button class="tab-btn"         data-filter="active"  onclick="AgentsPage.setFilter('active')">Active</button>
            <button class="tab-btn"         data-filter="inactive" onclick="AgentsPage.setFilter('inactive')">Inactive</button>
          </div>
          <button class="btn btn-primary" onclick="AgentsPage.openEditor()">+ New Agent</button>
        </div>
      </div>

      <!-- Agent Grid -->
      <div id="agents-grid"></div>

      <!-- Agent Editor Modal — always present in DOM -->
      <div class="modal-overlay" id="ae-modal-overlay"
           onclick="if(event.target===this)AgentsPage.closeEditor()">
        <div class="modal" id="ae-modal-inner"
             style="max-width:640px;max-height:90vh;overflow-y:auto;">
          <!-- content injected by openEditor() -->
        </div>
      </div>
    `;

    renderGrid();
  }

  return {
    init, openEditor, closeEditor, saveAgent, confirmDelete,
    toggleAgent, downloadYAML, improvePrompt, setFilter, renderGrid,
    generateFromDescription
  };
})();

window.AgentsPage = AgentsPage;
