/**
 * PMHQ — State Management & Data Layer
 * Version: 1.1 | May 2026
 *
 * Architecture: Local-first, session-only storage.
 * - All new agents/skills/rules default to INACTIVE.
 * - Activating any item auto-saves it to the PMHQ Files virtual folder.
 * - Repo is a real folder (not ZIP); named after the uploaded folder.
 * - PMHQ Files folder holds all user-activated & user-created items.
 */

'use strict';

// ═══════════════════════════════════
// SEED DATA (Templates — all inactive by default for user)
// ═══════════════════════════════════

const SEED_AGENTS = [
  {
    id: 'agent-001', name: 'Sprint Analyst',
    description: 'Fetches Jira sprint data, identifies blockers, and generates standup summaries with velocity insights.',
    model: 'claude-sonnet-4-6', status: 'inactive',
    tags: ['jira', 'standup', 'analytics'], tools: ['jira_mcp', 'slack_mcp'],
    skills: ['sprint-analysis', 'jira-formatting'], temperature: 0.3, max_tokens: 2048,
    source: 'template', runs: 47, last_run: '2 min ago',
    system_prompt: 'You are a Jira sprint analyst. When given sprint data, you:\n1. Count tickets by status (Done, In Progress, Blocked)\n2. Highlight P0/P1 blockers with IDs and owners\n3. Calculate velocity vs target\n4. Close with 2-3 prioritized recommendations\n\nAlways be concise. Format output as structured Markdown.',
    savedToRepo: false
  },
  {
    id: 'agent-002', name: 'PRD Drafter',
    description: 'Transforms product briefs, research notes, and feature requests into structured PRD documents.',
    model: 'claude-opus-4-6', status: 'inactive',
    tags: ['writing', 'prd', 'documentation'], tools: ['notion_mcp'],
    skills: ['prd-writing', 'technical-writing'], temperature: 0.7, max_tokens: 4096,
    source: 'template', runs: 23, last_run: '1 hr ago',
    system_prompt: 'You are an expert Product Manager specializing in writing clear, comprehensive PRDs. Transform raw input into structured Product Requirement Documents with: Problem Statement, User Personas, Goals & Metrics, Feature Scope, and Technical Considerations.',
    savedToRepo: false
  },
  {
    id: 'agent-003', name: 'Merchant Insights Analyst',
    description: 'Analyzes merchant transaction data, payment mode distribution, and identifies drop-off patterns.',
    model: 'claude-sonnet-4-6', status: 'inactive',
    tags: ['analytics', 'fintech', 'merchant'], tools: ['mixpanel_mcp'],
    skills: ['data-analysis', 'fintech-metrics'], temperature: 0.2, max_tokens: 2048,
    source: 'template', runs: 89, last_run: '10 min ago',
    system_prompt: 'You are a fintech analytics expert specializing in merchant payment data. Analyze transaction patterns, identify anomalies, and provide actionable insights for payment acceptance optimization.',
    savedToRepo: false
  },
  {
    id: 'agent-004', name: 'Sprint Retro Facilitator',
    description: 'Guides retrospective analysis with What Went Well / What Did Not / Action Items structure.',
    model: 'claude-sonnet-4-6', status: 'inactive',
    tags: ['jira', 'retro', 'team'], tools: ['jira_mcp', 'notion_mcp'],
    skills: ['sprint-analysis'], temperature: 0.6, max_tokens: 1536,
    source: 'template', runs: 12, last_run: '3 days ago',
    system_prompt: 'You facilitate sprint retrospectives. Structure output as: What Went Well, What Did Not, Action Items (with owners and deadlines). Keep tone constructive and forward-looking.',
    savedToRepo: false
  },
  {
    id: 'agent-005', name: 'UPI Flow Validator',
    description: 'Validates UPI payment flows against NPCI guidelines and checks for edge cases in merchant integration.',
    model: 'claude-haiku-4-5', status: 'inactive',
    tags: ['upi', 'payments', 'validation'], tools: [],
    skills: ['payment-protocols'], temperature: 0.1, max_tokens: 1024,
    source: 'template', runs: 156, last_run: '5 min ago',
    system_prompt: 'You are a UPI payment flow validator. Check integrations against NPCI guidelines, identify edge cases, and provide compliance recommendations.',
    savedToRepo: false
  }
];

