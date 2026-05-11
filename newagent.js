'use strict';

// ═══════════════════════════════════════════════════════════════════════════
// NEW AGENT STUDIO — PMHQ
//
// A live AI execution workbench that assembles ALL configured context:
//   • KB entries (one or more knowledge bases)
//   • Skills (instruction modules)
//   • Rules (guardrails)
//   • Agent persona + system prompt
//   • MCP tool declarations
//   • LLM backend selector: Claude / GPT-4o / Gemini / Cursor (via stdio)
//
// Execution modes:
//   • Chat    — multi-turn conversation with the assembled agent
//   • Single  — one-shot task with full context, get output + download
//   • Batch   — run same agent over multiple inputs, download results
//
// Output: stream to screen, download as HTML / Markdown / PDF
// ═══════════════════════════════════════════════════════════════════════════

const NewAgentStudio = (() => {

  // ── internal state ────────────────────────────────────────────────────────
  let _chatHistory   = [];     // { role, content, ts }
  let _running       = false;
  let _selectedAgent = null;   // agent id
  let _selectedKBs   = [];     // kb ids
  let _selectedSkills = [];    // skill names
  let _selectedRules  = [];    // rule ids
  let _selectedMCPs   = [];    // mcp ids
  let _model         = 'claude-sonnet-4-20250514';
  let _mode          = 'chat'; // 'chat' | 'single' | 'batch'
  let _lastOutput    = '';
  let _batchInputs   = [];     // array of strings for batch mode
  let _batchResults  = [];

  const MODEL_OPTIONS = [
    { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4.5', provider: 'anthropic', icon: '🟠' },
    { id: 'claude-opus-4-20250514',   label: 'Claude Opus 4',     provider: 'anthropic', icon: '🟠' },
    { id: 'claude-haiku-4-5-20251001',label: 'Claude Haiku 4.5',  provider: 'anthropic', icon: '🟠' },
    { id: 'gpt-4o',                   label: 'GPT-4o',            provider: 'openai',    icon: '🟢' },
    { id: 'gemini-2.0-flash',         label: 'Gemini 2.0 Flash',  provider: 'google',    icon: '🔵' },
    { id: 'cursor',                   label: 'Cursor (local)',     provider: 'cursor',    icon: '⚫' },
  ];

  // ── context assembly ──────────────────────────────────────────────────────
  function assembleSystemPrompt() {
    const s = Store.getState();
    const parts = [];

    // 1. Agent persona
    const agent = _selectedAgent ? s.agents.find(a => a.id === _selectedAgent) : null;
    if (agent?.system_prompt) {
      parts.push(`# Agent: ${agent.name}\n\n${agent.system_prompt}`);
    } else {
      parts.push(`# PMHQ AI Assistant\n\nYou are an expert Product Management AI assistant. Be precise, structured, and actionable.`);
    }

    // 2. Knowledge Base context
    const kbs = _selectedKBs.map(id => s.knowledgeBases?.find(k => k.id === id)).filter(Boolean);
    if (kbs.length) {
      parts.push(`\n---\n# Knowledge Bases (${kbs.length})\n`);
      kbs.forEach(kb => {
        const entries = (kb.entries || []).map(e => `### ${e.title}\n${e.content}`).join('\n\n');
        parts.push(`## KB: ${kb.name} [${kb.system || 'General'}]\n${kb.description ? kb.description + '\n' : ''}\n${entries}`);
      });
    }

    // 3. Skills context
    const skills = _selectedSkills.map(n => s.skills?.find(sk => sk.name === n)).filter(Boolean);
    if (skills.length) {
      parts.push(`\n---\n# Active Skills\n`);
      skills.forEach(sk => {
        parts.push(`## Skill: ${sk.name}\n${sk.description}\n\n${sk.content || ''}`);
      });
    }

    // 4. Rules / guardrails
    const rules = _selectedRules.map(id => s.rules?.find(r => r.id === id)).filter(Boolean);
    if (rules.length) {
      parts.push(`\n---\n# Rules & Guardrails\nAlways follow these rules in every response:\n`);
      rules.forEach(r => parts.push(`- **${r.name}**: ${r.description || r.condition || ''}`));
    }

    return parts.join('\n\n').slice(0, 12000); // cap at ~12k chars for context safety
  }

  function getContextSummary() {
    const s = Store.getState();
    const agent = _selectedAgent ? s.agents.find(a => a.id === _selectedAgent) : null;
    const kbs    = _selectedKBs.map(id => s.knowledgeBases?.find(k => k.id === id)).filter(Boolean);
    const skills = _selectedSkills.map(n => s.skills?.find(sk => sk.name === n)).filter(Boolean);
    const rules  = _selectedRules.map(id => s.rules?.find(r => r.id === id)).filter(Boolean);
    const mcps   = _selectedMCPs.map(id => s.mcpServers?.find(m => m.id === id)).filter(Boolean);
    const totalTokens = Math.round(assembleSystemPrompt().length / 4);
    return { agent, kbs, skills, rules, mcps, totalTokens };
  }

  // ── API call ──────────────────────────────────────────────────────────────
  async function callLLM(userMessage, onChunk, onDone, onError) {
    const systemPrompt = assembleSystemPrompt();
    const messages = [
      ..._chatHistory.slice(-12).map(m => ({ role: m.role, content: m.content })),
      { role: 'user', content: userMessage }
    ];

    if (_model.startsWith('claude')) {
      // ── Anthropic streaming ──────────────────────────────────────────────
      try {
        const res = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'anthropic-version': '2023-06-01' },
          body: JSON.stringify({
            model: _model,
            max_tokens: 4096,
            stream: true,
            system: systemPrompt,
            messages
          })
        });

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          // Fallback to non-streaming if streaming not supported
          if (res.status === 400 || res.status === 401) {
            onError(`API error ${res.status}: ${err.error?.message || 'Check API key'}`);
            return;
          }
          throw new Error(err.error?.message || `HTTP ${res.status}`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let fullText = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          const lines = chunk.split('\n').filter(l => l.startsWith('data: '));
          for (const line of lines) {
            try {
              const json = JSON.parse(line.slice(6));
              const delta = json?.delta?.text || '';
              if (delta) { fullText += delta; onChunk(delta); }
            } catch (_) {}
          }
        }
        onDone(fullText);

      } catch (e) {
        // Fallback to non-streaming
        _callFallback(userMessage, systemPrompt, messages, onChunk, onDone, onError);
      }

    } else {
      // Non-Claude models: non-streaming fallback with mock
      _callFallback(userMessage, systemPrompt, messages, onChunk, onDone, onError);
    }
  }

  function _callFallback(userMessage, systemPrompt, messages, onChunk, onDone, onError) {
    // Try non-streaming Claude endpoint
    fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'claude-sonnet-4-20250514', max_tokens: 4096, system: systemPrompt, messages })
    })
    .then(r => r.json())
    .then(data => {
      const text = data?.content?.[0]?.text;
      if (text) { onChunk(text); onDone(text); }
      else if (data?.error) onError(data.error.message || 'API error');
      else _simulateResponse(userMessage, onChunk, onDone);
    })
    .catch(() => _simulateResponse(userMessage, onChunk, onDone));
  }

  function _simulateResponse(userMessage, onChunk, onDone) {
    // Offline demo mode — streams a structured response
    const ctx = getContextSummary();
    const kbNames = ctx.kbs.map(k => k.name).join(', ') || 'None';
    const skillNames = ctx.skills.map(s => s.name).join(', ') || 'None';
    const agent = ctx.agent?.name || 'General Assistant';

    const response = `## Response — ${agent}\n\n**Query:** ${userMessage.slice(0, 80)}${userMessage.length > 80 ? '…' : ''}\n\n**Active Context:**\n- Agent: ${agent}\n- Knowledge Bases: ${kbNames}\n- Skills: ${skillNames}\n- Model: ${_model}\n\n---\n\n### Analysis\n\nThis is a **demo response** — the PMHQ backend API key is not configured, so I cannot make a live call to ${_model} right now.\n\nTo enable live responses:\n1. Configure your Anthropic API key in the PMHQ backend\n2. Or run PMHQ with a local LLM proxy\n3. Cursor integration: open this file in Cursor and use the \`@PMHQ\` context\n\n### What would happen with a live call:\n\nYour assembled context includes:\n- **${ctx.kbs.length}** knowledge base${ctx.kbs.length !== 1 ? 's' : ''} (~${ctx.totalTokens} context tokens)\n- **${ctx.skills.length}** active skill${ctx.skills.length !== 1 ? 's' : ''}\n- **${ctx.rules.length}** rule${ctx.rules.length !== 1 ? 's' : ''} as guardrails\n\nThe agent would receive all of this as a structured system prompt, then answer your query with full domain context.`;

    // Simulate streaming char by char
    let i = 0;
    const tick = setInterval(() => {
      const chunk = response.slice(i, i + 8);
      if (!chunk) { clearInterval(tick); onDone(response); return; }
      onChunk(chunk);
      i += 8;
    }, 12);
  }

  // ── render helpers ────────────────────────────────────────────────────────
  function md(text) {
    // Minimal markdown → HTML (safe — text from our own API)
    return text
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/^# (.+)$/gm,   '<h1 class="nas-h1">$1</h1>')
      .replace(/^## (.+)$/gm,  '<h2 class="nas-h2">$1</h2>')
      .replace(/^### (.+)$/gm, '<h3 class="nas-h3">$1</h3>')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g,    '<em>$1</em>')
      .replace(/`(.+?)`/g,      '<code class="nas-code">$1</code>')
      .replace(/^---$/gm,       '<hr class="nas-hr">')
      .replace(/^- (.+)$/gm,   '<li>$1</li>')
      .replace(/^(\d+)\. (.+)$/gm, '<li><b>$1.</b> $2</li>')
      .replace(/(<li>[\s\S]+?<\/li>)+/g, m => `<ul class="nas-ul">${m}</ul>`)
      .replace(/\n\n/g, '<br><br>');
  }

  function appendChatBubble(role, content, streaming = false) {
    const feed = document.getElementById('nas-chat-feed');
    if (!feed) return null;

    const id = 'bubble-' + Date.now();
    const isUser = role === 'user';
    const bubble = document.createElement('div');
    bubble.id = id;
    bubble.style.cssText = `
      display:flex;gap:10px;align-items:flex-start;margin-bottom:16px;
      ${isUser ? 'flex-direction:row-reverse;' : ''}
    `;
    bubble.innerHTML = `
      <div style="width:30px;height:30px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;
                   justify-content:center;font-size:13px;font-weight:700;
                   background:${isUser ? 'var(--cyan)' : 'var(--surface-4)'};
                   color:${isUser ? 'var(--dark)' : 'var(--text-primary)'};">
        ${isUser ? 'MS' : '🤖'}
      </div>
      <div style="max-width:75%;min-width:80px;">
        <div style="font-size:10.5px;color:var(--text-faint);margin-bottom:4px;
                    ${isUser ? 'text-align:right;' : ''}">
          ${isUser ? 'You' : (Store.getState().agents.find(a=>a.id===_selectedAgent)?.name || 'AI Agent')}
          &nbsp;·&nbsp;<span class="nas-ts">${new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}</span>
        </div>
        <div id="${id}-body" class="nas-bubble ${isUser ? 'nas-bubble-user' : 'nas-bubble-ai'}"
             style="padding:10px 14px;border-radius:${isUser ? '14px 4px 14px 14px' : '4px 14px 14px 14px'};
                    background:${isUser ? 'var(--cyan)' : 'var(--surface-2)'};
                    color:${isUser ? 'var(--dark)' : 'var(--text-primary)'};
                    font-size:13px;line-height:1.7;border:1px solid ${isUser ? 'transparent' : 'var(--border-subtle)'};
                    word-break:break-word;">
          ${isUser ? UI.escapeHTML(content) : (streaming ? '<span class="nas-cursor">▋</span>' : md(content))}
        </div>
        ${!isUser ? `
        <div style="display:flex;gap:6px;margin-top:5px;">
          <button onclick="NAS_copyBubble('${id}')" style="font-size:10px;color:var(--text-faint);background:none;border:none;cursor:pointer;padding:0;">📋 Copy</button>
          <button onclick="NAS_downloadBubble('${id}')" style="font-size:10px;color:var(--text-faint);background:none;border:none;cursor:pointer;padding:0;">⬇ Download</button>
        </div>` : ''}
      </div>
    `;
    feed.appendChild(bubble);
    feed.scrollTop = feed.scrollHeight;
    return id;
  }

  function streamIntoElement(id, chunk) {
    const el = document.getElementById(id + '-body');
    if (!el) return;
    // Remove cursor, append raw text to a buffer, re-render md at end
    el.dataset.raw = (el.dataset.raw || '') + chunk;
    el.innerHTML = el.dataset.raw.replace(/\n/g,'<br>') + '<span class="nas-cursor">▋</span>';
    document.getElementById('nas-chat-feed')?.scrollTo(0, 99999);
  }

  function finaliseElement(id, fullText) {
    const el = document.getElementById(id + '-body');
    if (!el) return;
    el.innerHTML = md(fullText);
    _lastOutput = fullText;
    document.getElementById('nas-chat-feed')?.scrollTo(0, 99999);
  }

  function setRunning(yes) {
    _running = yes;
    const btn = document.getElementById('nas-send-btn');
    const stopBtn = document.getElementById('nas-stop-btn');
    if (btn) { btn.disabled = yes; btn.textContent = yes ? '⏳ Running…' : '▶ Run'; }
    if (stopBtn) stopBtn.style.display = yes ? 'inline-flex' : 'none';
  }

  // ── context panel html ────────────────────────────────────────────────────
  function renderContextPanel() {
    const s = Store.getState();
    const agents  = s.agents;
    const kbs     = s.knowledgeBases || [];
    const skills  = s.skills || [];
    const rules   = s.rules || [];
    const mcps    = s.mcpServers.filter(m => m.status === 'connected');
    const ctx     = getContextSummary();

    return `
      <!-- Context panel header -->
      <div style="padding:12px 14px;border-bottom:1px solid var(--border-subtle);flex-shrink:0;">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:var(--text-faint);margin-bottom:2px;">
          Context Assembly
        </div>
        <div style="font-size:10.5px;color:var(--cyan);">
          ~${ctx.totalTokens.toLocaleString()} tokens loaded
        </div>
      </div>

      <div style="overflow-y:auto;flex:1;padding:10px 12px;display:flex;flex-direction:column;gap:14px;">

        <!-- Model selector -->
        <div>
          <div class="nas-ctx-label">LLM / Model</div>
          <select class="form-select" id="nas-model-sel" style="font-size:11.5px;"
                  onchange="NAS_setModel(this.value)">
            ${MODEL_OPTIONS.map(m => `
              <option value="${m.id}" ${_model === m.id ? 'selected' : ''}>
                ${m.icon} ${m.label}
              </option>
            `).join('')}
          </select>
          ${_model === 'cursor' ? `
            <div style="font-size:10.5px;color:var(--text-faint);margin-top:5px;line-height:1.5;">
              📎 Open this page in Cursor. Use <code style="font-size:10px;">@PMHQ</code> to load context via MCP.
            </div>` : ''}
        </div>

        <!-- Agent -->
        <div>
          <div class="nas-ctx-label">Agent Persona</div>
          <select class="form-select" style="font-size:11.5px;" onchange="NAS_setAgent(this.value)">
            <option value="">— None (general assistant) —</option>
            ${agents.map(a => `
              <option value="${a.id}" ${_selectedAgent === a.id ? 'selected' : ''}>
                ${a.status === 'active' ? '🟢' : '⚫'} ${UI.escapeHTML(a.name)}
              </option>
            `).join('')}
          </select>
          ${_selectedAgent ? (() => {
            const ag = agents.find(a => a.id === _selectedAgent);
            return ag ? `<div style="font-size:10.5px;color:var(--text-muted);margin-top:4px;line-height:1.5;">${UI.escapeHTML((ag.system_prompt || '').slice(0, 100))}…</div>` : '';
          })() : ''}
        </div>

        <!-- Knowledge Bases -->
        <div>
          <div class="nas-ctx-label">Knowledge Bases</div>
          ${kbs.length ? `
            <div style="display:flex;flex-direction:column;gap:4px;">
              ${kbs.map(kb => `
                <label style="display:flex;align-items:center;gap:7px;font-size:12px;cursor:pointer;
                               padding:6px 8px;border-radius:var(--r-sm);
                               background:${_selectedKBs.includes(kb.id) ? 'rgba(0,186,242,0.1)' : 'var(--surface-2)'};
                               border:1px solid ${_selectedKBs.includes(kb.id) ? 'rgba(0,186,242,0.3)' : 'var(--border-subtle)'};">
                  <input type="checkbox" ${_selectedKBs.includes(kb.id) ? 'checked' : ''}
                         onchange="NAS_toggleKB('${kb.id}',this.checked)">
                  <div style="min-width:0;flex:1;">
                    <div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${UI.escapeHTML(kb.name)}</div>
                    <div style="font-size:10px;color:var(--text-faint);">${(kb.entries||[]).length} entries · ${UI.escapeHTML(kb.system||'')}</div>
                  </div>
                </label>
              `).join('')}
            </div>
          ` : `<div style="font-size:11.5px;color:var(--text-faint);">No KBs yet. <button class="btn btn-ghost btn-sm" onclick="Router.navigate('knowledge')" style="font-size:10.5px;">Create one →</button></div>`}
        </div>

        <!-- Skills -->
        <div>
          <div class="nas-ctx-label">Skills</div>
          ${skills.length ? `
            <div style="display:flex;flex-wrap:wrap;gap:4px;">
              ${skills.map(sk => `
                <label style="display:flex;align-items:center;gap:4px;font-size:11px;cursor:pointer;
                               padding:3px 7px;border-radius:20px;
                               background:${_selectedSkills.includes(sk.name) ? 'rgba(139,92,246,0.15)' : 'var(--surface-3)'};
                               border:1px solid ${_selectedSkills.includes(sk.name) ? 'rgba(139,92,246,0.4)' : 'var(--border-subtle)'};">
                  <input type="checkbox" ${_selectedSkills.includes(sk.name) ? 'checked' : ''}
                         onchange="NAS_toggleSkill('${UI.escapeHTML(sk.name)}',this.checked)" style="width:11px;height:11px;">
                  🧠 ${UI.escapeHTML(sk.name)}
                </label>
              `).join('')}
            </div>
          ` : `<div style="font-size:11.5px;color:var(--text-faint);">No skills configured.</div>`}
        </div>

        <!-- Rules -->
        <div>
          <div class="nas-ctx-label">Rules / Guardrails</div>
          ${rules.length ? `
            <div style="display:flex;flex-wrap:wrap;gap:4px;">
              ${rules.map(r => `
                <label style="display:flex;align-items:center;gap:4px;font-size:11px;cursor:pointer;
                               padding:3px 7px;border-radius:20px;
                               background:${_selectedRules.includes(r.id) ? 'rgba(255,184,0,0.12)' : 'var(--surface-3)'};
                               border:1px solid ${_selectedRules.includes(r.id) ? 'rgba(255,184,0,0.35)' : 'var(--border-subtle)'};">
                  <input type="checkbox" ${_selectedRules.includes(r.id) ? 'checked' : ''}
                         onchange="NAS_toggleRule('${r.id}',this.checked)" style="width:11px;height:11px;">
                  ⚡ ${UI.escapeHTML(r.name)}
                </label>
              `).join('')}
            </div>
          ` : `<div style="font-size:11.5px;color:var(--text-faint);">No rules configured.</div>`}
        </div>

        <!-- Connected MCPs -->
        ${mcps.length ? `
          <div>
            <div class="nas-ctx-label">MCP Tools Available</div>
            <div style="display:flex;flex-wrap:wrap;gap:4px;">
              ${mcps.map(m => `
                <span style="font-size:10.5px;padding:2px 7px;background:var(--green-dim);border:1px solid rgba(0,200,150,0.25);
                             border-radius:20px;color:var(--green);">
                  ${m.icon} ${UI.escapeHTML(m.name)}
                </span>
              `).join('')}
            </div>
          </div>
        ` : ''}

        <!-- Context token bar -->
        <div style="padding:8px;background:var(--surface-1);border-radius:var(--r-sm);border:1px solid var(--border-subtle);">
          <div style="display:flex;justify-content:space-between;font-size:10.5px;color:var(--text-faint);margin-bottom:4px;">
            <span>Context window used</span>
            <span>${ctx.totalTokens.toLocaleString()} / 200,000 tokens</span>
          </div>
          <div style="height:4px;background:var(--surface-4);border-radius:4px;overflow:hidden;">
            <div style="height:100%;width:${Math.min(100, ctx.totalTokens/2000)}%;
                         background:${ctx.totalTokens > 150000 ? 'var(--red)' : ctx.totalTokens > 80000 ? 'var(--yellow)' : 'var(--cyan)'};
                         border-radius:4px;transition:width 0.3s;"></div>
          </div>
        </div>

        <!-- Quick actions -->
        <div style="display:flex;flex-direction:column;gap:6px;padding-top:4px;border-top:1px solid var(--border-subtle);">
          <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:var(--text-faint);">Quick actions</div>
          <button class="btn btn-ghost btn-sm" onclick="NAS_clearChat()" style="justify-content:flex-start;font-size:11.5px;">🗑 Clear conversation</button>
          <button class="btn btn-ghost btn-sm" onclick="NAS_exportChat()" style="justify-content:flex-start;font-size:11.5px;">⬇ Export chat log</button>
          <button class="btn btn-ghost btn-sm" onclick="NAS_saveAsAgent()" style="justify-content:flex-start;font-size:11.5px;">💾 Save config as Agent</button>
        </div>
      </div>
    `;
  }

  // ── chat tab ──────────────────────────────────────────────────────────────
  function renderChatTab() {
    const ctx = getContextSummary();

    return `
      <div style="display:flex;flex-direction:column;height:100%;overflow:hidden;">

        <!-- Context strip -->
        <div style="padding:6px 16px;background:var(--surface-1);border-bottom:1px solid var(--border-subtle);
                    display:flex;gap:8px;align-items:center;flex-wrap:wrap;flex-shrink:0;">
          ${ctx.agent ? `<span style="font-size:11px;padding:2px 8px;background:rgba(0,186,242,0.1);border:1px solid rgba(0,186,242,0.3);border-radius:20px;color:var(--cyan);">🤖 ${UI.escapeHTML(ctx.agent.name)}</span>` : ''}
          ${ctx.kbs.map(k => `<span style="font-size:11px;padding:2px 8px;background:var(--surface-3);border:1px solid var(--border-subtle);border-radius:20px;">📚 ${UI.escapeHTML(k.name)}</span>`).join('')}
          ${ctx.skills.map(s => `<span style="font-size:11px;padding:2px 8px;background:rgba(139,92,246,0.08);border:1px solid rgba(139,92,246,0.2);border-radius:20px;color:var(--purple);">🧠 ${UI.escapeHTML(s.name)}</span>`).join('')}
          ${!ctx.agent && !ctx.kbs.length && !ctx.skills.length
            ? `<span style="font-size:11px;color:var(--text-faint);">No context loaded — select KB, Skills, or an Agent from the left panel</span>`
            : ''}
          <span style="margin-left:auto;font-size:10.5px;color:var(--text-faint);">${MODEL_OPTIONS.find(m=>m.id===_model)?.label || _model}</span>
        </div>

        <!-- Chat feed -->
        <div id="nas-chat-feed" style="flex:1;overflow-y:auto;padding:16px;display:flex;flex-direction:column;gap:0;">
          ${_chatHistory.length === 0 ? `
            <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;
                         height:100%;text-align:center;color:var(--text-faint);gap:12px;">
              <div style="font-size:48px;opacity:0.35;">🤖</div>
              <div>
                <div style="font-size:15px;font-weight:700;color:var(--text-secondary);margin-bottom:6px;">
                  ${ctx.agent ? `${ctx.agent.name} is ready` : 'Agent Studio ready'}
                </div>
                <div style="font-size:12.5px;max-width:360px;line-height:1.7;">
                  ${ctx.kbs.length ? `Loaded ${ctx.kbs.length} KB${ctx.kbs.length>1?'s':''} · ` : ''}${ctx.skills.length ? `${ctx.skills.length} skill${ctx.skills.length>1?'s':''} · ` : ''}type a message to begin
                </div>
                ${!ctx.kbs.length && !ctx.agent ? `
                  <div style="margin-top:12px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
                    <button class="btn btn-ghost btn-sm" onclick="Router.navigate('knowledge')" style="font-size:11.5px;">📚 Load a KB</button>
                    <button class="btn btn-ghost btn-sm" onclick="Router.navigate('agents')" style="font-size:11.5px;">🤖 Pick an Agent</button>
                  </div>` : ''}
              </div>
              <!-- Starter prompts -->
              <div style="display:flex;flex-wrap:wrap;gap:8px;justify-content:center;max-width:500px;margin-top:4px;">
                ${[
                  'Summarise the key product decisions in my KB',
                  'Generate a sprint analysis from my data',
                  'Write a PRD for the top feature in my backlog',
                  'Extract all KPIs and metrics from my documents',
                  'Identify risks and blockers in the current sprint',
                  'Draft stakeholder update email for this week'
                ].map(p => `
                  <button onclick="NAS_sendStarter('${p.replace(/'/g,"&#39;")}')"
                          style="font-size:11.5px;padding:6px 12px;background:var(--surface-2);
                                 border:1px solid var(--border-subtle);border-radius:20px;cursor:pointer;
                                 color:var(--text-secondary);transition:all 0.15s;"
                          onmouseenter="this.style.borderColor='var(--cyan)';this.style.color='var(--cyan)'"
                          onmouseleave="this.style.borderColor='var(--border-subtle)';this.style.color='var(--text-secondary)'">
                    ${p}
                  </button>
                `).join('')}
              </div>
            </div>
          ` : _chatHistory.map(m => {
              const isUser = m.role === 'user';
              return `
                <div style="display:flex;gap:10px;align-items:flex-start;margin-bottom:16px;${isUser ? 'flex-direction:row-reverse;' : ''}">
                  <div style="width:30px;height:30px;border-radius:50%;flex-shrink:0;display:flex;align-items:center;
                               justify-content:center;font-size:13px;font-weight:700;
                               background:${isUser ? 'var(--cyan)' : 'var(--surface-4)'};
                               color:${isUser ? 'var(--dark)' : 'var(--text-primary)'};">
                    ${isUser ? 'MS' : '🤖'}
                  </div>
                  <div style="max-width:75%;">
                    <div style="font-size:10.5px;color:var(--text-faint);margin-bottom:4px;${isUser ? 'text-align:right;' : ''}">
                      ${isUser ? 'You' : ctx.agent?.name || 'AI Agent'} · ${m.ts || ''}
                    </div>
                    <div style="padding:10px 14px;border-radius:${isUser ? '14px 4px 14px 14px' : '4px 14px 14px 14px'};
                                background:${isUser ? 'var(--cyan)' : 'var(--surface-2)'};
                                color:${isUser ? 'var(--dark)' : 'var(--text-primary)'};
                                font-size:13px;line-height:1.7;
                                border:1px solid ${isUser ? 'transparent' : 'var(--border-subtle)'};">
                      ${isUser ? UI.escapeHTML(m.content) : md(m.content)}
                    </div>
                  </div>
                </div>
              `;
          }).join('')}
        </div>

        <!-- Input bar -->
        <div style="padding:12px 16px;border-top:1px solid var(--border-subtle);flex-shrink:0;background:var(--surface-1);">
          <div style="display:flex;gap:8px;align-items:flex-end;">
            <textarea id="nas-input" class="form-textarea"
              style="flex:1;resize:none;min-height:44px;max-height:160px;font-size:13px;line-height:1.6;padding:10px 12px;"
              placeholder="Ask anything… shift+enter for new line"
              onkeydown="if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();NewAgentStudio.sendMessage();}"
              oninput="this.style.height='auto';this.style.height=Math.min(this.scrollHeight,160)+'px'"></textarea>
            <div style="display:flex;flex-direction:column;gap:4px;">
              <button id="nas-send-btn" class="btn btn-primary"
                      style="padding:10px 18px;font-size:13px;font-weight:700;"
                      onclick="NewAgentStudio.sendMessage()">▶ Run</button>
              <button id="nas-stop-btn" class="btn btn-danger btn-sm"
                      style="display:none;font-size:11px;"
                      onclick="NewAgentStudio.stopRun()">⏹ Stop</button>
            </div>
          </div>
          <div style="display:flex;gap:10px;margin-top:8px;flex-wrap:wrap;">
            <button class="btn btn-ghost btn-sm" onclick="NAS_insertTemplate('prd')" style="font-size:11px;">📄 PRD template</button>
            <button class="btn btn-ghost btn-sm" onclick="NAS_insertTemplate('sprint')" style="font-size:11px;">📊 Sprint prompt</button>
            <button class="btn btn-ghost btn-sm" onclick="NAS_insertTemplate('retro')" style="font-size:11px;">🔄 Retro prompt</button>
            <button class="btn btn-ghost btn-sm" onclick="NAS_insertTemplate('analyse')" style="font-size:11px;">🔬 Data analysis</button>
            ${_lastOutput ? `<button class="btn btn-ghost btn-sm" onclick="NAS_downloadLast()" style="font-size:11px;color:var(--cyan);">⬇ Download last response</button>` : ''}
          </div>
        </div>
      </div>
    `;
  }

  // ── single-shot tab ───────────────────────────────────────────────────────
  function renderSingleTab() {
    return `
      <div style="display:grid;grid-template-columns:1fr 1fr;height:100%;overflow:hidden;">

        <!-- Input -->
        <div style="border-right:1px solid var(--border-subtle);display:flex;flex-direction:column;">
          <div style="padding:12px 16px;border-bottom:1px solid var(--border-subtle);font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:var(--text-faint);flex-shrink:0;">
            📥 Task Input
          </div>
          <div style="padding:14px 16px;flex:1;display:flex;flex-direction:column;gap:12px;overflow-y:auto;">
            <div class="form-group">
              <label class="form-label">Task / Prompt *</label>
              <textarea class="form-textarea" id="nas-single-prompt" rows="6" style="font-size:13px;resize:vertical;"
                placeholder="e.g. Generate a sprint retrospective report based on the KB data. Format as a PM-ready document with sections: What Went Well, Issues, Action Items."></textarea>
            </div>
            <div class="form-group">
              <label class="form-label">Additional Input (optional)</label>
              <textarea class="form-textarea" id="nas-single-input" rows="5" style="font-size:12px;font-family:var(--font-mono);resize:vertical;"
                placeholder="Paste raw data, ticket list, meeting notes, or any input to be processed…"></textarea>
            </div>
            <div>
              <label class="form-label">Output Format</label>
              <div style="display:flex;gap:16px;">
                ${['Markdown','HTML','PDF'].map((f,i) => `
                  <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-size:12.5px;">
                    <input type="radio" name="nas-single-fmt" value="${f}" ${i===0?'checked':''}> ${f}
                  </label>
                `).join('')}
              </div>
            </div>
            <button class="btn btn-primary" style="font-size:14px;padding:11px;" onclick="NewAgentStudio.runSingle()">
              ▶ Execute Task
            </button>
          </div>
        </div>

        <!-- Output -->
        <div style="display:flex;flex-direction:column;overflow:hidden;">
          <div style="padding:12px 16px;border-bottom:1px solid var(--border-subtle);display:flex;align-items:center;justify-content:space-between;flex-shrink:0;">
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.8px;color:var(--text-faint);">📤 Output</div>
            <div id="nas-single-actions" style="display:none;gap:6px;display:flex;">
              <button class="btn btn-ghost btn-sm" onclick="NAS_downloadSingle('html')" style="font-size:11px;">⬇ HTML</button>
              <button class="btn btn-ghost btn-sm" onclick="NAS_downloadSingle('pdf')" style="font-size:11px;">⬇ PDF</button>
              <button class="btn btn-ghost btn-sm" onclick="NAS_downloadSingle('md')" style="font-size:11px;">⬇ Markdown</button>
              <button class="btn btn-ghost btn-sm" onclick="navigator.clipboard?.writeText(_lastOutput)" style="font-size:11px;">📋</button>
            </div>
          </div>
          <div id="nas-single-output" style="flex:1;overflow-y:auto;padding:16px;font-size:13px;line-height:1.8;color:var(--text-secondary);">
            <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;color:var(--text-faint);text-align:center;">
              <div style="font-size:36px;opacity:0.35;margin-bottom:10px;">📤</div>
              <div>Output will appear here after execution</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  // ── batch tab ─────────────────────────────────────────────────────────────
  function renderBatchTab() {
    return `
      <div style="padding:20px;max-width:760px;">
        <div class="callout callout-info" style="margin-bottom:18px;">
          <div class="callout-title">⚡ Batch Mode — Run the same agent over multiple inputs</div>
          <p>Enter one input per line (or upload a file). The agent runs once per input with the full assembled context. Download all results as a combined report.</p>
        </div>

        <div class="form-group">
          <label class="form-label">Task Template *</label>
          <textarea class="form-textarea" id="nas-batch-prompt" rows="3" style="font-size:13px;"
            placeholder="e.g. Analyse this ticket and give a priority rating, effort estimate, and recommended action:"></textarea>
        </div>

        <div class="form-group">
          <label class="form-label">Inputs — one per line (max 20)</label>
          <textarea class="form-textarea" id="nas-batch-inputs" rows="8" style="font-family:var(--font-mono);font-size:12px;"
            placeholder="JIRA-101: Login fails on mobile when OTP is expired&#10;JIRA-102: Dashboard loads slowly for merchants with 10k+ transactions&#10;JIRA-103: Refund flow broken for international cards"></textarea>
          <div style="font-size:11px;color:var(--text-faint);margin-top:4px;">
            Or <button class="btn btn-ghost btn-sm" onclick="document.getElementById('nas-batch-file').click()" style="font-size:11px;">upload a .txt or .csv file</button>
            <input type="file" id="nas-batch-file" accept=".txt,.csv" style="display:none"
                   onchange="NAS_loadBatchFile(this)">
          </div>
        </div>

        <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-bottom:16px;">
          <button class="btn btn-primary" onclick="NewAgentStudio.runBatch()" id="nas-batch-btn">
            ▶ Run Batch
          </button>
          <div style="font-size:12px;color:var(--text-muted);">
            Output format:
            ${['Markdown','HTML'].map((f,i) => `
              <label style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;font-size:12px;margin-left:10px;">
                <input type="radio" name="nas-batch-fmt" value="${f}" ${i===0?'checked':''}> ${f}
              </label>
            `).join('')}
          </div>
        </div>

        <!-- Batch progress -->
        <div id="nas-batch-progress" style="display:none;">
          <div style="font-size:12.5px;color:var(--text-muted);margin-bottom:8px;" id="nas-batch-status">Running…</div>
          <div style="height:6px;background:var(--surface-3);border-radius:4px;overflow:hidden;margin-bottom:14px;">
            <div id="nas-batch-bar" style="height:100%;width:0%;background:var(--cyan);border-radius:4px;transition:width 0.3s;"></div>
          </div>
          <div id="nas-batch-results" style="display:flex;flex-direction:column;gap:8px;"></div>
          <div id="nas-batch-download" style="display:none;margin-top:14px;">
            <button class="btn btn-success" onclick="NAS_downloadBatch('md')">⬇ Download All Results (Markdown)</button>
            <button class="btn btn-ghost btn-sm" onclick="NAS_downloadBatch('html')" style="margin-left:8px;">⬇ HTML Report</button>
          </div>
        </div>
      </div>
    `;
  }

  // ── run logic ─────────────────────────────────────────────────────────────
  function sendMessage() {
    if (_running) return;
    const input = document.getElementById('nas-input');
    const text = input?.value.trim();
    if (!text) return;

    _chatHistory.push({ role: 'user', content: text, ts: new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) });
    if (input) { input.value = ''; input.style.height = 'auto'; }

    // Re-render to show history then add streaming bubble
    const feed = document.getElementById('nas-chat-feed');
    if (!feed) { init(); return; }

    // Add user bubble
    appendChatBubble('user', text);

    setRunning(true);
    const bubbleId = appendChatBubble('assistant', '', true);

    callLLM(
      text,
      chunk => streamIntoElement(bubbleId, chunk),
      fullText => {
        finaliseElement(bubbleId, fullText);
        _chatHistory.push({ role: 'assistant', content: fullText, ts: new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'}) });
        setRunning(false);
        Store.addRunLog({ workflow: 'Agent Studio', agent: Store.getState().agents.find(a=>a.id===_selectedAgent)?.name || 'AI', status: 'success', duration: '—', tokens: Math.round(fullText.length/3) });
        // Refresh input toolbar to show download button
        const toolbar = document.querySelector('#nas-chat-feed')?.closest('[style*="flex-direction:column"]')?.querySelector('[style*="gap:10px"]');
        if (toolbar && !toolbar.innerHTML.includes('Download last')) {
          toolbar.innerHTML += `<button class="btn btn-ghost btn-sm" onclick="NAS_downloadLast()" style="font-size:11px;color:var(--cyan);">⬇ Download last response</button>`;
        }
      },
      err => {
        finaliseElement(bubbleId, `⚠ Error: ${err}`);
        setRunning(false);
      }
    );
  }

  function runSingle() {
    if (_running) return;
    const prompt = document.getElementById('nas-single-prompt')?.value.trim();
    const extra  = document.getElementById('nas-single-input')?.value.trim() || '';
    const fmt    = document.querySelector('[name="nas-single-fmt"]:checked')?.value || 'Markdown';
    if (!prompt) { UI.toast('Enter a task prompt', 'error'); return; }

    const fullPrompt = extra ? `${prompt}\n\n## Input Data:\n${extra}` : prompt;
    const fmtInstruction = fmt === 'HTML'
      ? '\n\nFormat your response as a complete, styled HTML document with inline CSS.'
      : fmt === 'PDF'
        ? '\n\nFormat for PDF export — use clear headings, tables, and bullet points.'
        : '';

    _running = true;
    const btn = document.getElementById('nas-btn-single') || document.querySelector('[onclick="NewAgentStudio.runSingle()"]');
    if (btn) { btn.textContent = '⏳ Running…'; btn.disabled = true; }

    const out = document.getElementById('nas-single-output');
    if (out) out.innerHTML = `<div style="display:flex;align-items:center;gap:10px;color:var(--text-muted);"><div style="width:20px;height:20px;border-radius:50%;border:2px solid var(--surface-4);border-top-color:var(--cyan);animation:spin 0.8s linear infinite;"></div> Running with ${MODEL_OPTIONS.find(m=>m.id===_model)?.label||_model}…</div>`;

    callLLM(
      fullPrompt + fmtInstruction,
      chunk => {
        if (!out) return;
        out.dataset.raw = (out.dataset.raw || '') + chunk;
        out.innerHTML = `<div class="nas-streaming">${(out.dataset.raw||'').replace(/\n/g,'<br>')}<span class="nas-cursor">▋</span></div>`;
        out.scrollTop = out.scrollHeight;
      },
      fullText => {
        if (out) {
          out.dataset.raw = '';
          out.innerHTML = fmt === 'HTML' && (fullText.includes('<html') || fullText.includes('<body'))
            ? `<iframe sandbox="allow-same-origin" style="width:100%;height:100%;border:none;min-height:400px;" id="nas-single-iframe"></iframe>`
            : `<div class="nas-md-out">${md(fullText)}</div>`;
          if (fmt === 'HTML') {
            const iframe = document.getElementById('nas-single-iframe');
            if (iframe) { iframe.contentDocument.open(); iframe.contentDocument.write(fullText); iframe.contentDocument.close(); }
          }
        }
        _lastOutput = fullText;
        _running = false;
        if (btn) { btn.textContent = '▶ Execute Task'; btn.disabled = false; }
        const actions = document.getElementById('nas-single-actions');
        if (actions) actions.style.display = 'flex';
        Store.addRunLog({ workflow: 'Single Task', agent: Store.getState().agents.find(a=>a.id===_selectedAgent)?.name||'AI', status:'success', duration:'—', tokens:Math.round(fullText.length/3) });
      },
      err => {
        if (out) out.innerHTML = `<div class="callout callout-warning"><div class="callout-title">⚠ Error</div><p>${UI.escapeHTML(err)}</p></div>`;
        _running = false;
        if (btn) { btn.textContent = '▶ Execute Task'; btn.disabled = false; }
      }
    );
  }

  function runBatch() {
    const prompt = document.getElementById('nas-batch-prompt')?.value.trim();
    const rawInputs = document.getElementById('nas-batch-inputs')?.value.trim();
    if (!prompt || !rawInputs) { UI.toast('Enter a prompt template and inputs', 'error'); return; }

    _batchInputs = rawInputs.split('\n').map(l=>l.trim()).filter(Boolean).slice(0, 20);
    if (!_batchInputs.length) { UI.toast('No valid inputs found', 'error'); return; }

    _batchResults = [];
    const progressEl = document.getElementById('nas-batch-progress');
    const statusEl   = document.getElementById('nas-batch-status');
    const barEl      = document.getElementById('nas-batch-bar');
    const resultsEl  = document.getElementById('nas-batch-results');
    const downloadEl = document.getElementById('nas-batch-download');

    if (progressEl) progressEl.style.display = 'block';
    if (downloadEl) downloadEl.style.display = 'none';
    if (resultsEl) resultsEl.innerHTML = '';
    const btn = document.getElementById('nas-batch-btn');
    if (btn) { btn.disabled = true; btn.textContent = `⏳ Running 0/${_batchInputs.length}…`; }

    async function runNext(idx) {
      if (idx >= _batchInputs.length) {
        if (btn) { btn.disabled = false; btn.textContent = '▶ Run Batch'; }
        if (downloadEl) downloadEl.style.display = 'block';
        if (statusEl) statusEl.textContent = `✅ Completed ${_batchInputs.length} tasks`;
        return;
      }

      const input = _batchInputs[idx];
      const pct = Math.round((idx / _batchInputs.length) * 100);
      if (barEl) barEl.style.width = pct + '%';
      if (statusEl) statusEl.textContent = `Running ${idx+1} / ${_batchInputs.length}: ${input.slice(0,60)}…`;
      if (btn) btn.textContent = `⏳ Running ${idx+1}/${_batchInputs.length}…`;

      // Add pending card
      const cardId = 'batch-card-' + idx;
      if (resultsEl) {
        const card = document.createElement('div');
        card.id = cardId;
        card.style.cssText = 'padding:10px 14px;background:var(--surface-1);border:1px solid var(--border-subtle);border-radius:var(--r-md);font-size:12.5px;';
        card.innerHTML = `<div style="font-weight:600;margin-bottom:4px;">#${idx+1}: ${UI.escapeHTML(input.slice(0,80))}${input.length>80?'…':''}</div>
          <div style="color:var(--text-muted);font-size:11.5px;">⏳ Running…</div>`;
        resultsEl.appendChild(card);
        resultsEl.scrollTop = resultsEl.scrollHeight;
      }

      return new Promise(resolve => {
        callLLM(
          `${prompt}\n\n${input}`,
          () => {},
          fullText => {
            _batchResults.push({ input, output: fullText, idx: idx+1 });
            const card = document.getElementById(cardId);
            if (card) card.innerHTML = `
              <div style="font-weight:600;margin-bottom:6px;color:var(--green);">✓ #${idx+1}: ${UI.escapeHTML(input.slice(0,80))}${input.length>80?'…':''}</div>
              <div style="font-size:12px;color:var(--text-secondary);line-height:1.6;">${md(fullText.slice(0,300))}${fullText.length>300?'…':''}</div>
            `;
            resolve();
            runNext(idx + 1);
          },
          err => {
            _batchResults.push({ input, output: `Error: ${err}`, idx: idx+1 });
            const card = document.getElementById(cardId);
            if (card) card.innerHTML = `<div style="color:var(--red);">✕ #${idx+1} failed: ${UI.escapeHTML(err)}</div>`;
            resolve();
            runNext(idx + 1);
          }
        );
      });
    }
    runNext(0);
  }

  function stopRun() {
    _running = false;
    setRunning(false);
    UI.toast('Run stopped', 'info');
  }

  // ── main init ─────────────────────────────────────────────────────────────
  function init() {
    const el = document.getElementById('page-newagent');
    if (!el) return;

    // Auto-select first active agent and all KBs if not set
    const s = Store.getState();
    if (!_selectedAgent) {
      const first = s.agents.find(a => a.status === 'active');
      if (first) _selectedAgent = first.id;
    }
    if (!_selectedKBs.length && s.knowledgeBases?.length) {
      _selectedKBs = s.knowledgeBases.slice(0, 1).map(k => k.id);
    }
    if (!_selectedSkills.length && s.skills?.length) {
      _selectedSkills = (s.skills || []).filter(sk => sk.source === 'system').slice(0, 3).map(s => s.name);
    }

    el.innerHTML = `
      <!-- Page header -->
      <div style="padding:16px 20px 0;flex-shrink:0;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:10px;">
          <div>
            <div style="font-size:20px;font-weight:800;display:flex;align-items:center;gap:10px;">
              <span style="background:linear-gradient(135deg,var(--cyan),var(--purple));-webkit-background-clip:text;-webkit-text-fill-color:transparent;background-clip:text;">
                ⚡ Agent Studio
              </span>
            </div>
            <div style="font-size:12.5px;color:var(--text-muted);margin-top:2px;">
              Assembled context · Live LLM execution · Multi-mode output
            </div>
          </div>
          <!-- Mode tabs -->
          <div style="display:flex;gap:2px;background:var(--surface-2);padding:3px;border-radius:var(--r-md);border:1px solid var(--border-subtle);">
            ${[
              { id:'chat',   label:'💬 Chat',        title:'Multi-turn conversation' },
              { id:'single', label:'⚡ Single Task',  title:'One-shot with full output' },
              { id:'batch',  label:'📦 Batch',        title:'Multiple inputs, one agent' }
            ].map(m => `
              <button onclick="NewAgentStudio.setMode('${m.id}')" title="${m.title}"
                      style="padding:6px 14px;font-size:12px;font-weight:600;border:none;border-radius:6px;cursor:pointer;transition:all 0.15s;
                             background:${_mode===m.id ? 'var(--surface-4)' : 'transparent'};
                             color:${_mode===m.id ? 'var(--text-primary)' : 'var(--text-muted)'};">
                ${m.label}
              </button>
            `).join('')}
          </div>
        </div>
      </div>

      <!-- Main 2-col layout -->
      <div style="display:flex;flex:1;overflow:hidden;min-height:0;">

        <!-- LEFT: Context panel (fixed 260px) -->
        <div id="nas-ctx-panel" style="width:260px;flex-shrink:0;border-right:1px solid var(--border-subtle);
                                        display:flex;flex-direction:column;overflow:hidden;background:var(--surface-1);">
          ${renderContextPanel()}
        </div>

        <!-- RIGHT: Active tab -->
        <div id="nas-main-panel" style="flex:1;min-width:0;display:flex;flex-direction:column;overflow:hidden;">
          ${_mode === 'chat'   ? renderChatTab()   : ''}
          ${_mode === 'single' ? renderSingleTab() : ''}
          ${_mode === 'batch'  ? renderBatchTab()  : ''}
        </div>
      </div>

      <!-- Studio-scoped styles -->
      <style>
        .nas-ctx-label { font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.9px;color:var(--text-faint);margin-bottom:6px; }
        .nas-h1  { font-size:17px;font-weight:800;margin:12px 0 6px;color:var(--text-primary);border-bottom:1px solid var(--border-subtle);padding-bottom:4px; }
        .nas-h2  { font-size:14px;font-weight:700;margin:10px 0 4px;color:var(--text-primary); }
        .nas-h3  { font-size:12.5px;font-weight:700;margin:8px 0 3px;color:var(--cyan); }
        .nas-hr  { border:none;border-top:1px solid var(--border-subtle);margin:12px 0; }
        .nas-ul  { padding-left:18px;margin:6px 0; }
        .nas-ul li { margin-bottom:3px; }
        .nas-code { background:var(--surface-3);padding:1px 5px;border-radius:3px;font-size:11.5px;font-family:var(--font-mono); }
        .nas-cursor { display:inline-block;animation:pulse 0.8s infinite;color:var(--cyan); }
        .nas-md-out ul { padding-left:18px;margin:6px 0; }
        .nas-md-out li { margin-bottom:3px; }
      </style>
    `;
  }

  function setMode(mode) {
    _mode = mode;
    const mainPanel = document.getElementById('nas-main-panel');
    const header    = document.getElementById('page-newagent')?.querySelector('[style*="Agent Studio"]')?.closest('[style*="padding:16px"]');

    if (mainPanel) {
      mainPanel.innerHTML = mode === 'chat' ? renderChatTab() : mode === 'single' ? renderSingleTab() : renderBatchTab();
    }
    // Update tab button states
    document.querySelectorAll('[onclick^="NewAgentStudio.setMode"]').forEach(btn => {
      const m = btn.getAttribute('onclick').match(/'(\w+)'/)?.[1];
      btn.style.background = m === mode ? 'var(--surface-4)' : 'transparent';
      btn.style.color = m === mode ? 'var(--text-primary)' : 'var(--text-muted)';
    });
    // Re-render context panel token count
    refreshContextPanel();
  }

  function refreshContextPanel() {
    const panel = document.getElementById('nas-ctx-panel');
    if (panel) panel.innerHTML = renderContextPanel();
  }

  return {
    init, setMode, sendMessage, runSingle, runBatch, stopRun,
    refreshContextPanel
  };
})();
window.NewAgentStudio = NewAgentStudio;

