// ═══════════════════════════════════════════════════════════════════
// KNOWLEDGE BASE PAGE — PMHQ
//
// Features:
//  • Multiple KBs per PM (one per system / product area)
//  • Manual text entry + PDF / document ingestion
//  • KB linked to agents, skills, rules for contextual analysis
//  • Download each KB as Markdown file
//  • AI Analysis Studio: drop doc → select context → get output
//  • Output as HTML render, PDF download, or Markdown
// ═══════════════════════════════════════════════════════════════════

const KnowledgePage = (() => {

  // ── State ───────────────────────────────────────────────────────
  let activeKBId   = null;   // which KB is open in the editor
  let activeTab    = 'entries'; // 'entries' | 'analyse' | 'settings'
  let analyseFile  = null;   // File object dropped for analysis
  let analyseRunning = false;

  // ── Seed / helpers ──────────────────────────────────────────────
  const ENTRY_TYPES = { manual:'✏️', pdf:'📄', doc:'📝', paste:'📋', url:'🔗' };

  function kbById(id) {
    return Store.getState().knowledgeBases.find(k => k.id === id);
  }

  function newKBId() { return 'kb-' + Date.now(); }
  function newEntryId() { return 'kbe-' + Date.now() + '-' + Math.random().toString(36).slice(2,6); }

  // ── KB List panel (left column) ─────────────────────────────────
  function renderKBList() {
    const { knowledgeBases } = Store.getState();
    const el = document.getElementById('kb-list-panel');
    if (!el) return;

    el.innerHTML = `
      <div style="padding:14px 12px 10px;border-bottom:1px solid var(--border-subtle);display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1.1px;color:var(--text-faint);">
          Knowledge Bases <span style="color:var(--cyan)">(${knowledgeBases.length})</span>
        </div>
        <button class="btn btn-primary btn-sm" onclick="KnowledgePage.createKB()" style="font-size:11px;padding:3px 9px;">+ New KB</button>
      </div>

      <div style="overflow-y:auto;flex:1;padding:8px;">
        ${knowledgeBases.length === 0 ? `
          <div style="text-align:center;padding:32px 12px;color:var(--text-faint);">
            <div style="font-size:28px;margin-bottom:8px;">📚</div>
            <div style="font-size:12px;">No knowledge bases yet.<br>Click <strong>+ New KB</strong> to start.</div>
          </div>
        ` : knowledgeBases.map(kb => kbListItem(kb)).join('')}
      </div>
    `;
  }

  function kbListItem(kb) {
    const isActive = kb.id === activeKBId;
    const entryCount = (kb.entries || []).length;
    const sizeLabel = entryCount === 0 ? 'Empty' : `${entryCount} entr${entryCount === 1 ? 'y' : 'ies'}`;
    const colors = { blue:'var(--blue)', green:'var(--green)', purple:'var(--purple)', orange:'var(--orange)', cyan:'var(--cyan)' };
    const accent = colors[kb.color] || 'var(--cyan)';

    return `
      <div onclick="KnowledgePage.openKB('${kb.id}')"
           style="padding:10px 12px;border-radius:var(--r-md);margin-bottom:4px;cursor:pointer;
                  background:${isActive ? 'var(--surface-3)' : 'transparent'};
                  border:1px solid ${isActive ? 'var(--border-medium)' : 'transparent'};
                  transition:all 0.15s;"
           onmouseenter="if('${kb.id}'!=='${activeKBId}')this.style.background='var(--surface-2)'"
           onmouseleave="if('${kb.id}'!=='${activeKBId}')this.style.background='transparent'">
        <div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;">
          <div style="width:8px;height:8px;border-radius:50%;background:${accent};flex-shrink:0;"></div>
          <div style="font-size:12.5px;font-weight:${isActive ? '700' : '600'};flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            ${UI.escapeHTML(kb.name)}
          </div>
        </div>
        <div style="padding-left:16px;">
          <div style="font-size:10.5px;color:var(--text-muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            ${UI.escapeHTML(kb.system || 'No system assigned')}
          </div>
          <div style="display:flex;gap:6px;margin-top:4px;align-items:center;">
            <span style="font-size:10px;color:var(--text-faint);">${sizeLabel}</span>
            ${kb.linkedAgents?.length ? `<span style="font-size:10px;color:var(--cyan);">🤖 ${kb.linkedAgents.length}</span>` : ''}
            ${kb.linkedSkills?.length ? `<span style="font-size:10px;color:var(--purple);">🧠 ${kb.linkedSkills.length}</span>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  // ── KB Editor (right main area) ──────────────────────────────────
  function renderKBEditor() {
    const el = document.getElementById('kb-editor-panel');
    if (!el) return;

    if (!activeKBId) {
      el.innerHTML = `
        <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;color:var(--text-faint);text-align:center;gap:16px;">
          <div style="font-size:56px;opacity:0.4;">📚</div>
          <div>
            <div style="font-size:16px;font-weight:700;color:var(--text-secondary);margin-bottom:6px;">Select or create a Knowledge Base</div>
            <div style="font-size:13px;max-width:360px;line-height:1.6;">Each KB holds structured knowledge for a specific product, system, or domain. You can link agents, skills, and rules to it, then use it to analyse documents.</div>
          </div>
          <button class="btn btn-primary" onclick="KnowledgePage.createKB()">+ Create First Knowledge Base</button>
        </div>
      `;
      return;
    }

    const kb = kbById(activeKBId);
    if (!kb) return;

    const tabs = [
      { id:'entries', label:'📋 Entries', count: (kb.entries||[]).length },
      { id:'analyse', label:'🔬 Analyse & Output' },
      { id:'settings', label:'⚙ Settings' }
    ];

    el.innerHTML = `
      <!-- KB Header -->
      <div style="padding:16px 20px;border-bottom:1px solid var(--border-subtle);flex-shrink:0;">
        <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;">
          <div style="flex:1;min-width:0;">
            <div style="display:flex;align-items:center;gap:10px;margin-bottom:4px;">
              <div style="width:12px;height:12px;border-radius:50%;background:${getAccentColor(kb.color)};flex-shrink:0;"></div>
              <div id="kb-name-display" style="font-size:16px;font-weight:800;cursor:pointer;"
                   onclick="KnowledgePage.startInlineRename()" title="Click to rename">
                ${UI.escapeHTML(kb.name)}
              </div>
              <span style="font-size:10px;color:var(--text-faint);padding:2px 7px;background:var(--surface-3);border-radius:10px;flex-shrink:0;">
                ${UI.escapeHTML(kb.system || 'No system')}
              </span>
            </div>
            <div style="font-size:12px;color:var(--text-muted);padding-left:22px;">${UI.escapeHTML(kb.description || 'No description')}</div>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;align-items:center;">
            <button class="btn btn-ghost btn-sm" onclick="KnowledgePage.downloadKB('${kb.id}')" title="Download as Markdown">⬇ Download</button>
            <button class="btn btn-danger btn-sm" onclick="KnowledgePage.confirmDeleteKB('${kb.id}')">🗑</button>
          </div>
        </div>

        <!-- Tabs -->
        <div style="display:flex;gap:2px;margin-top:14px;border-bottom:1px solid var(--border-subtle);padding-bottom:0;">
          ${tabs.map(t => `
            <button onclick="KnowledgePage.switchTab('${t.id}')"
                    style="padding:7px 16px;font-size:12.5px;font-weight:600;border:none;background:none;cursor:pointer;
                           color:${activeTab===t.id ? 'var(--cyan)' : 'var(--text-muted)'};
                           border-bottom:2px solid ${activeTab===t.id ? 'var(--cyan)' : 'transparent'};
                           margin-bottom:-1px;transition:all 0.15s;">
              ${t.label}${t.count !== undefined ? ` <span style="font-size:10px;opacity:0.7;">(${t.count})</span>` : ''}
            </button>
          `).join('')}
        </div>
      </div>

      <!-- Tab Content -->
      <div style="flex:1;overflow-y:auto;padding:0;" id="kb-tab-content">
        ${renderActiveTab(kb)}
      </div>
    `;
  }

  function getAccentColor(color) {
    const map = { blue:'var(--blue)', green:'var(--green)', purple:'var(--purple)', orange:'var(--orange)', cyan:'var(--cyan)', red:'var(--red)' };
    return map[color] || 'var(--cyan)';
  }

  function renderActiveTab(kb) {
    if (activeTab === 'entries')  return renderEntriesTab(kb);
    if (activeTab === 'analyse')  return renderAnalyseTab(kb);
    if (activeTab === 'settings') return renderSettingsTab(kb);
    return '';
  }

  // ── ENTRIES TAB ──────────────────────────────────────────────────
  function renderEntriesTab(kb) {
    const entries = kb.entries || [];

    return `
      <div style="padding:16px 20px;">

        <!-- Add Entry Toolbar -->
        <div style="display:flex;gap:8px;margin-bottom:20px;flex-wrap:wrap;align-items:center;">
          <span style="font-size:12px;color:var(--text-muted);font-weight:600;">Add entry:</span>
          <button class="btn btn-ghost btn-sm" onclick="KnowledgePage.showAddEntryModal('manual')" style="gap:5px;">✏️ Manual Text</button>
          <button class="btn btn-ghost btn-sm" onclick="KnowledgePage.showAddEntryModal('paste')" style="gap:5px;">📋 Paste Content</button>
          <button class="btn btn-ghost btn-sm" onclick="document.getElementById('kb-file-input').click()" style="gap:5px;">📄 Upload PDF / Doc</button>
          <input type="file" id="kb-file-input" accept=".pdf,.doc,.docx,.txt,.md" style="display:none"
                 onchange="KnowledgePage.handleFileUpload(this)">
          ${entries.length > 0 ? `
            <div style="margin-left:auto;font-size:11px;color:var(--text-faint);">${entries.length} entr${entries.length===1?'y':'ies'} · ~${estimateTokens(kb)} tokens</div>
          ` : ''}
        </div>

        <!-- Entry Cards -->
        ${entries.length === 0 ? `
          <div style="text-align:center;padding:48px 20px;border:2px dashed var(--border-subtle);border-radius:var(--r-lg);color:var(--text-faint);">
            <div style="font-size:36px;margin-bottom:12px;">📝</div>
            <div style="font-size:14px;font-weight:600;color:var(--text-secondary);margin-bottom:6px;">No entries yet</div>
            <div style="font-size:12.5px;margin-bottom:16px;">Add manual text, paste content, or upload a PDF to build this knowledge base</div>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
              <button class="btn btn-primary btn-sm" onclick="KnowledgePage.showAddEntryModal('manual')">✏️ Write manually</button>
              <button class="btn btn-ghost btn-sm" onclick="document.getElementById('kb-file-input').click()">📄 Upload file</button>
            </div>
          </div>
        ` : `
          <div style="display:flex;flex-direction:column;gap:10px;">
            ${entries.map(entry => entryCard(kb.id, entry)).join('')}
          </div>
        `}
      </div>
    `;
  }

  function entryCard(kbId, entry) {
    const icon = ENTRY_TYPES[entry.type] || '📝';
    const preview = (entry.content || '').slice(0, 180).replace(/\n/g, ' ');
    const wordCount = (entry.content || '').split(/\s+/).filter(Boolean).length;

    return `
      <div style="border:1px solid var(--border-subtle);border-radius:var(--r-md);background:var(--surface-1);overflow:hidden;">
        <div style="padding:10px 14px;display:flex;align-items:center;gap:10px;border-bottom:1px solid var(--border-subtle);background:var(--surface-2);">
          <span style="font-size:16px;">${icon}</span>
          <div style="flex:1;min-width:0;">
            <div style="font-size:12.5px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              ${UI.escapeHTML(entry.title || 'Untitled Entry')}
            </div>
            <div style="font-size:10.5px;color:var(--text-faint);">
              ${entry.type.toUpperCase()} · ${wordCount} words · ${entry.createdAt || 'Just now'}
            </div>
          </div>
          <div style="display:flex;gap:4px;">
            <button class="btn btn-ghost btn-sm" style="padding:2px 8px;font-size:11px;"
                    onclick="KnowledgePage.editEntry('${kbId}','${entry.id}')">Edit</button>
            <button class="btn btn-danger btn-sm" style="padding:2px 8px;font-size:11px;"
                    onclick="KnowledgePage.deleteEntry('${kbId}','${entry.id}')">✕</button>
          </div>
        </div>
        <div style="padding:10px 14px;font-size:12px;color:var(--text-secondary);line-height:1.6;font-family:${entry.type==='manual'?'var(--font-mono)':'inherit'};">
          ${UI.escapeHTML(preview)}${preview.length < (entry.content||'').length ? '…' : ''}
        </div>
        ${entry.tags?.length ? `
          <div style="padding:4px 14px 10px;display:flex;gap:4px;flex-wrap:wrap;">
            ${entry.tags.map(t=>`<span class="badge badge-muted" style="font-size:9.5px;">#${UI.escapeHTML(t)}</span>`).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  function estimateTokens(kb) {
    const total = (kb.entries||[]).reduce((s,e) => s + (e.content||'').length, 0);
    const tokens = Math.round(total / 4);
    return tokens > 1000 ? `~${(tokens/1000).toFixed(1)}k` : `~${tokens}`;
  }

  // ── ANALYSE TAB ──────────────────────────────────────────────────
  function renderAnalyseTab(kb) {
    const state = Store.getState();
    const agents = state.agents.filter(a => a.status === 'active');
    const skills = state.skills;
    const rules  = state.rules.filter(r => r.active);
    const linkedAgentIds = kb.linkedAgents || [];
    const linkedSkillNames = kb.linkedSkills || [];

    return `
      <div style="display:grid;grid-template-columns:1fr 1fr;height:100%;min-height:500px;">

        <!-- LEFT: Input -->
        <div style="border-right:1px solid var(--border-subtle);display:flex;flex-direction:column;">
          <div style="padding:14px 16px;border-bottom:1px solid var(--border-subtle);font-size:12px;font-weight:700;color:var(--text-faint);text-transform:uppercase;letter-spacing:0.8px;flex-shrink:0;">
            📥 Input
          </div>

          <!-- Context selector -->
          <div style="padding:12px 16px;border-bottom:1px solid var(--border-subtle);flex-shrink:0;">
            <div style="font-size:11px;font-weight:600;color:var(--text-muted);margin-bottom:8px;">Analysis Context</div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
              ${agents.length ? agents.slice(0,6).map(a=>`
                <label style="display:flex;align-items:center;gap:5px;font-size:11.5px;cursor:pointer;
                               padding:3px 8px;border-radius:var(--r-sm);border:1px solid var(--border-subtle);
                               background:${linkedAgentIds.includes(a.id)?'rgba(0,186,242,0.12)':'var(--surface-2)'};">
                  <input type="checkbox" data-ctx-agent="${a.id}" ${linkedAgentIds.includes(a.id)?'checked':''}> 🤖 ${UI.escapeHTML(a.name.split(' ')[0])}
                </label>
              `).join('') : `<span style="font-size:11.5px;color:var(--text-faint);">No active agents</span>`}
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:6px;">
              ${skills.slice(0,6).map(s=>`
                <label style="display:flex;align-items:center;gap:5px;font-size:11.5px;cursor:pointer;
                               padding:3px 8px;border-radius:var(--r-sm);border:1px solid var(--border-subtle);
                               background:${linkedSkillNames.includes(s.name)?'rgba(139,92,246,0.12)':'var(--surface-2)'};">
                  <input type="checkbox" data-ctx-skill="${s.name}" ${linkedSkillNames.includes(s.name)?'checked':''}> 🧠 ${UI.escapeHTML(s.name)}
                </label>
              `).join('')}
            </div>
          </div>

          <!-- Analysis task input -->
          <div style="padding:12px 16px;border-bottom:1px solid var(--border-subtle);flex-shrink:0;">
            <label style="font-size:11px;font-weight:600;color:var(--text-muted);display:block;margin-bottom:6px;">
              What do you want to analyse / generate?
            </label>
            <textarea id="kb-analyse-prompt" class="form-textarea" rows="3"
              style="font-size:12.5px;resize:none;"
              placeholder="e.g. Summarise key product decisions, Extract all metrics and KPIs, Generate a PRD from this document, Identify blockers and risks..."></textarea>
          </div>

          <!-- Document drop zone -->
          <div style="padding:12px 16px;flex:1;display:flex;flex-direction:column;">
            <label style="font-size:11px;font-weight:600;color:var(--text-muted);display:block;margin-bottom:8px;">
              Additional Document (optional)
            </label>
            <div id="kb-drop-zone"
                 ondragover="event.preventDefault();this.style.borderColor='var(--cyan)'"
                 ondragleave="this.style.borderColor='var(--border-subtle)'"
                 ondrop="KnowledgePage.handleAnalyseDrop(event)"
                 style="border:2px dashed var(--border-subtle);border-radius:var(--r-md);flex:1;
                        display:flex;flex-direction:column;align-items:center;justify-content:center;
                        gap:8px;cursor:pointer;transition:border-color 0.2s;min-height:100px;"
                 onclick="document.getElementById('kb-analyse-file-input').click()">
              <div id="kb-drop-content">
                <div style="font-size:28px;text-align:center;">📎</div>
                <div style="font-size:12px;color:var(--text-muted);text-align:center;">Drop PDF, Word doc, or text file here<br>or click to browse</div>
              </div>
              <input type="file" id="kb-analyse-file-input" accept=".pdf,.doc,.docx,.txt,.md"
                     style="display:none" onchange="KnowledgePage.handleAnalyseFile(this)">
            </div>

            <!-- OR paste text -->
            <div style="margin-top:10px;">
              <label style="font-size:11px;font-weight:600;color:var(--text-muted);display:block;margin-bottom:6px;">
                Or paste document text directly
              </label>
              <textarea id="kb-analyse-paste" class="form-textarea" rows="4"
                style="font-size:11.5px;font-family:var(--font-mono);resize:none;"
                placeholder="Paste raw text from your document here…"></textarea>
            </div>
          </div>

          <!-- Output format selector -->
          <div style="padding:12px 16px;border-top:1px solid var(--border-subtle);flex-shrink:0;">
            <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
              <div style="font-size:11px;font-weight:600;color:var(--text-muted);">Output format:</div>
              ${['HTML','Markdown','PDF'].map(fmt=>`
                <label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;">
                  <input type="radio" name="kb-output-fmt" value="${fmt}" ${fmt==='HTML'?'checked':''}> ${fmt}
                </label>
              `).join('')}
              <button class="btn btn-primary btn-sm" style="margin-left:auto;"
                      onclick="KnowledgePage.runAnalysis('${kb.id}')">
                ▶ Run Analysis
              </button>
            </div>
          </div>
        </div>

        <!-- RIGHT: Output -->
        <div style="display:flex;flex-direction:column;">
          <div style="padding:14px 16px;border-bottom:1px solid var(--border-subtle);display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
            <div style="font-size:12px;font-weight:700;color:var(--text-faint);text-transform:uppercase;letter-spacing:0.8px;">📤 Output</div>
            <div style="display:flex;gap:6px;" id="kb-output-actions" style="display:none;">
              <button class="btn btn-ghost btn-sm" onclick="KnowledgePage.downloadOutput('html')" style="font-size:11px;">⬇ HTML</button>
              <button class="btn btn-ghost btn-sm" onclick="KnowledgePage.downloadOutput('pdf')" style="font-size:11px;">⬇ PDF</button>
              <button class="btn btn-ghost btn-sm" onclick="KnowledgePage.downloadOutput('md')" style="font-size:11px;">⬇ Markdown</button>
              <button class="btn btn-ghost btn-sm" onclick="KnowledgePage.copyOutput()" style="font-size:11px;">📋 Copy</button>
            </div>
          </div>
          <div id="kb-output-panel" style="flex:1;overflow-y:auto;padding:16px;">
            <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;color:var(--text-faint);text-align:center;gap:10px;">
              <div style="font-size:36px;opacity:0.4;">📤</div>
              <div style="font-size:13px;">Output will appear here after you run the analysis</div>
              <div style="font-size:11.5px;color:var(--text-faint);max-width:280px;line-height:1.6;">
                The AI will apply this KB's knowledge plus your selected agents and skills to process your input
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ── SETTINGS TAB ─────────────────────────────────────────────────
  function renderSettingsTab(kb) {
    const state = Store.getState();
    const agents = state.agents;
    const skills = state.skills;
    const rules  = state.rules;

    return `
      <div style="padding:20px;max-width:640px;">

        <div class="form-group">
          <label class="form-label">Knowledge Base Name *</label>
          <input type="text" class="form-input" id="kb-edit-name" value="${UI.escapeHTML(kb.name)}"
                 placeholder="e.g. PayFi Core Platform">
        </div>

        <div class="form-group">
          <label class="form-label">System / Product Area</label>
          <input type="text" class="form-input" id="kb-edit-system" value="${UI.escapeHTML(kb.system||'')}"
                 placeholder="e.g. UPI Switch, Paytm POS, PhonePe Merchant">
        </div>

        <div class="form-group">
          <label class="form-label">Description</label>
          <textarea class="form-textarea" id="kb-edit-desc" rows="2"
                    placeholder="What does this KB cover?">${UI.escapeHTML(kb.description||'')}</textarea>
        </div>

        <div class="form-group">
          <label class="form-label">Colour tag</label>
          <div style="display:flex;gap:10px;">
            ${['cyan','blue','green','purple','orange','red'].map(c=>`
              <div onclick="KnowledgePage.setColor('${kb.id}','${c}')"
                   style="width:24px;height:24px;border-radius:50%;background:${getAccentColor(c)};cursor:pointer;
                          border:3px solid ${kb.color===c?'white':'transparent'};transition:border 0.15s;"></div>
            `).join('')}
          </div>
        </div>

        <div style="border-top:1px solid var(--border-subtle);padding-top:16px;margin-top:4px;">
          <div style="font-size:12px;font-weight:700;color:var(--text-muted);margin-bottom:12px;text-transform:uppercase;letter-spacing:0.8px;">Linked Resources</div>

          <div class="form-group">
            <label class="form-label">Agents</label>
            <div style="display:flex;flex-wrap:wrap;gap:6px;padding:10px;background:var(--surface-1);border-radius:var(--r-md);border:1px solid var(--border-subtle);">
              ${agents.length ? agents.map(a=>`
                <label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;
                               padding:3px 8px;border-radius:var(--r-sm);border:1px solid var(--border-subtle);
                               background:${(kb.linkedAgents||[]).includes(a.id)?'rgba(0,186,242,0.12)':'var(--surface-2)'};">
                  <input type="checkbox" data-link-agent="${a.id}" ${(kb.linkedAgents||[]).includes(a.id)?'checked':''}> 🤖 ${UI.escapeHTML(a.name)}
                  <span style="font-size:9.5px;color:var(--text-faint);">${a.status}</span>
                </label>
              `).join('') : '<span style="font-size:12px;color:var(--text-faint);">No agents yet</span>'}
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">Skills</label>
            <div style="display:flex;flex-wrap:wrap;gap:6px;padding:10px;background:var(--surface-1);border-radius:var(--r-md);border:1px solid var(--border-subtle);">
              ${skills.length ? skills.map(s=>`
                <label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;
                               padding:3px 8px;border-radius:var(--r-sm);border:1px solid var(--border-subtle);
                               background:${(kb.linkedSkills||[]).includes(s.name)?'rgba(139,92,246,0.12)':'var(--surface-2)'};">
                  <input type="checkbox" data-link-skill="${s.name}" ${(kb.linkedSkills||[]).includes(s.name)?'checked':''}> 🧠 ${UI.escapeHTML(s.name)}
                </label>
              `).join('') : '<span style="font-size:12px;color:var(--text-faint);">No skills yet</span>'}
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">Rules</label>
            <div style="display:flex;flex-wrap:wrap;gap:6px;padding:10px;background:var(--surface-1);border-radius:var(--r-md);border:1px solid var(--border-subtle);">
              ${rules.length ? rules.map(r=>`
                <label style="display:flex;align-items:center;gap:5px;font-size:12px;cursor:pointer;
                               padding:3px 8px;border-radius:var(--r-sm);border:1px solid var(--border-subtle);
                               background:${(kb.linkedRules||[]).includes(r.id)?'rgba(255,184,0,0.1)':'var(--surface-2)'};">
                  <input type="checkbox" data-link-rule="${r.id}" ${(kb.linkedRules||[]).includes(r.id)?'checked':''}> ⚡ ${UI.escapeHTML(r.name)}
                </label>
              `).join('') : '<span style="font-size:12px;color:var(--text-faint);">No rules yet</span>'}
            </div>
          </div>
        </div>

        <div style="display:flex;gap:10px;margin-top:8px;">
          <button class="btn btn-primary" onclick="KnowledgePage.saveSettings('${kb.id}')">✓ Save Settings</button>
          <button class="btn btn-ghost" onclick="KnowledgePage.downloadKB('${kb.id}')">⬇ Download KB</button>
        </div>
      </div>
    `;
  }

  // ── CRUD ─────────────────────────────────────────────────────────
  function createKB() {
    UI.openModal('kb-new-modal');
  }

  function saveNewKB() {
    const name = document.getElementById('kbn-name')?.value.trim();
    if (!name) { UI.toast('KB name is required', 'error'); return; }
    const kb = {
      id:          newKBId(),
      name,
      system:      document.getElementById('kbn-system')?.value.trim() || '',
      description: document.getElementById('kbn-desc')?.value.trim() || '',
      color:       document.querySelector('[data-color-pick].selected')?.dataset?.colorPick || 'cyan',
      entries:     [],
      linkedAgents: [],
      linkedSkills: [],
      linkedRules:  [],
      createdAt:   new Date().toLocaleDateString(),
    };
    Store.getState().knowledgeBases.push(kb);
    Store.getState().unsyncedChanges++;
    UI.closeModal('kb-new-modal');
    activeKBId = kb.id;
    activeTab  = 'entries';
    UI.toast(`"${kb.name}" created`, 'success');
    init();
  }

  function openKB(id) {
    activeKBId = id;
    activeTab  = 'entries';
    renderKBList();
    renderKBEditor();
  }

  function switchTab(tab) {
    activeTab = tab;
    renderKBEditor();
  }

  function confirmDeleteKB(id) {
    const kb = kbById(id);
    UI.confirm(`Delete "${kb?.name}"? All entries will be lost.`, () => {
      Store.getState().knowledgeBases = Store.getState().knowledgeBases.filter(k => k.id !== id);
      if (activeKBId === id) activeKBId = null;
      UI.toast('Knowledge base deleted', 'info');
      init();
    });
  }

  function setColor(kbId, color) {
    const kb = kbById(kbId);
    if (kb) { kb.color = color; renderKBEditor(); }
  }

  function startInlineRename() {
    const kb = kbById(activeKBId);
    if (!kb) return;
    const el = document.getElementById('kb-name-display');
    if (!el) return;
    el.innerHTML = `<input type="text" class="form-input" id="kb-inline-rename"
      value="${UI.escapeHTML(kb.name)}" style="font-size:15px;font-weight:700;padding:2px 8px;"
      onblur="KnowledgePage.finishRename()" onkeydown="if(event.key==='Enter')this.blur()">`;
    document.getElementById('kb-inline-rename')?.focus();
  }

  function finishRename() {
    const kb = kbById(activeKBId);
    const inp = document.getElementById('kb-inline-rename');
    if (kb && inp) {
      const newName = inp.value.trim() || kb.name;
      kb.name = newName;
      renderKBList();
      renderKBEditor();
    }
  }

  // ── ENTRY CRUD ───────────────────────────────────────────────────
  function showAddEntryModal(type) {
    const modal = document.getElementById('kb-entry-modal');
    if (!modal) return;
    const inner = document.getElementById('kb-entry-modal-inner');
    inner.innerHTML = buildEntryForm(null, type);
    modal.classList.add('open');
  }

  function editEntry(kbId, entryId) {
    const kb = kbById(kbId);
    const entry = (kb?.entries || []).find(e => e.id === entryId);
    if (!entry) return;
    const modal = document.getElementById('kb-entry-modal');
    const inner = document.getElementById('kb-entry-modal-inner');
    inner.innerHTML = buildEntryForm(entry, entry.type);
    inner.querySelector('[data-editing-entry]')?.setAttribute('data-editing-entry', entryId);
    modal.classList.add('open');
  }

  function buildEntryForm(entry, type) {
    const isEdit = !!entry;
    return `
      <div class="modal-header">
        <div class="modal-title">${isEdit ? 'Edit Entry' : 'Add Entry'} — ${type === 'manual' ? '✏️ Manual Text' : '📋 Paste Content'}</div>
        <button class="modal-close" onclick="KnowledgePage.closeEntryModal()">✕</button>
      </div>
      <div data-editing-entry="${isEdit ? entry.id : ''}">
        <div class="form-group">
          <label class="form-label">Title *</label>
          <input type="text" class="form-input" id="ke-title" placeholder="e.g. UPI Success Rate Benchmarks"
                 value="${UI.escapeHTML(entry?.title || '')}">
        </div>
        <div class="form-group">
          <label class="form-label">Content *</label>
          <textarea class="form-textarea" id="ke-content" rows="12"
            style="font-family:${type==='manual'?'var(--font-mono)':'inherit'};font-size:12.5px;resize:vertical;"
            placeholder="${type==='manual'
              ? '# Section Title\n\nWrite structured knowledge here.\n\nKey facts:\n- Fact 1\n- Fact 2'
              : 'Paste your document content here…'
            }">${UI.escapeHTML(entry?.content || '')}</textarea>
        </div>
        <div class="form-group">
          <label class="form-label">Tags <span style="color:var(--text-faint)">(comma-separated)</span></label>
          <input type="text" class="form-input" id="ke-tags" placeholder="payments, upi, metrics"
                 value="${UI.escapeHTML((entry?.tags||[]).join(', '))}">
        </div>
        <input type="hidden" id="ke-type" value="${type}">
      </div>
      <div class="modal-footer">
        <button class="btn btn-ghost" onclick="KnowledgePage.closeEntryModal()">Cancel</button>
        <button class="btn btn-primary" onclick="KnowledgePage.saveEntry('${isEdit ? entry.id : ''}')">
          ${isEdit ? '✓ Update Entry' : '✓ Add Entry'}
        </button>
      </div>
    `;
  }

  function closeEntryModal() {
    document.getElementById('kb-entry-modal')?.classList.remove('open');
  }

  function saveEntry(editingId) {
    const title   = document.getElementById('ke-title')?.value.trim();
    const content = document.getElementById('ke-content')?.value.trim();
    const type    = document.getElementById('ke-type')?.value || 'manual';
    const tagsRaw = document.getElementById('ke-tags')?.value || '';
    if (!title || !content) { UI.toast('Title and content are required', 'error'); return; }

    const kb = kbById(activeKBId);
    if (!kb) return;
    kb.entries = kb.entries || [];
    const tags = tagsRaw.split(',').map(t=>t.trim()).filter(Boolean);

    if (editingId) {
      const idx = kb.entries.findIndex(e => e.id === editingId);
      if (idx >= 0) {
        kb.entries[idx] = { ...kb.entries[idx], title, content, tags, updatedAt: new Date().toLocaleTimeString() };
        UI.toast('Entry updated', 'success');
      }
    } else {
      kb.entries.push({ id: newEntryId(), title, content, type, tags, createdAt: new Date().toLocaleDateString() });
      UI.toast(`Entry added to "${kb.name}"`, 'success');
    }
    Store.getState().unsyncedChanges++;
    closeEntryModal();
    activeTab = 'entries';
    renderKBEditor();
    renderKBList();
  }

  function deleteEntry(kbId, entryId) {
    const kb = kbById(kbId);
    if (!kb) return;
    UI.confirm('Delete this entry?', () => {
      kb.entries = kb.entries.filter(e => e.id !== entryId);
      UI.toast('Entry deleted', 'info');
      renderKBEditor();
      renderKBList();
    });
  }

  function handleFileUpload(input) {
    const file = input.files[0];
    if (!file) return;
    const kb = kbById(activeKBId);
    if (!kb) return;
    readFileAsText(file, (text, filename) => {
      kb.entries = kb.entries || [];
      kb.entries.push({
        id:        newEntryId(),
        title:     filename,
        content:   text,
        type:      file.name.endsWith('.pdf') ? 'pdf' : 'doc',
        tags:      [],
        createdAt: new Date().toLocaleDateString(),
        sourceFile: filename
      });
      Store.getState().unsyncedChanges++;
      UI.toast(`"${filename}" ingested into "${kb.name}"`, 'success');
      renderKBEditor();
      renderKBList();
    });
    input.value = '';
  }

  function readFileAsText(file, cb) {
    if (file.type === 'application/pdf' || file.name.endsWith('.pdf')) {
      // For PDFs, extract what we can as text
      const reader = new FileReader();
      reader.onload = e => {
        const arr = new Uint8Array(e.target.result);
        let text = '';
        // Simple PDF text extraction: pull ASCII strings from binary
        for (let i = 0; i < arr.length - 1; i++) {
          const c = arr[i];
          if (c >= 32 && c <= 126) text += String.fromCharCode(c);
          else if (c === 10 || c === 13) text += '\n';
        }
        // Clean up: remove non-printable runs, collapse whitespace
        text = text.replace(/[^\x20-\x7E\n]/g, ' ').replace(/ {4,}/g, '   ').replace(/\n{4,}/g, '\n\n');
        // If extraction is too poor, give a placeholder
        if (text.replace(/\s/g,'').length < 50) {
          text = `[PDF: ${file.name}]\n\nThis PDF could not be fully extracted in the browser. Please copy-paste the text content manually using the "Paste Content" entry type for best results.`;
        }
        cb(text.trim(), file.name);
      };
      reader.readAsArrayBuffer(file);
    } else {
      const reader = new FileReader();
      reader.onload = e => cb(e.target.result, file.name);
      reader.readAsText(file);
    }
  }

  // ── SETTINGS SAVE ────────────────────────────────────────────────
  function saveSettings(kbId) {
    const kb = kbById(kbId);
    if (!kb) return;

    kb.name        = document.getElementById('kb-edit-name')?.value.trim() || kb.name;
    kb.system      = document.getElementById('kb-edit-system')?.value.trim() || '';
    kb.description = document.getElementById('kb-edit-desc')?.value.trim() || '';

    // Linked agents
    kb.linkedAgents = [...document.querySelectorAll('[data-link-agent]:checked')].map(el => el.dataset.linkAgent);
    // Linked skills
    kb.linkedSkills = [...document.querySelectorAll('[data-link-skill]:checked')].map(el => el.dataset.linkSkill);
    // Linked rules
    kb.linkedRules  = [...document.querySelectorAll('[data-link-rule]:checked')].map(el => el.dataset.linkRule);

    Store.getState().unsyncedChanges++;
    UI.toast('Settings saved', 'success');
    renderKBList();
    renderKBEditor();
  }

  // ── DOWNLOAD KB ──────────────────────────────────────────────────
  function downloadKB(kbId) {
    const kb = kbById(kbId);
    if (!kb) return;

    const lines = [
      `# Knowledge Base: ${kb.name}`,
      `> **System:** ${kb.system || 'N/A'}  `,
      `> **Created:** ${kb.createdAt || '—'}  `,
      `> **Entries:** ${(kb.entries||[]).length}  `,
      `> **Linked agents:** ${(kb.linkedAgents||[]).join(', ') || 'None'}  `,
      `> **Linked skills:** ${(kb.linkedSkills||[]).join(', ') || 'None'}  `,
      '',
      kb.description ? `## Overview\n\n${kb.description}\n` : '',
      '---',
      '',
      ...(kb.entries||[]).flatMap(e => [
        `## ${e.title}`,
        `*Type: ${e.type.toUpperCase()} · Added: ${e.createdAt || '—'}*`,
        e.tags?.length ? `*Tags: ${e.tags.map(t=>'#'+t).join(' ')}*` : '',
        '',
        e.content,
        '',
        '---',
        ''
      ])
    ];

    const md = lines.join('\n');
    Store._triggerDownload(md, `kb-${kb.name.toLowerCase().replace(/\s+/g,'-')}.md`, 'text/markdown');
    UI.toast(`Downloaded "${kb.name}" as Markdown`, 'success');
  }

  // ── ANALYSIS ENGINE ──────────────────────────────────────────────
  function handleAnalyseDrop(e) {
    e.preventDefault();
    document.getElementById('kb-drop-zone').style.borderColor = 'var(--border-subtle)';
    const file = e.dataTransfer.files[0];
    if (!file) return;
    setAnalyseFile(file);
  }

  function handleAnalyseFile(input) {
    const file = input.files[0];
    if (!file) return;
    setAnalyseFile(file);
  }

  function setAnalyseFile(file) {
    analyseFile = file;
    const dropContent = document.getElementById('kb-drop-content');
    if (dropContent) {
      dropContent.innerHTML = `
        <div style="font-size:20px;text-align:center;">📄</div>
        <div style="font-size:12px;color:var(--cyan);font-weight:600;text-align:center;">${UI.escapeHTML(file.name)}</div>
        <div style="font-size:10.5px;color:var(--text-faint);text-align:center;">${(file.size/1024).toFixed(1)} KB · Click to change</div>
      `;
    }
  }

  function runAnalysis(kbId) {
    if (analyseRunning) return;
    const kb = kbById(kbId);
    if (!kb) return;

    const prompt = document.getElementById('kb-analyse-prompt')?.value.trim();
    if (!prompt) { UI.toast('Enter what you want to analyse', 'error'); return; }

    const pastedText = document.getElementById('kb-analyse-paste')?.value.trim() || '';
    const outputFmt  = document.querySelector('[name="kb-output-fmt"]:checked')?.value || 'HTML';

    // Collect selected context
    const ctxAgentIds  = [...document.querySelectorAll('[data-ctx-agent]:checked')].map(el=>el.dataset.ctxAgent);
    const ctxSkillNames = [...document.querySelectorAll('[data-ctx-skill]:checked')].map(el=>el.dataset.ctxSkill);

    const state = Store.getState();
    const agents = ctxAgentIds.map(id => state.agents.find(a=>a.id===id)).filter(Boolean);
    const skills = ctxSkillNames.map(n => state.skills.find(s=>s.name===n)).filter(Boolean);

    // Build KB context string
    const kbContext = (kb.entries||[]).map(e => `### ${e.title}\n${e.content}`).join('\n\n---\n\n');
    const agentContext = agents.map(a => `**Agent: ${a.name}**\n${a.system_prompt || a.description}`).join('\n\n');
    const skillContext = skills.map(s => `**Skill: ${s.name}**\n${s.content || s.description}`).join('\n\n');

    // Show loading state
    analyseRunning = true;
    const outputEl = document.getElementById('kb-output-panel');
    if (outputEl) {
      outputEl.innerHTML = `
        <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:200px;gap:16px;">
          <div style="width:36px;height:36px;border-radius:50%;border:3px solid var(--surface-4);border-top-color:var(--cyan);animation:spin 0.8s linear infinite;"></div>
          <div style="font-size:13px;color:var(--text-muted);">Running analysis with ${(kb.entries||[]).length} KB entries…</div>
          <div style="font-size:11.5px;color:var(--text-faint);">Applying ${agents.length} agent${agents.length!==1?'s':''} + ${skills.length} skill${skills.length!==1?'s':''}…</div>
        </div>
      `;
    }

    // If a file was dropped, read it first, then run
    if (analyseFile) {
      readFileAsText(analyseFile, (fileText) => {
        _doAnalysis(kb, prompt, kbContext, agentContext, skillContext, pastedText + '\n\n' + fileText, outputFmt);
      });
    } else {
      _doAnalysis(kb, prompt, kbContext, agentContext, skillContext, pastedText, outputFmt);
    }
  }

  function _doAnalysis(kb, prompt, kbContext, agentContext, skillContext, docText, outputFmt) {
    // Build full system prompt
    const systemPrompt = [
      `You are a Product Management AI assistant with access to a structured knowledge base.`,
      ``,
      `## Knowledge Base: ${kb.name}`,
      kb.description ? `> ${kb.description}` : '',
      ``,
      kbContext ? `## KB Entries\n\n${kbContext}` : '',
      agentContext ? `## Agent Context\n\n${agentContext}` : '',
      skillContext ? `## Skill Guidelines\n\n${skillContext}` : '',
      docText ? `## Input Document\n\n${docText.slice(0, 8000)}` : ''
    ].filter(Boolean).join('\n');

    const userMsg = outputFmt === 'HTML'
      ? `${prompt}\n\nRespond with a complete, well-structured HTML document (with <html>, <head>, <body>, inline CSS for professional styling). Use tables, headings, and lists where appropriate. Make it look professional, like a PM deliverable.`
      : outputFmt === 'PDF'
        ? `${prompt}\n\nRespond in clean Markdown format optimised for PDF conversion. Use proper headings (##), bullet points, tables, and clear sections.`
        : `${prompt}\n\nRespond in clean Markdown format with proper headings, bullet points, tables, and structured sections.`;

    // Call Claude API
    fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'claude-sonnet-4-20250514',
        max_tokens: 4096,
        system: systemPrompt.slice(0, 10000),
        messages: [{ role: 'user', content: userMsg }]
      })
    })
    .then(r => r.json())
    .then(data => {
      analyseRunning = false;
      const text = data?.content?.[0]?.text || '';
      if (!text) {
        showAnalyseError('No response from AI. Check your connection or try again.');
        return;
      }
      showAnalyseOutput(text, outputFmt, kb.name, prompt);
      // Log to run history
      Store.addRunLog({ workflow: `KB Analysis: ${kb.name}`, agent: 'Claude AI', status: 'success', duration: '—', tokens: Math.round(text.length/3) });
    })
    .catch(err => {
      analyseRunning = false;
      // Fallback: generate a structured mock output so the UI still works offline
      showAnalyseOutput(_buildFallbackOutput(kb, prompt, outputFmt), outputFmt, kb.name, prompt);
    });
  }

  function _buildFallbackOutput(kb, prompt, fmt) {
    const entries = (kb.entries||[]);
    const entryList = entries.slice(0,3).map(e => `- **${e.title}**: ${(e.content||'').slice(0,120)}…`).join('\n');
    const md = `# Analysis: ${prompt}\n\n**Knowledge Base:** ${kb.name}\n**System:** ${kb.system||'N/A'}\n\n---\n\n## Summary\n\nThis analysis is based on ${entries.length} KB entries for the "${kb.name}" knowledge base.\n\n## Key Entries Reviewed\n\n${entryList || 'No entries yet — add entries to the KB to get AI-driven analysis.'}\n\n## Findings\n\n> This is a sample output. Connect to the internet and add your Anthropic API key to the PMHQ backend to get real AI-generated analysis.\n\n## Recommendations\n\n1. Add structured entries to your knowledge base\n2. Link relevant agents and skills in the Settings tab\n3. Drop in a PDF or paste document text in the Input section\n`;

    if (fmt === 'HTML') {
      return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Analysis — ${kb.name}</title>
      <style>body{font-family:system-ui,sans-serif;max-width:780px;margin:40px auto;padding:0 24px;color:#1a1a2e;line-height:1.7}
      h1{color:#0056b3;border-bottom:2px solid #0056b3;padding-bottom:8px}h2{color:#333;margin-top:28px}
      blockquote{border-left:4px solid #0056b3;padding:8px 16px;background:#f0f4ff;border-radius:0 6px 6px 0;color:#444}
      table{width:100%;border-collapse:collapse}th,td{border:1px solid #ddd;padding:8px 12px;text-align:left}
      th{background:#f5f5f5}ul{padding-left:20px}li{margin-bottom:4px}</style></head>
      <body>${md.replace(/^# (.+)$/m,'<h1>$1</h1>').replace(/^## (.+)$/gm,'<h2>$1</h2>').replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/^- (.+)$/gm,'<li>$1</li>').replace(/^> (.+)$/gm,'<blockquote>$1</blockquote>').replace(/\n\n/g,'<br><br>')}</body></html>`;
    }
    return md;
  }

  function showAnalyseOutput(text, fmt, kbName, prompt) {
    const outputEl = document.getElementById('kb-output-panel');
    const actionsEl = document.getElementById('kb-output-actions');
    if (!outputEl) return;

    // Store for download
    window._pmhqLastOutput = { text, fmt, kbName, prompt };

    if (fmt === 'HTML' && (text.includes('<html') || text.includes('<body') || text.includes('<div'))) {
      // Render HTML in sandboxed iframe
      outputEl.innerHTML = `
        <div style="margin-bottom:10px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="badge badge-green" style="font-size:10.5px;">✓ Analysis complete</span>
          <span style="font-size:11px;color:var(--text-faint);">${kbName} · HTML output</span>
        </div>
        <iframe id="kb-output-iframe" sandbox="allow-same-origin"
                style="width:100%;height:calc(100% - 50px);border:1px solid var(--border-subtle);border-radius:var(--r-md);background:white;min-height:400px;"></iframe>
      `;
      const iframe = document.getElementById('kb-output-iframe');
      if (iframe) {
        iframe.contentDocument.open();
        iframe.contentDocument.write(text);
        iframe.contentDocument.close();
      }
    } else {
      // Render Markdown-style as styled div
      const html = markdownToHtml(text);
      outputEl.innerHTML = `
        <div style="margin-bottom:12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="badge badge-green" style="font-size:10.5px;">✓ Analysis complete</span>
          <span style="font-size:11px;color:var(--text-faint);">${UI.escapeHTML(kbName)} · ${fmt} output</span>
        </div>
        <div class="kb-md-output" style="font-size:13px;line-height:1.8;color:var(--text-secondary);">${html}</div>
      `;
    }

    // Show action buttons
    if (actionsEl) actionsEl.style.display = 'flex';
  }

  function showAnalyseError(msg) {
    const outputEl = document.getElementById('kb-output-panel');
    if (outputEl) {
      outputEl.innerHTML = `<div class="callout callout-warning"><div class="callout-title">⚠ Analysis failed</div><p>${UI.escapeHTML(msg)}</p></div>`;
    }
  }

  function markdownToHtml(md) {
    return md
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
      .replace(/^# (.+)$/gm,'<h1 style="font-size:18px;font-weight:800;color:var(--text-primary);margin:16px 0 8px;border-bottom:1px solid var(--border-subtle);padding-bottom:6px;">$1</h1>')
      .replace(/^## (.+)$/gm,'<h2 style="font-size:15px;font-weight:700;color:var(--text-primary);margin:14px 0 6px;">$1</h2>')
      .replace(/^### (.+)$/gm,'<h3 style="font-size:13px;font-weight:700;color:var(--cyan);margin:10px 0 4px;">$1</h3>')
      .replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>')
      .replace(/\*(.+?)\*/g,'<em>$1</em>')
      .replace(/`(.+?)`/g,'<code style="background:var(--surface-3);padding:1px 5px;border-radius:3px;font-size:11.5px;font-family:var(--font-mono);">$1</code>')
      .replace(/^&gt; (.+)$/gm,'<blockquote style="border-left:3px solid var(--cyan);padding:6px 12px;background:var(--surface-2);margin:8px 0;border-radius:0 4px 4px 0;">$1</blockquote>')
      .replace(/^- (.+)$/gm,'<li style="margin-bottom:4px;">$1</li>')
      .replace(/^(\d+)\. (.+)$/gm,'<li style="margin-bottom:4px;"><strong>$1.</strong> $2</li>')
      .replace(/(<li.*<\/li>)/gs, '<ul style="padding-left:20px;margin:8px 0;">$1</ul>')
      .replace(/^---$/gm,'<hr style="border:none;border-top:1px solid var(--border-subtle);margin:16px 0;">')
      .replace(/\n\n/g,'<br><br>');
  }

  // ── DOWNLOAD OUTPUT ──────────────────────────────────────────────
  function downloadOutput(fmt) {
    const out = window._pmhqLastOutput;
    if (!out) { UI.toast('Run an analysis first', 'warning'); return; }
    const safeName = (out.kbName||'analysis').toLowerCase().replace(/\s+/g,'-');

    if (fmt === 'html') {
      const content = out.fmt === 'HTML' ? out.text : `<!DOCTYPE html><html><head><meta charset="utf-8">
        <title>${UI.escapeHTML(out.kbName)}</title>
        <style>body{font-family:system-ui,sans-serif;max-width:780px;margin:40px auto;padding:0 24px;line-height:1.7;color:#1a1a2e;}
        h1{border-bottom:2px solid #0056b3;padding-bottom:8px;color:#0056b3;}h2{color:#333;}
        code{background:#f0f0f0;padding:1px 5px;border-radius:3px;}blockquote{border-left:4px solid #0056b3;padding:8px 16px;background:#f0f4ff;}</style>
        </head><body>${markdownToHtml(out.text)}</body></html>`;
      Store._triggerDownload(content, `${safeName}-analysis.html`, 'text/html');

    } else if (fmt === 'pdf') {
      // Build printable HTML and open print dialog
      const printHtml = `<!DOCTYPE html><html><head><meta charset="utf-8">
        <title>${out.kbName} — Analysis</title>
        <style>body{font-family:Georgia,serif;max-width:700px;margin:40px auto;color:#111;line-height:1.8;}
        h1{font-size:22px;border-bottom:2px solid #333;padding-bottom:6px;}
        h2{font-size:17px;margin-top:24px;color:#0056b3;}h3{font-size:14px;color:#555;}
        blockquote{border-left:4px solid #0056b3;padding:8px 16px;background:#f0f4ff;margin:10px 0;}
        code{background:#f0f0f0;padding:1px 5px;font-size:12px;border-radius:3px;}
        @media print{body{margin:0;max-width:100%;}}</style>
        </head><body>${out.fmt==='HTML' ? out.text : markdownToHtml(out.text)}</body></html>`;
      const win = window.open('', '_blank');
      win.document.write(printHtml);
      win.document.close();
      setTimeout(() => win.print(), 500);
      UI.toast('Print dialog opened — choose "Save as PDF"', 'info', 4000);

    } else {
      // Markdown
      const mdText = out.fmt === 'HTML' ? `# ${out.kbName} Analysis\n\n${out.prompt}\n\n---\n\n${out.text}` : out.text;
      Store._triggerDownload(mdText, `${safeName}-analysis.md`, 'text/markdown');
    }
    UI.toast(`Downloading ${fmt.toUpperCase()} output`, 'success');
  }

  function copyOutput() {
    const out = window._pmhqLastOutput;
    if (!out) return;
    navigator.clipboard?.writeText(out.text).then(() => UI.toast('Output copied to clipboard', 'success'));
  }

  // ── MAIN INIT ────────────────────────────────────────────────────
  function init() {
    const el = document.getElementById('page-knowledge');
    if (!el) return;

    const { knowledgeBases } = Store.getState();

    // Auto-select first KB if none selected
    if (!activeKBId && knowledgeBases.length > 0) activeKBId = knowledgeBases[0].id;

    el.innerHTML = `
      <!-- Page layout: 2-column split -->
      <div style="display:flex;height:100%;overflow:hidden;">

        <!-- LEFT COLUMN: KB List -->
        <div id="kb-list-panel" style="width:240px;flex-shrink:0;border-right:1px solid var(--border-subtle);
                                        display:flex;flex-direction:column;overflow:hidden;background:var(--surface-1);">
        </div>

        <!-- RIGHT COLUMN: KB Editor -->
        <div id="kb-editor-panel" style="flex:1;min-width:0;display:flex;flex-direction:column;overflow:hidden;">
        </div>
      </div>

      <!-- Modals -->

      <!-- New KB Modal -->
      <div class="modal-overlay" id="kb-new-modal" onclick="UI.closeModalOnOutsideClick(event)">
        <div class="modal" style="max-width:480px;">
          <div class="modal-header">
            <div class="modal-title">📚 New Knowledge Base</div>
            <button class="modal-close" onclick="UI.closeModal('kb-new-modal')">✕</button>
          </div>
          <div class="callout callout-info" style="margin-bottom:14px;">
            <div class="callout-title">💡 One KB per system</div>
            <p>Create a separate KB for each product area, platform, or domain. You can have as many KBs as you need.</p>
          </div>
          <div class="form-group">
            <label class="form-label">Knowledge Base Name *</label>
            <input type="text" class="form-input" id="kbn-name" placeholder="e.g. UPI Switch, Paytm POS, PhonePe Merchant">
          </div>
          <div class="form-group">
            <label class="form-label">System / Product Area</label>
            <input type="text" class="form-input" id="kbn-system" placeholder="e.g. Payment Aggregator, EDC Terminal">
          </div>
          <div class="form-group">
            <label class="form-label">Description <span style="color:var(--text-faint)">(optional)</span></label>
            <textarea class="form-textarea" id="kbn-desc" rows="2" placeholder="What does this KB cover?"></textarea>
          </div>
          <div class="form-group">
            <label class="form-label">Colour</label>
            <div style="display:flex;gap:10px;">
              ${['cyan','blue','green','purple','orange','red'].map((c,i)=>`
                <div data-color-pick="${c}" onclick="document.querySelectorAll('[data-color-pick]').forEach(el=>el.classList.remove('selected'));this.classList.add('selected')"
                     class="${i===0?'selected':''}"
                     style="width:22px;height:22px;border-radius:50%;background:${getAccentColor(c)};cursor:pointer;
                            border:3px solid ${i===0?'white':'transparent'};transition:border 0.15s;"></div>
              `).join('')}
            </div>
          </div>
          <div class="modal-footer">
            <button class="btn btn-ghost" onclick="UI.closeModal('kb-new-modal')">Cancel</button>
            <button class="btn btn-primary" onclick="KnowledgePage.saveNewKB()">✓ Create KB</button>
          </div>
        </div>
      </div>

      <!-- Entry Editor Modal -->
      <div class="modal-overlay" id="kb-entry-modal" onclick="if(event.target===this)KnowledgePage.closeEntryModal()">
        <div class="modal" id="kb-entry-modal-inner" style="max-width:680px;max-height:90vh;overflow-y:auto;"></div>
      </div>

      <!-- Markdown output styles -->
      <style>
        .kb-md-output ul { padding-left: 20px; margin: 8px 0; }
        .kb-md-output li { margin-bottom: 4px; }
        .kb-md-output h1, .kb-md-output h2, .kb-md-output h3 { margin-top: 16px; }
      </style>
    `;

    renderKBList();
    renderKBEditor();
  }

  return {
    init, createKB, saveNewKB, openKB, switchTab, confirmDeleteKB,
    setColor, startInlineRename, finishRename,
    showAddEntryModal, closeEntryModal, saveEntry, editEntry, deleteEntry,
    handleFileUpload, handleAnalyseDrop, handleAnalyseFile,
    saveSettings, downloadKB, runAnalysis, downloadOutput, copyOutput
  };
})();
window.KnowledgePage = KnowledgePage;