const SEED_WORKFLOWS = [
  {
    id: 'wf-001', name: 'Daily Standup Summary',
    description: 'Runs at 9 AM daily — fetches Sprint 42 tickets, generates blockers report, posts to #standup-bot Slack.',
    trigger: 'schedule', trigger_config: '0 9 * * MON-FRI', status: 'inactive',
    steps: [
      { id: 's1', agent: 'Sprint Analyst', action: 'fetch_sprint_data', order: 1 },
      { id: 's2', agent: 'Sprint Analyst', action: 'generate_summary', order: 2 },
      { id: 's3', agent: null, action: 'post_to_slack', order: 3 }
    ],
    last_run: '09:00 AM today', last_status: 'success', runs_total: 47, avg_duration: '4.8s',
    source: 'template', savedToRepo: false
  },
  {
    id: 'wf-002', name: 'PRD Review Request',
    description: 'Triggered when a Notion page tagged PRD is updated — runs PRD quality check, notifies stakeholders.',
    trigger: 'webhook', trigger_config: 'notion.page.updated', status: 'inactive',
    steps: [
      { id: 's1', agent: 'PRD Drafter', action: 'quality_check', order: 1 },
      { id: 's2', agent: null, action: 'notify_stakeholders', order: 2 }
    ],
    last_run: '2 hr ago', last_status: 'success', runs_total: 18, avg_duration: '12.3s',
    source: 'template', savedToRepo: false
  },
  {
    id: 'wf-003', name: 'Weekly Merchant Analytics Digest',
    description: 'Every Monday — pulls 7-day transaction data, generates insights, sends to product team.',
    trigger: 'schedule', trigger_config: '0 8 * * MON', status: 'inactive',
    steps: [
      { id: 's1', agent: 'Merchant Insights Analyst', action: 'pull_transactions', order: 1 },
      { id: 's2', agent: 'Merchant Insights Analyst', action: 'generate_digest', order: 2 },
      { id: 's3', agent: null, action: 'send_email', order: 3 }
    ],
    last_run: 'Monday 8:00 AM', last_status: 'success', runs_total: 12, avg_duration: '23.1s',
    source: 'template', savedToRepo: false
  },
  {
    id: 'wf-004', name: 'Sprint Start Prep',
    description: 'Triggered when a new sprint is created in Jira — auto-assigns unpointed tickets and drafts sprint goals.',
    trigger: 'jira_event', trigger_config: 'sprint.created', status: 'inactive',
    steps: [
      { id: 's1', agent: 'Sprint Analyst', action: 'audit_backlog', order: 1 },
      { id: 's2', agent: 'PRD Drafter', action: 'draft_sprint_goals', order: 2 }
    ],
    last_run: '5 days ago', last_status: 'error', runs_total: 5, avg_duration: '18.6s',
    source: 'template', savedToRepo: false
  }
];

// PRD v1.2: All MCP servers default to "disabled" — no connection attempted until credentials saved + toggle on
const SEED_MCP_SERVERS = [
  { id: 'mcp-001', name: 'Jira MCP', icon: '🎯', transport: 'stdio', command: 'npx -y @modelcontextprotocol/server-jira', status: 'disabled', tools_count: 0, env_vars: ['JIRA_BASE_URL', 'JIRA_EMAIL', 'JIRA_API_TOKEN'], category: 'pm-tools', credentialsSaved: false, enabled: false },
  { id: 'mcp-002', name: 'Slack MCP', icon: '💬', transport: 'stdio', command: 'npx -y @modelcontextprotocol/server-slack', status: 'disabled', tools_count: 0, env_vars: ['SLACK_BOT_TOKEN', 'SLACK_WORKSPACE_ID'], category: 'communication', credentialsSaved: false, enabled: false },
  { id: 'mcp-003', name: 'GitHub MCP', icon: '🐙', transport: 'stdio', command: 'npx -y @modelcontextprotocol/server-github', status: 'disabled', tools_count: 0, env_vars: ['GITHUB_TOKEN'], category: 'developer', credentialsSaved: false, enabled: false },
  { id: 'mcp-004', name: 'Notion MCP', icon: '📝', transport: 'sse', command: 'https://mcp.notion.com/sse', status: 'disabled', tools_count: 0, env_vars: ['NOTION_API_KEY'], category: 'pm-tools', credentialsSaved: false, enabled: false },
  { id: 'mcp-005', name: 'Mixpanel MCP', icon: '📊', transport: 'sse', command: 'https://mcp.mixpanel.com/sse', status: 'disabled', tools_count: 0, env_vars: ['MIXPANEL_TOKEN', 'MIXPANEL_SECRET'], category: 'analytics', credentialsSaved: false, enabled: false },
  { id: 'mcp-006', name: 'Linear MCP', icon: '📐', transport: 'stdio', command: 'npx -y @modelcontextprotocol/server-linear', status: 'disabled', tools_count: 0, env_vars: ['LINEAR_API_KEY'], category: 'pm-tools', credentialsSaved: false, enabled: false }
];

// PRD v1.2: System Skills pre-loaded (6 minimum) — all disabled by default
const SEED_SKILLS = [
  { id: 'skill-001', name: 'sprint-analysis', description: 'Structured analysis of Jira sprint data including blockers, velocity, and recommendations', version: '1.0', tags: ['jira', 'standup'], source: 'system', status: 'inactive', author: 'PMHQ Team', content: '## Sprint Analysis Guidelines\n\nWhen analyzing sprint data, always:\n1. Start with the summary: total tickets, done, in progress, blocked\n2. Highlight P0/P1 blockers with ticket IDs and owners\n3. Calculate velocity vs. target\n4. Close with 2-3 prioritized recommendations' },
  { id: 'skill-002', name: 'prd-writing', description: 'Professional PRD structure with problem statement, personas, goals, and acceptance criteria', version: '1.0', tags: ['writing', 'prd'], source: 'system', status: 'inactive', author: 'PMHQ Team', content: '## PRD Writing Guidelines\n\nEvery PRD must contain:\n1. Problem Statement — what user pain are we solving?\n2. User Personas — who is affected?\n3. Goals & Success Metrics — measurable targets\n4. Feature Scope — what is in/out\n5. Acceptance Criteria — testable conditions' },
  { id: 'skill-003', name: 'ticket-triage', description: 'Fast ticket classification by priority, effort, and team routing for PM decision support', version: '1.0', tags: ['jira', 'triage'], source: 'system', status: 'inactive', author: 'PMHQ Team', content: '## Ticket Triage Guidelines\n\nClassify every ticket on:\n- Priority: P0 (critical), P1 (high), P2 (medium), P3 (low)\n- Effort: XS/S/M/L/XL story points\n- Team: Frontend, Backend, Infra, Data, Design\n- Action: Ship, Defer, Reject, Clarify' },
  { id: 'skill-004', name: 'data-analysis', description: 'Quantitative analysis framework for product metrics with statistical context and recommendations', version: '1.0', tags: ['analytics', 'data'], source: 'system', status: 'inactive', author: 'PMHQ Team', content: '## Data Analysis Guidelines\n\nFor every metric analysis:\n1. State the baseline and measurement period\n2. Calculate change (absolute + %) with confidence\n3. Identify correlation vs. causation explicitly\n4. Provide 3 hypothesis explanations\n5. Recommend one experiment to validate' },
  { id: 'skill-005', name: 'fintech-metrics', description: 'Merchant payment metrics: GMV, TPV, success rates, MDR, chargeback ratios, and settlement windows', version: '1.0', tags: ['fintech', 'payments', 'merchant'], source: 'system', status: 'inactive', author: 'PMHQ Team', content: '## Fintech Metrics Guidelines\n\nKey metrics to always track:\n- GMV: Gross Merchandise Value (total transaction volume)\n- TPV: Total Payment Value (net of refunds)\n- Success Rate: approved / total attempts × 100\n- MDR: Merchant Discount Rate (% fee charged)\n- Chargeback Ratio: chargebacks / total transactions' },
  { id: 'skill-006', name: 'standup-format', description: 'Daily standup output format: what was done, what is next, and blockers — concise and actionable', version: '1.0', tags: ['standup', 'communication'], source: 'system', status: 'inactive', author: 'PMHQ Team', content: '## Standup Format Guidelines\n\nFormat every standup as:\n**Yesterday:** (2-3 bullet points max)\n**Today:** (2-3 bullet points max)\n**Blockers:** (explicit list with owner and ETA, or "None")\n\nKeep the entire standup under 150 words.' }
];