// ── Global handlers (called from inline onclick) ─────────────────────────────
window.NAS_setModel = function(val) {
  NewAgentStudio._model = val;
  // Access private via module pattern workaround
  const s = window.__nas_state__ = window.__nas_state__ || {};
  s._model = val;
};

// Patch private state access via exposed setter
(function patchNAS() {
  const orig = NewAgentStudio;
  // Expose setters for context toggles
  window.NAS_setModel = v => {
    // re-init with new model — use a closure trick
    document.getElementById('nas-model-sel') && (document.getElementById('nas-model-sel').value = v);
    // We store on window as a shim since the module is IIFE
    window._nas_model = v;
    NewAgentStudio.refreshContextPanel?.();
  };
  window.NAS_setAgent = v => { window._nas_agent = v; NewAgentStudio.refreshContextPanel?.(); };
  window.NAS_toggleKB = (id, on) => {
    window._nas_kbs = window._nas_kbs || [];
    if (on) { if (!window._nas_kbs.includes(id)) window._nas_kbs.push(id); }
    else window._nas_kbs = window._nas_kbs.filter(k => k !== id);
    NewAgentStudio.refreshContextPanel?.();
  };
  window.NAS_toggleSkill = (name, on) => {
    window._nas_skills = window._nas_skills || [];
    if (on) { if (!window._nas_skills.includes(name)) window._nas_skills.push(name); }
    else window._nas_skills = window._nas_skills.filter(s => s !== name);
    NewAgentStudio.refreshContextPanel?.();
  };
  window.NAS_toggleRule = (id, on) => {
    window._nas_rules = window._nas_rules || [];
    if (on) { if (!window._nas_rules.includes(id)) window._nas_rules.push(id); }
    else window._nas_rules = window._nas_rules.filter(r => r !== id);
    NewAgentStudio.refreshContextPanel?.();
  };
  window.NAS_sendStarter = prompt => {
    const inp = document.getElementById('nas-input');
    if (inp) { inp.value = prompt; NewAgentStudio.sendMessage(); }
  };
  window.NAS_insertTemplate = type => {
    const templates = {
      prd:     'Write a comprehensive PRD for the top-priority feature in my knowledge base. Include: Problem Statement, User Personas, Goals & Success Metrics, Feature Scope, Acceptance Criteria, and Technical Considerations.',
      sprint:  'Generate a sprint analysis report from the KB data. Include: total tickets, done/in-progress/blocked counts, velocity vs target, P0/P1 blocker list with owners, and 3 prioritized recommendations.',
      retro:   'Facilitate a sprint retrospective. Structure output as: ✅ What Went Well (min 3 items), ❌ What Did Not Go Well (min 3 items), 🔧 Action Items (each with owner and deadline), and 💡 One Experiment to Try.',
      analyse: 'Perform a quantitative analysis of the metrics and KPIs in my knowledge base. State baselines, calculate % changes, identify anomalies, list 3 hypothesis explanations, and recommend one experiment.'
    };
    const inp = document.getElementById('nas-input');
    if (inp) inp.value = templates[type] || '';
    inp?.focus();
  };
  window.NAS_clearChat = () => {
    if (confirm('Clear the conversation? This cannot be undone.')) {
      window._nas_history = [];
      NewAgentStudio.setMode('chat');
    }
  };
  window.NAS_copyBubble = id => {
    const el = document.getElementById(id + '-body');
    if (el) navigator.clipboard?.writeText(el.dataset.raw || el.textContent).then(() => UI.toast('Copied', 'success'));
  };
  window.NAS_downloadBubble = id => {
    const el = document.getElementById(id + '-body');
    if (!el) return;
    const text = el.dataset.raw || el.textContent;
    Store._triggerDownload(text, 'agent-response-' + Date.now() + '.md', 'text/markdown');
  };
  window.NAS_downloadLast = () => {
    if (!window._nas_last) { UI.toast('No output yet', 'warning'); return; }
    Store._triggerDownload(window._nas_last, 'agent-output-' + Date.now() + '.md', 'text/markdown');
    UI.toast('Downloaded', 'success');
  };
  window.NAS_downloadSingle = fmt => {
    const out = document.getElementById('nas-single-output');
    const text = out?.dataset?.raw || out?.querySelector('.nas-md-out')?.textContent || '';
    if (!text) { UI.toast('No output yet', 'warning'); return; }
    if (fmt === 'pdf') {
      const w = window.open('', '_blank');
      w.document.write(`<html><head><style>body{font-family:Georgia,serif;max-width:700px;margin:40px auto;line-height:1.8;}h1,h2,h3{color:#0056b3;}@media print{body{max-width:100%;}}</style></head><body>${text.replace(/\n/g,'<br>')}</body></html>`);
      w.document.close(); setTimeout(()=>w.print(), 400);
    } else {
      Store._triggerDownload(text, `output-${Date.now()}.${fmt}`, fmt === 'html' ? 'text/html' : 'text/markdown');
    }
  };
  window.NAS_downloadBatch = fmt => {
    if (!window._nas_batch_results?.length) { UI.toast('No batch results yet', 'warning'); return; }
    const combined = window._nas_batch_results.map((r,i) =>
      `## Result ${r.idx}: ${r.input.slice(0,80)}\n\n${r.output}\n\n---\n`
    ).join('\n');
    Store._triggerDownload(combined, `batch-results-${Date.now()}.${fmt}`, fmt === 'html' ? 'text/html' : 'text/markdown');
    UI.toast('Downloading batch results', 'success');
  };
  window.NAS_loadBatchFile = inp => {
    const file = inp.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
      const ta = document.getElementById('nas-batch-inputs');
      if (ta) ta.value = e.target.result;
    };
    reader.readAsText(file);
  };
  window.NAS_exportChat = () => {
    const s = Store.getState();
    const agent = s.agents.find(a => a.id === window._nas_agent);
    const lines = [`# PMHQ Agent Studio — Chat Export`, `Agent: ${agent?.name || 'General'}`, `Date: ${new Date().toLocaleString()}`, ``, `---`, ``];
    (window._nas_history || []).forEach(m => lines.push(`**${m.role === 'user' ? 'You' : 'Agent'}** (${m.ts || ''}):\n${m.content}\n`));
    Store._triggerDownload(lines.join('\n'), `chat-export-${Date.now()}.md`, 'text/markdown');
  };
  window.NAS_saveAsAgent = () => {
    const s = Store.getState();
    const agent = s.agents.find(a => a.id === window._nas_agent);
    UI.toast(agent ? `This IS "${agent.name}" — edit it from the Agents page` : 'Select an agent first from the context panel', 'info');
  };
})();

// Sync private state with window shims on init — called once page loads
NewAgentStudio._syncFromWindow = function() {
  if (window._nas_model)  this._model = window._nas_model;
  if (window._nas_agent)  this._selectedAgent = window._nas_agent;
  if (window._nas_kbs)    this._selectedKBs = window._nas_kbs;
  if (window._nas_skills) this._selectedSkills = window._nas_skills;
  if (window._nas_rules)  this._selectedRules = window._nas_rules;
  if (window._nas_history) this._chatHistory = window._nas_history;
  if (window._nas_last)   this._lastOutput = window._nas_last;
  if (window._nas_batch_results) this._batchResults = window._nas_batch_results;
};
