/**
 * PMHQ — Dashboard Page
 * Version: 1.0 | May 2026
 */

'use strict';

const DashboardPage = (() => {
  let chartInstance = null;

  function renderQuickSetup(qs, stats) {
    // Only show if not all steps are done
    const allDone = qs.step1 && qs.step2 && qs.step3 && qs.step4;
    if (allDone) return '';

    const steps = [
      { key: 'step1', label: 'Link workspace folder', icon: '📁', done: qs.step1, action: `Router.navigate('repo')`, actionLabel: 'Link →' },
      { key: 'step2', label: 'Connect an MCP server', icon: '🔌', done: qs.step2, action: `Router.navigate('mcp')`, actionLabel: 'Connect →' },
      { key: 'step3', label: 'Enable a template agent', icon: '🤖', done: qs.step3, action: `Router.navigate('agents')`, actionLabel: 'Enable →' },
      { key: 'step4', label: 'Run your first workflow', icon: '▶', done: qs.step4, action: `Router.navigate('run')`, actionLabel: 'Run →' }
    ];
    const doneCount = steps.filter(s => s.done).length;

    return `
      <div style="background:linear-gradient(135deg,rgba(0,186,242,0.07),rgba(139,92,246,0.07));
                  border:1px solid var(--border-soft);border-radius:var(--r-lg);padding:16px 20px;margin-bottom:24px;">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;flex-wrap:wrap;gap:8px;">
          <div>
            <div style="font-weight:700;font-size:14px;">⚡ Quick Setup — ${doneCount}/4 complete</div>
            <div style="font-size:12px;color:var(--text-muted);">Complete these steps to start using PMHQ</div>
          </div>
          <div style="background:var(--surface-3);border-radius:20px;height:6px;width:160px;overflow:hidden;">
            <div style="height:100%;width:${doneCount * 25}%;background:linear-gradient(90deg,var(--cyan),var(--green));border-radius:20px;transition:width 0.4s;"></div>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;">
          ${steps.map((s, i) => `
            <div style="display:flex;align-items:center;gap:10px;padding:10px 12px;
                         background:${s.done ? 'var(--green-dim)' : 'var(--surface-2)'};
                         border:1px solid ${s.done ? 'rgba(0,200,150,0.25)' : 'var(--border-subtle)'};
                         border-radius:var(--r-md);cursor:${s.done ? 'default' : 'pointer'};"
                 onclick="${s.done ? '' : s.action}">
              <div style="width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center;
                           background:${s.done ? 'var(--green)' : 'var(--surface-4)'};font-size:11px;font-weight:700;flex-shrink:0;
                           color:${s.done ? 'white' : 'var(--text-faint)'};">
                ${s.done ? '✓' : (i + 1)}
              </div>
              <div style="flex:1;min-width:0;">
                <div style="font-size:12.5px;font-weight:600;${s.done ? 'text-decoration:line-through;color:var(--text-muted);' : ''}">${s.label}</div>
              </div>
              ${!s.done ? `<span style="font-size:11px;color:var(--cyan);font-weight:600;white-space:nowrap;">${s.actionLabel}</span>` : ''}
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function render() {
    const state = Store.getState();
    const stats = Store.getStats();
    const hasAnyActivity = state.runHistory.some(r => r.timestamp === 'Just now') || stats.activeAgents > 0;

    return `
      <!-- Download Prompts (global, shown across pages) -->
      <div id="pmhq-dl-prompts" style="margin-bottom:0;"></div>

      <!-- ── Quick Setup Checklist (PRD v1.2) ── -->
      ${renderQuickSetup(state.quickSetup, stats)}

      <!-- ── Repo Linking Banner ── -->
      ${!state.repoLinked ? `
      <div style="background:linear-gradient(135deg,rgba(0,186,242,0.08),rgba(139,92,246,0.08));
                  border:1px solid var(--border-soft);border-radius:var(--r-lg);padding:16px 20px;
                  display:flex;align-items:center;justify-content:space-between;margin-bottom:24px;
                  flex-wrap:wrap;gap:12px;">
        <div style="display:flex;align-items:center;gap:12px;">
          <span style="font-size:24px;">🔗</span>
          <div>
            <div style="font-weight:700;font-size:14px;">Link your repo to unlock the full PMHQ experience</div>
            <div style="font-size:12.5px;color:var(--text-muted);">Surface existing agents, skills & workflows from your local or GitHub repo</div>
          </div>
        </div>
        <button class="btn btn-primary btn-sm" onclick="Router.navigate('repo')">Link Repo →</button>
      </div>
      ` : `
      <div style="background:var(--green-dim);border:1px solid rgba(0,200,150,0.25);border-radius:var(--r-lg);
                  padding:12px 20px;display:flex;align-items:center;gap:10px;margin-bottom:24px;flex-wrap:wrap;justify-content:space-between;">
        <div style="display:flex;align-items:center;gap:10px;">
          <span>✅</span>
          <span style="font-size:13px;color:var(--green);font-weight:600;">
            Repo linked: <strong>${UI.escapeHTML(state.repoName)}</strong>
          </span>
        </div>
        <button class="btn btn-ghost btn-sm" onclick="Store.unlinkRepo();DashboardPage.init()">Unlink</button>
      </div>
      `}

      <!-- ── Stat Cards ── -->
      <div class="grid-4 mb-6">
        <div class="stat-card">
          <div class="stat-card-accent" style="background:linear-gradient(90deg,var(--cyan),var(--blue))"></div>
          <div class="stat-label">Active Agents</div>
          <div class="stat-value" style="color:var(--cyan)">${stats.activeAgents}</div>
          <div class="stat-change up">↑ of ${stats.totalAgents} total</div>
          <div class="stat-icon">🤖</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-accent" style="background:linear-gradient(90deg,var(--green),#00A878)"></div>
          <div class="stat-label">Active Workflows</div>
          <div class="stat-value" style="color:var(--green)">${stats.activeWorkflows}</div>
          <div class="stat-change up">↑ of ${stats.totalWorkflows} total</div>
          <div class="stat-icon">⚙️</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-accent" style="background:linear-gradient(90deg,var(--purple),#7C3AED)"></div>
          <div class="stat-label">MCP Servers</div>
          <div class="stat-value" style="color:var(--purple)">${stats.connectedMCP}</div>
          <div class="stat-change">Connected · ${stats.totalTools} tools</div>
          <div class="stat-icon">🔌</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-accent" style="background:linear-gradient(90deg,var(--yellow),var(--orange))"></div>
          <div class="stat-label">Success Rate</div>
          <div class="stat-value" style="color:var(--yellow)">${stats.successRate}%</div>
          <div class="stat-change up">↑ Across ${stats.totalRuns} runs</div>
          <div class="stat-icon">📊</div>
        </div>
      </div>

      <!-- ── Empty state for new users (PRD v1.2 §9.9) ── -->
      ${stats.connectedMCP === 0 && stats.activeAgents === 0 ? `
      <div class="callout callout-info" style="margin-bottom:20px;">
        <div class="callout-title">🚀 Nothing is running yet — connect an MCP server to get started</div>
        <p>Configure your first MCP server to unlock agents, workflows, and automations.</p>
        <button class="btn btn-primary btn-sm" onclick="Router.navigate('mcp')" style="margin-top:8px;">🔌 Go to MCP Servers</button>
      </div>
      ` : ''}

      <!-- ── Main Grid ── -->
      <div style="display:grid;grid-template-columns:1fr 340px;gap:20px;margin-bottom:20px;">

        <!-- Left: 7-day Activity Chart -->
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Workflow Activity — Last 7 Days</div>
              <div class="card-subtitle">Runs, success rate, and token usage by day</div>
            </div>
            <div class="tabs">
              <button class="tab-btn active">Runs</button>
              <button class="tab-btn">Tokens</button>
            </div>
          </div>
          <canvas id="activityChart" height="180"></canvas>
        </div>

        <!-- Right: Quick Run Panel -->
        <div class="card">
          <div class="card-header">
            <div>
              <div class="card-title">Quick Run</div>
              <div class="card-subtitle">Execute workflow manually</div>
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Workflow</label>
            <select class="form-select" id="qr-workflow">
              ${state.workflows.filter(w => w.status === 'active').map(w =>
                `<option value="${w.id}">${UI.escapeHTML(w.name)}</option>`
              ).join('') || '<option disabled>— Activate a workflow first —</option>'}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">Agent Override <span style="color:var(--text-faint)">(optional)</span></label>
            <select class="form-select">
              <option value="">— Use workflow default —</option>
              ${state.agents.filter(a => a.status === 'active').map(a =>
                `<option value="${a.id}">${UI.escapeHTML(a.name)}</option>`
              ).join('')}
            </select>
          </div>
          <button class="btn btn-primary w-full" onclick="Router.navigate('run');setTimeout(RunConsolePage.runFlow, 300)">
            ▶ Run Now
          </button>
          <button class="btn btn-ghost w-full mt-2" onclick="Router.navigate('run')">
            Open Run Console
          </button>
        </div>
      </div>

      <!-- ── Bottom Row ── -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;">

        <!-- Recent Runs -->
        <div class="card">
          <div class="card-header">
            <div class="card-title">Recent Runs</div>
            <button class="btn btn-ghost btn-sm" onclick="Router.navigate('run')">View All</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${state.runHistory.slice(0, 5).map(run => `
              <div style="display:flex;align-items:center;gap:10px;padding:9px 12px;
                          background:var(--surface-1);border-radius:var(--r-md);
                          border:1px solid var(--border-subtle);">
                <span style="font-size:16px;">${run.status === 'success' ? '✅' : '❌'}</span>
                <div style="flex:1;min-width:0;">
                  <div style="font-size:12.5px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
                    ${UI.escapeHTML(run.workflow)}
                  </div>
                  <div style="font-size:11px;color:var(--text-muted);">${UI.escapeHTML(run.timestamp)} · ${run.duration}</div>
                </div>
                <div style="font-size:11px;color:var(--text-muted);white-space:nowrap;">${UI.formatNumber(run.tokens)} tok</div>
              </div>
            `).join('')}
          </div>
        </div>

        <!-- Active Agents Quick View -->
        <div class="card">
          <div class="card-header">
            <div class="card-title">Active Agents</div>
            <button class="btn btn-ghost btn-sm" onclick="Router.navigate('agents')">Manage</button>
          </div>
          <div style="display:flex;flex-direction:column;gap:8px;">
            ${state.agents.filter(a => a.status === 'active').slice(0, 4).map(agent => `
              <div style="display:flex;align-items:center;gap:10px;padding:9px 12px;
                          background:var(--surface-1);border-radius:var(--r-md);
                          border:1px solid var(--border-subtle);">
                <div style="width:32px;height:32px;background:var(--blue-dim);border:1px solid var(--border-soft);
                            border-radius:var(--r-sm);display:flex;align-items:center;justify-content:center;font-size:14px;">
                  🤖
                </div>
                <div style="flex:1;min-width:0;">
                  <div style="font-size:12.5px;font-weight:600;">${UI.escapeHTML(agent.name)}</div>
                  <div style="font-size:11px;color:var(--text-muted);">
                    ${UI.escapeHTML(agent.model.replace('claude-', '').replace('-', ' '))} · ${agent.runs} runs
                  </div>
                </div>
                <div style="font-size:10.5px;color:var(--text-muted);">${agent.last_run}</div>
              </div>
            `).join('') || '<div style="font-size:12.5px;color:var(--text-faint);padding:12px 0;text-align:center;">No active agents yet — activate one from the Agents page</div>'}
          </div>
        </div>
      </div>
    `;
  }

  function initChart() {
    const ctx = document.getElementById('activityChart');
    if (!ctx) return;
    if (chartInstance) { chartInstance.destroy(); }

    chartInstance = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        datasets: [
          {
            label: 'Runs',
            data: [12, 19, 8, 24, 17, 6, 14],
            backgroundColor: 'rgba(0,186,242,0.2)',
            borderColor: '#00BAF2',
            borderWidth: 1.5,
            borderRadius: 6,
          },
          {
            label: 'Success',
            data: [12, 18, 8, 23, 16, 6, 14],
            backgroundColor: 'rgba(0,200,150,0.15)',
            borderColor: '#00C896',
            borderWidth: 1.5,
            borderRadius: 6,
          }
        ]
      },
      options: {
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: true,
            labels: { color: '#6A7A94', font: { size: 11 }, boxWidth: 10, padding: 12 }
          }
        },
        scales: {
          x: { grid: { color: 'rgba(0,186,242,0.06)' }, ticks: { color: '#6A7A94', font: { size: 11 } } },
          y: { grid: { color: 'rgba(0,186,242,0.06)' }, ticks: { color: '#6A7A94', font: { size: 11 } }, beginAtZero: true }
        }
      }
    });
  }

  function init() {
    const el = document.getElementById('page-dashboard');
    if (!el) return;
    el.innerHTML = render();
    setTimeout(initChart, 100);
  }

  return { init, render };
})();

window.DashboardPage = DashboardPage;