const SEED_RULES = [
  {
    id: 'rule-001', name: 'Auto-tag Blocker Tickets', status: 'inactive',
    description: 'When a Jira ticket sits In Progress for > 48 hours, automatically add BLOCKER label and notify owner.',
    trigger: 'jira.ticket.stale', condition: 'ticket.status == "In Progress" && hours_elapsed > 48',
    action: 'jira.add_label("BLOCKER") + slack.notify(owner)', fires: 23, savedToRepo: false
  },
  {
    id: 'rule-002', name: 'Sprint Overload Alert', status: 'inactive',
    description: 'If a sprint has > 50 story points, alert the PM Lead via Slack with sprint breakdown.',
    trigger: 'jira.sprint.updated', condition: 'sprint.total_points > 50',
    action: 'slack.notify(pm_lead, sprint_summary)', fires: 5, savedToRepo: false
  },
  {
    id: 'rule-003', name: 'PRD Completeness Check', status: 'inactive',
    description: 'When a PRD Notion page is published, run completeness check and flag missing sections.',
    trigger: 'notion.page.published', condition: 'page.tags.includes("PRD")',
    action: 'agent.PRD_Drafter.quality_check(page)', fires: 11, savedToRepo: false
  },
  {
    id: 'rule-004', name: 'High-Value Merchant Alert', status: 'inactive',
    description: 'When a merchant GMV drops > 30% from 7-day average, trigger merchant health workflow.',
    trigger: 'analytics.metric.threshold', condition: 'merchant.gmv_drop_pct > 30',
    action: 'workflow.merchant_health_check(merchant_id)', fires: 0, savedToRepo: false
  }
];

const SEED_RUN_HISTORY = [
  { id: 'run-001', workflow: 'Daily Standup Summary', agent: 'Sprint Analyst', status: 'success', duration: '4.8s', tokens: 1247, timestamp: '09:00 AM today' },
  { id: 'run-002', workflow: 'PRD Review Request', agent: 'PRD Drafter', status: 'success', duration: '11.2s', tokens: 3441, timestamp: '08:45 AM today' },
  { id: 'run-003', workflow: 'Daily Standup Summary', agent: 'Sprint Analyst', status: 'success', duration: '5.1s', tokens: 1189, timestamp: 'Yesterday 09:00 AM' },
  { id: 'run-004', workflow: 'Sprint Start Prep', agent: 'Sprint Analyst', status: 'error', duration: '3.2s', tokens: 0, timestamp: '5 days ago' },
  { id: 'run-005', workflow: 'Weekly Merchant Analytics', agent: 'Merchant Insights Analyst', status: 'success', duration: '22.7s', tokens: 4892, timestamp: 'Monday 08:00 AM' }
];

const SEED_KANBAN = {
  project: 'PAY-Merchant Platform', sprint: 'Sprint 42',
  columns: [
    { id: 'backlog', name: 'Backlog', tickets: [
      { id: 'PAY-391', title: 'QR code deep link for POS terminal fallback', priority: 'medium', assignee: 'RS', points: 5 },
      { id: 'PAY-388', title: 'Merchant onboarding KYC API v2 migration', priority: 'high', assignee: 'AP', points: 8 }
    ]},
    { id: 'todo', name: 'To Do', tickets: [
      { id: 'PAY-393', title: 'UPI Lite integration for sub-₹500 txns', priority: 'high', assignee: 'MK', points: 13 },
      { id: 'PAY-394', title: 'EDC terminal heartbeat monitoring dashboard', priority: 'medium', assignee: 'PK', points: 5 }
    ]},
    { id: 'in_progress', name: 'In Progress', tickets: [
      { id: 'PAY-385', title: 'CardPay Tap & Pay success rate improvements', priority: 'critical', assignee: 'RS', points: 8 },
      { id: 'PAY-387', title: 'Merchant settlement reconciliation API', priority: 'high', assignee: 'AP', points: 13 },
      { id: 'PAY-389', title: 'Soundbox firmware v3.2 rollout coordination', priority: 'medium', assignee: 'NK', points: 3 }
    ]},
    { id: 'review', name: 'In Review', tickets: [
      { id: 'PAY-382', title: 'POS receipt email integration', priority: 'low', assignee: 'MK', points: 3 },
      { id: 'PAY-383', title: 'Merchant analytics dashboard v2', priority: 'medium', assignee: 'PK', points: 8 }
    ]},
    { id: 'done', name: 'Done', tickets: [
      { id: 'PAY-378', title: 'UPI AutoPay mandate flow fix for retry edge case', priority: 'critical', assignee: 'RS', points: 5 },
      { id: 'PAY-379', title: 'QR payment success webhook reliability', priority: 'high', assignee: 'AP', points: 8 },
      { id: 'PAY-380', title: 'Merchant portal login SSO with HDFC corporate', priority: 'medium', assignee: 'NK', points: 3 },
      { id: 'PAY-381', title: 'POS idle timeout UX improvement', priority: 'low', assignee: 'MK', points: 2 }
    ]}
  ]
};

// ═══════════════════════════════════
// PMHQ STORE
// ═══════════════════════════════════
const Store = (() => {
  let state = {
    agents:     [...SEED_AGENTS],
    workflows:  [...SEED_WORKFLOWS],
    mcpServers: [...SEED_MCP_SERVERS],
    rules:      [...SEED_RULES],
    runHistory: [...SEED_RUN_HISTORY],
    kanban:     { ...SEED_KANBAN },
    skills:     [...SEED_SKILLS],   // PRD v1.2: Skills Library

    // Knowledge Bases — one per system / product area
    knowledgeBases: [
      {
        id: 'kb-demo-001',
        name: 'UPI Switch Platform',
        system: 'Payment Aggregator',
        description: 'Core knowledge about UPI switch operations, success rates, MDR, and settlement flows.',
        color: 'cyan',
        entries: [
          {
            id: 'kbe-001', type: 'manual', title: 'UPI Success Rate Benchmarks',
            content: '# UPI Success Rate Benchmarks\n\nIndustry benchmark: 98%+ for tier-1 merchants.\n\nKey metrics to track:\n- Technical decline rate: <1%\n- Business decline rate: <2%\n- Timeout rate: <0.5%\n\nSuccess rate formula: (Approved / Total Attempts) × 100\n\nDrop below 97% triggers SLA breach.',
            tags: ['upi', 'metrics', 'sla'], createdAt: 'May 2026'
          },
          {
            id: 'kbe-002', type: 'manual', title: 'MDR Structure for Merchants',
            content: '# MDR (Merchant Discount Rate)\n\nMDR = fee charged to merchant per transaction.\n\nStandard rates:\n- QR (UPI): 0% (RBI mandate for small merchants)\n- Debit card: 0.4–0.9%\n- Credit card: 1.5–2.5%\n- Corporate card: 2.5%+\n\nRevenue model: PMHQ earns spread between MDR collected and interchange paid.',
            tags: ['mdr', 'revenue', 'pricing'], createdAt: 'May 2026'
          }
        ],
        linkedAgents: [], linkedSkills: ['fintech-metrics', 'data-analysis'], linkedRules: [],
        createdAt: 'May 2026'
      },
      {
        id: 'kb-demo-002',
        name: 'Paytm POS / EDC Terminal',
        system: 'POS Hardware',
        description: 'PAX A910S terminal knowledge — EMV, NFC, CardPay flows, deployment ops.',
        color: 'blue',
        entries: [
          {
            id: 'kbe-003', type: 'manual', title: 'CardPay (Tap & Pay) Flow',
            content: '# CardPay — Tap & Pay with Soundbox\n\nUser flow:\n1. Merchant enters amount on POS\n2. Customer taps NFC card on terminal\n3. EMV cryptogram generated (Tag 9F26)\n4. Auth request sent to acquirer\n5. Soundbox plays voice confirmation\n6. Merchant prints receipt\n\nKey EMV tags: 9F26 (AC), 5F20 (Cardholder Name), 57 (Track 2), 9C (Transaction Type)',
            tags: ['emv', 'nfc', 'cardpay', 'pos'], createdAt: 'May 2026'
          }
        ],
        linkedAgents: [], linkedSkills: ['sprint-analysis'], linkedRules: [],
        createdAt: 'May 2026'
      }
    ],

    // Repo state
    repoLinked:   false,
    repoName:     null,       // folder name (e.g. "my-agents-repo")
    repoTree:     [],         // flat list of { path, name, type:'file'|'folder', content? }
    envKeys:      [],

    // PRD v1.2: Workspace folder (File System Access API) — path stored in localStorage
    workspaceFolderLinked: false,
    workspaceFolderName:   null,

    // PRD v1.2: Unsynced changes tracking
    unsyncedChanges: 0,       // count of resources modified since last sync

    // PRD v1.2: Quick Setup checklist state
    isFirstVisit: true,
    quickSetup: {
      step1: false,  // Link workspace folder
      step2: false,  // Connect an MCP server
      step3: false,  // Enable a template agent
      step4: false   // Run your first workflow
    },

    // PMHQ Files — virtual folder for all user-activated & created items
    pmhqFiles: {
      agents:    [],   // { name, filename, content, updatedAt, synced }
      skills:    [],
      rules:     [],
      workflows: []
    },

    currentPage: 'dashboard',
    user: { name: 'Mahendra Suyel', initials: 'MS', role: 'Product Director · Fintech & Payments' }
  };

  const listeners = [];
  function subscribe(fn) { listeners.push(fn); return () => listeners.splice(listeners.indexOf(fn), 1); }
  function notify(event, data) { listeners.forEach(fn => fn(event, data, state)); }
  function getState() { return state; }
  function setState(updates) { state = { ...state, ...updates }; notify('state_changed', updates); }

  // ── PMHQ Files helpers ──

  function _saveAgentToRepo(agent) {
    const yaml = generateAgentYAML(agent);
    const filename = agent.name.toLowerCase().replace(/\s+/g, '-') + '.yaml';
    const existing = state.pmhqFiles.agents.findIndex(f => f.filename === filename);
    const entry = { name: agent.name, filename, content: yaml, updatedAt: new Date().toLocaleTimeString(), synced: false };
    if (existing >= 0) state.pmhqFiles.agents[existing] = entry;
    else state.pmhqFiles.agents.push(entry);
    state.unsyncedChanges++;
    notify('pmhq_files_updated', { type: 'agent', entry });
    // Trigger download prompt
    setTimeout(() => {
      if (typeof RepoPage_showDownloadPrompt === 'function') RepoPage_showDownloadPrompt('agent', entry.filename);
      else if (typeof window !== 'undefined' && window.RepoPage_showDownloadPrompt) window.RepoPage_showDownloadPrompt('agent', entry.filename);
    }, 50);
  }

  function _saveRuleToRepo(rule) {
    const yaml = generateRuleYAML(rule);
    const filename = rule.name.toLowerCase().replace(/\s+/g, '-') + '.yaml';
    const existing = state.pmhqFiles.rules.findIndex(f => f.filename === filename);
    const entry = { name: rule.name, filename, content: yaml, updatedAt: new Date().toLocaleTimeString(), synced: false };
    if (existing >= 0) state.pmhqFiles.rules[existing] = entry;
    else state.pmhqFiles.rules.push(entry);
    state.unsyncedChanges++;
    notify('pmhq_files_updated', { type: 'rule', entry });
    setTimeout(() => { if (window.RepoPage_showDownloadPrompt) window.RepoPage_showDownloadPrompt('rule', entry.filename); }, 50);
  }

  function _saveWorkflowToRepo(wf) {
    const yaml = generateWorkflowYAML(wf);
    const filename = wf.name.toLowerCase().replace(/\s+/g, '-') + '.yaml';
    const existing = state.pmhqFiles.workflows.findIndex(f => f.filename === filename);
    const entry = { name: wf.name, filename, content: yaml, updatedAt: new Date().toLocaleTimeString(), synced: false };
    if (existing >= 0) state.pmhqFiles.workflows[existing] = entry;
    else state.pmhqFiles.workflows.push(entry);
    state.unsyncedChanges++;
    notify('pmhq_files_updated', { type: 'workflow', entry });
    setTimeout(() => { if (window.RepoPage_showDownloadPrompt) window.RepoPage_showDownloadPrompt('workflow', entry.filename); }, 50);
  }

  function _removeAgentFromRepo(agent) {
    const filename = agent.name.toLowerCase().replace(/\s+/g, '-') + '.yaml';
    state.pmhqFiles.agents = state.pmhqFiles.agents.filter(f => f.filename !== filename);
    notify('pmhq_files_updated', { type: 'agent_removed' });
  }

  function _removeRuleFromRepo(rule) {
    const filename = rule.name.toLowerCase().replace(/\s+/g, '-') + '.yaml';
    state.pmhqFiles.rules = state.pmhqFiles.rules.filter(f => f.filename !== filename);
    notify('pmhq_files_updated', { type: 'rule_removed' });
  }

  function _removeWorkflowFromRepo(wf) {
    const filename = wf.name.toLowerCase().replace(/\s+/g, '-') + '.yaml';
    state.pmhqFiles.workflows = state.pmhqFiles.workflows.filter(f => f.filename !== filename);
    notify('pmhq_files_updated', { type: 'workflow_removed' });
  }

  // ── Agent CRUD ──
  function addAgent(agent) {
    const newAgent = {
      ...agent,
      id: 'agent-' + Date.now(),
      source: 'portal',
      runs: 0,
      last_run: 'Never',
      status: 'inactive',   // ALWAYS inactive on creation
      savedToRepo: false
    };
    state.agents.push(newAgent);
    notify('agent_created', newAgent);
    return newAgent;
  }

  function updateAgent(id, updates) {
    const idx = state.agents.findIndex(a => a.id === id);
    if (idx < 0) return null;
    const wasActive = state.agents[idx].status === 'active';
    state.agents[idx] = { ...state.agents[idx], ...updates };
    const agent = state.agents[idx];
    // If still active after edit, re-save to repo
    if (agent.status === 'active') _saveAgentToRepo(agent);
    notify('agent_updated', agent);
    return agent;
  }

  function deleteAgent(id) {
    const agent = state.agents.find(a => a.id === id);
    if (agent) _removeAgentFromRepo(agent);
    state.agents = state.agents.filter(a => a.id !== id);
    notify('agent_deleted', { id });
    return true;
  }

  function toggleAgent(id) {
    const agent = state.agents.find(a => a.id === id);
    if (!agent) return;
    agent.status = agent.status === 'active' ? 'inactive' : 'active';
    agent.savedToRepo = agent.status === 'active';
    if (agent.status === 'active') {
      _saveAgentToRepo(agent);
      // Quick setup step 3
      state.quickSetup.step3 = true;
      notify('quicksetup_updated', state.quickSetup);
    } else {
      _removeAgentFromRepo(agent);
    }
    notify('agent_updated', agent);
    return agent;
  }

  // ── Workflow CRUD ──
  function addWorkflow(wf) {
    const newWf = {
      ...wf, id: 'wf-' + Date.now(),
      status: 'inactive',  // always inactive on creation
      last_run: 'Never', last_status: null, runs_total: 0, avg_duration: '—',
      source: 'portal', savedToRepo: false
    };
    state.workflows.push(newWf);
    notify('workflow_created', newWf);
    return newWf;
  }

  function toggleWorkflow(id) {
    const wf = state.workflows.find(w => w.id === id);
    if (!wf) return;
    if (wf.status === 'active') { wf.status = 'paused'; _removeWorkflowFromRepo(wf); }
    else if (wf.status === 'paused' || wf.status === 'inactive') { wf.status = 'active'; _saveWorkflowToRepo(wf); }
    wf.savedToRepo = wf.status === 'active';
    notify('workflow_updated', wf);
    return wf;
  }

  // ── Rules CRUD ──
  function addRule(rule) {
    const newRule = {
      ...rule, id: 'rule-' + Date.now(),
      status: 'inactive', fires: 0, savedToRepo: false
    };
    state.rules.push(newRule);
    notify('rule_created', newRule);
    return newRule;
  }

  function toggleRule(id) {
    const rule = state.rules.find(r => r.id === id);
    if (!rule) return;
    rule.status = rule.status === 'active' ? 'inactive' : 'active';
    rule.savedToRepo = rule.status === 'active';
    if (rule.status === 'active') _saveRuleToRepo(rule);
    else _removeRuleFromRepo(rule);
    notify('rule_updated', rule);
    return rule;
  }

  // ── MCP — PRD v1.2: disabled-by-default, credential dialog, enable toggle ──
  function saveMCPCredentials(id, envValues) {
    const mcp = state.mcpServers.find(m => m.id === id);
    if (!mcp) return;
    if (!mcp.envValues) mcp.envValues = {};
    Object.assign(mcp.envValues, envValues);
    mcp.credentialsSaved = true;
    mcp.status = 'credentials_saved';  // credentials saved but not yet enabled
    try { sessionStorage.setItem(`pmhq_mcp_${id}`, JSON.stringify(mcp.envValues)); } catch(_) {}
    notify('mcp_credentials_saved', mcp);
    // Track quick setup step 2
    _checkQuickSetupStep2();
    return mcp;
  }

  function enableMCP(id) {
    const mcp = state.mcpServers.find(m => m.id === id);
    if (!mcp || !mcp.credentialsSaved) return null;
    mcp.enabled = true;
    mcp.status = 'connected';
    mcp.tools_count = Math.floor(Math.random() * 15) + 5;
    notify('mcp_connected', mcp);
    _checkQuickSetupStep2();
    return mcp;
  }

  function disableMCP(id) {
    const mcp = state.mcpServers.find(m => m.id === id);
    if (!mcp) return;
    mcp.enabled = false;
    mcp.status = mcp.credentialsSaved ? 'credentials_saved' : 'disabled';
    mcp.tools_count = 0;
    notify('mcp_disabled', mcp);
    return mcp;
  }

  function connectMCP(id) {
    // Legacy — delegates to enableMCP for new flow
    return enableMCP(id);
  }

  function disconnectMCP(id) {
    const mcp = state.mcpServers.find(m => m.id === id);
    if (!mcp) return;
    mcp.status = 'disabled';
    mcp.enabled = false;
    mcp.credentialsSaved = false;
    mcp.envValues = {};
    mcp.tools_count = 0;
    notify('mcp_disconnected', mcp);
    return mcp;
  }

  // Import MCP servers from Claude Desktop or Cursor config — all default to disabled
  function importMCPConfig(configJson) {
    try {
      const cfg = typeof configJson === 'string' ? JSON.parse(configJson) : configJson;
      const servers = cfg.mcpServers || cfg;
      let imported = 0;
      Object.entries(servers).forEach(([key, val]) => {
        const existing = state.mcpServers.find(m => m.name.toLowerCase().replace(/\s+/g,'-') === key);
        if (!existing) {
          state.mcpServers.push({
            id: 'mcp-imported-' + Date.now() + '-' + imported,
            name: key.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
            icon: '🔌',
            transport: val.url ? 'sse' : 'stdio',
            command: val.url || ([val.command, ...(val.args || [])].join(' ')),
            status: 'disabled',  // PRD v1.2: always disabled on import
            tools_count: 0,
            env_vars: Object.keys(val.env || {}),
            category: 'imported',
            credentialsSaved: false,
            enabled: false,
            source: 'imported'
          });
          imported++;
        }
      });
      notify('mcp_imported', { count: imported });
      return imported;
    } catch(e) { return 0; }
  }

  function _checkQuickSetupStep2() {
    if (state.mcpServers.some(m => m.status === 'connected')) {
      state.quickSetup.step2 = true;
      notify('quicksetup_updated', state.quickSetup);
    }
  }

  // ── Workspace Folder — PRD v1.2 ──
  function linkWorkspaceFolder(folderName) {
    state.workspaceFolderLinked = true;
    state.workspaceFolderName = folderName;
    state.quickSetup.step1 = true;
    try { localStorage.setItem('pmhq_workspace_folder', folderName); } catch(_) {}
    notify('workspace_folder_linked', { folderName });
    notify('quicksetup_updated', state.quickSetup);
  }

  function unlinkWorkspaceFolder() {
    state.workspaceFolderLinked = false;
    state.workspaceFolderName = null;
    try { localStorage.removeItem('pmhq_workspace_folder'); } catch(_) {}
    notify('workspace_folder_unlinked', {});
  }

  // ── Skills CRUD — PRD v1.2 ──
  function addSkill(skill) {
    const newSkill = {
      ...skill,
      id: 'skill-' + Date.now(),
      source: 'custom',
      status: 'inactive',
      version: skill.version || '1.0'
    };
    state.skills.push(newSkill);
    state.unsyncedChanges++;
    notify('skill_created', newSkill);
    return newSkill;
  }

  function updateSkill(id, updates) {
    const idx = state.skills.findIndex(s => s.id === id);
    if (idx < 0) return null;
    state.skills[idx] = { ...state.skills[idx], ...updates };
    state.unsyncedChanges++;
    notify('skill_updated', state.skills[idx]);
    return state.skills[idx];
  }

  function deleteSkill(id) {
    state.skills = state.skills.filter(s => s.id !== id);
    notify('skill_deleted', { id });
    return true;
  }

  // Generate SKILL.md content per strict schema
  function generateSkillMD(skill) {
    return `---\nname: ${skill.name}\ndescription: ${skill.description}\nversion: "${skill.version || '1.0'}"\n${skill.tags && skill.tags.length ? 'tags:\n' + skill.tags.map(t => '  - ' + t).join('\n') + '\n' : ''}${skill.author ? 'author: ' + skill.author + '\n' : ''}---\n\n${skill.content || ''}\n`;
  }

  // PRD v1.2: Sync preview — returns what would be written
  function getSyncPreview() {
    const all = [
      ...state.pmhqFiles.agents,
      ...state.pmhqFiles.rules,
      ...state.pmhqFiles.workflows,
      ...state.pmhqFiles.skills
    ];
    const newFiles = all.filter(f => !f.synced);
    const modFiles = all.filter(f => f.synced);
    return { newCount: newFiles.length, modCount: modFiles.length, files: all };
  }

  // PRD v1.2: Mark all files as synced and reset unsyncedChanges
  function markAllSynced() {
    ['agents','rules','workflows','skills'].forEach(type => {
      state.pmhqFiles[type].forEach(f => { f.synced = true; });
    });
    state.unsyncedChanges = 0;
    notify('sync_complete', {});
  }
  function linkRepo(folderName, tree) {
    // tree: array of { path, name, type, content? }
    state.repoLinked = true;
    state.repoName = folderName;
    state.repoTree = tree || [];
    // Also set as workspace folder (PRD v1.2)
    if (!state.workspaceFolderLinked) {
      state.workspaceFolderLinked = true;
      state.workspaceFolderName = folderName;
      try { localStorage.setItem('pmhq_workspace_folder', folderName); } catch(_) {}
    }
    state.quickSetup.step1 = true;
    notify('repo_linked', { folderName, tree: state.repoTree });
    notify('quicksetup_updated', state.quickSetup);
  }

  function unlinkRepo() {
    state.repoLinked = false;
    state.repoName = null;
    state.repoTree = [];
    notify('repo_unlinked', {});
  }

  // ── Run Log ──
  function addRunLog(entry) {
    const log = { id: 'run-' + Date.now(), timestamp: 'Just now', ...entry };
    state.runHistory.unshift(log);
    // Quick setup step 4
    state.quickSetup.step4 = true;
    state.isFirstVisit = false;
    notify('run_logged', log);
    notify('quicksetup_updated', state.quickSetup);
    return log;
  }

  // ── Derived Stats ──
  function getStats() {
    const { agents, workflows, mcpServers, rules, runHistory, pmhqFiles } = state;
    const pmhqFileCount = pmhqFiles.agents.length + pmhqFiles.skills.length + pmhqFiles.rules.length + pmhqFiles.workflows.length;
    return {
      activeAgents:    agents.filter(a => a.status === 'active').length,
      totalAgents:     agents.length,
      activeWorkflows: workflows.filter(w => w.status === 'active').length,
      totalWorkflows:  workflows.length,
      connectedMCP:    mcpServers.filter(m => m.status === 'connected').length,
      totalMCP:        mcpServers.length,
      totalRuns:       runHistory.length,
      successRate:     Math.round(runHistory.filter(r => r.status === 'success').length / Math.max(runHistory.length, 1) * 100),
      activeRules:     rules.filter(r => r.status === 'active').length,
      totalTools:      mcpServers.filter(m => m.status === 'connected').reduce((s, m) => s + m.tools_count, 0),
      pmhqFileCount
    };
  }

  // ── YAML / MD Generators ──
  function generateAgentYAML(agent) {
    return `# PMHQ Files/agents/${agent.name.toLowerCase().replace(/\s+/g,'-')}.yaml
# Auto-generated by PMHQ Portal v1.1 — activated ${new Date().toLocaleDateString()}
name: ${agent.name}
description: ${agent.description}
version: "1.0"
model: ${agent.model}
max_tokens: ${agent.max_tokens || 1024}
temperature: ${agent.temperature || 0.5}
status: ${agent.status}
skills:${agent.skills && agent.skills.length ? '\n' + agent.skills.map(s => '  - ' + s).join('\n') : ' []'}
tools:${agent.tools && agent.tools.length ? '\n' + agent.tools.map(t => '  - ' + t).join('\n') : ' []'}
tags:${agent.tags && agent.tags.length ? '\n' + agent.tags.map(t => '  - ' + t).join('\n') : ' []'}
system_prompt: |
${(agent.system_prompt || '').split('\n').map(l => '  ' + l).join('\n')}
`;
  }

  function generateRuleYAML(rule) {
    return `# PMHQ Files/rules/${rule.name.toLowerCase().replace(/\s+/g,'-')}.yaml
# Auto-generated by PMHQ Portal v1.1 — activated ${new Date().toLocaleDateString()}
name: ${rule.name}
description: ${rule.description}
version: "1.0"
status: ${rule.status}
trigger: ${rule.trigger}
condition: "${rule.condition}"
action: "${rule.action}"
`;
  }

  function generateWorkflowYAML(wf) {
    return `# PMHQ Files/workflows/${wf.name.toLowerCase().replace(/\s+/g,'-')}.yaml
# Auto-generated by PMHQ Portal v1.1 — activated ${new Date().toLocaleDateString()}
name: ${wf.name}
description: ${wf.description || ''}
version: "1.0"
status: ${wf.status}
trigger:
  type: ${wf.trigger}
  config: "${wf.trigger_config || ''}"
steps:
${(wf.steps || []).map(s => `  - order: ${s.order}\n    agent: ${s.agent || 'none'}\n    action: ${s.action}`).join('\n')}
`;
  }

  // ── Download helper — actually triggers browser save dialog ──
  function downloadPMHQFile(type, filename) {
    const files = state.pmhqFiles[type];
    if (!files) { console.warn('Unknown type:', type); return; }
    const file = files.find(f => f.filename === filename);
    if (!file) { console.warn('File not found:', filename, 'in', type, files); return; }
    _triggerDownload(file.content, filename, 'text/plain');
  }

  function _triggerDownload(content, filename, mimeType) {
    try {
      const blob = new Blob([content], { type: mimeType || 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      // Cleanup after short delay
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 500);
    } catch(e) {
      console.error('Download failed:', e);
    }
  }

  // Save MCP config to .env file — for Cursor / Claude Desktop
  function downloadEnvFile() {
    const mcps = state.mcpServers.filter(m => m.status === 'connected');
    if (!mcps.length) return null;
    let lines = ['# PMHQ MCP Configuration', '# Generated: ' + new Date().toISOString(), '# Copy relevant vars to your .env or Claude Desktop config', ''];
    mcps.forEach(mcp => {
      lines.push(`# ${mcp.name} (${mcp.transport.toUpperCase()})`);
      if (mcp.transport === 'sse') lines.push(`MCP_${mcp.name.toUpperCase().replace(/\s+/g,'_')}_URL=${mcp.command}`);
      (mcp.env_vars || []).forEach(key => {
        const val = mcp.envValues && mcp.envValues[key] ? mcp.envValues[key] : '';
        lines.push(`${key}=${val}`);
      });
      lines.push('');
    });
    const content = lines.join('\n');
    _triggerDownload(content, '.env.pmhq', 'text/plain');
    return content;
  }

  // Save full Claude Desktop mcp.json
  function downloadMCPJson() {
    const mcps = state.mcpServers.filter(m => m.status === 'connected');
    const servers = {};
    mcps.forEach(mcp => {
      const key = mcp.name.toLowerCase().replace(/\s+/g, '-');
      if (mcp.transport === 'stdio') {
        const parts = mcp.command.split(' ');
        servers[key] = {
          command: parts[0],
          args: parts.slice(1),
          env: Object.fromEntries((mcp.env_vars||[]).map(k => [k, mcp.envValues?.[k] || '']))
        };
      } else {
        servers[key] = {
          url: mcp.command,
          env: Object.fromEntries((mcp.env_vars||[]).map(k => [k, mcp.envValues?.[k] || '']))
        };
      }
    });
    const content = JSON.stringify({ mcpServers: servers }, null, 2);
    _triggerDownload(content, 'claude_desktop_config.json', 'application/json');
    return content;
  }

  // Sync all PMHQ files as a ZIP-like download (individual files)
  function syncAllFiles() {
    const all = [
      ...state.pmhqFiles.agents,
      ...state.pmhqFiles.rules,
      ...state.pmhqFiles.workflows,
      ...state.pmhqFiles.skills
    ];
    if (!all.length) return 0;
    // Download each file with a short stagger so browser doesn't block
    all.forEach((file, i) => {
      setTimeout(() => _triggerDownload(file.content, file.filename, 'text/plain'), i * 300);
    });
    return all.length;
  }

  // Save env value for an MCP key
  function setMCPEnvValue(mcpId, key, value) {
    const mcp = state.mcpServers.find(m => m.id === mcpId);
    if (!mcp) return;
    if (!mcp.envValues) mcp.envValues = {};
    mcp.envValues[key] = value;
    notify('mcp_env_updated', { mcpId, key });
  }

  function getMCPEnvValues(mcpId) {
    const mcp = state.mcpServers.find(m => m.id === mcpId);
    return mcp?.envValues || {};
  }

  return {
    getState, setState, subscribe,
    addAgent, updateAgent, deleteAgent, toggleAgent,
    addWorkflow, toggleWorkflow,
    addRule, toggleRule,
    addSkill, updateSkill, deleteSkill, generateSkillMD,
    saveMCPCredentials, enableMCP, disableMCP, connectMCP, disconnectMCP, importMCPConfig,
    linkRepo, unlinkRepo,
    linkWorkspaceFolder, unlinkWorkspaceFolder,
    addRunLog, getStats,
    generateAgentYAML, generateRuleYAML, generateWorkflowYAML,
    downloadPMHQFile, downloadEnvFile, downloadMCPJson, syncAllFiles,
    getSyncPreview, markAllSynced,
    setMCPEnvValue, getMCPEnvValues, _triggerDownload
  };
})();

window.Store = Store;
