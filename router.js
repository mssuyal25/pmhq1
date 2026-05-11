/**
 * PMHQ — Navigation & Router
 * Version: 1.0 | May 2026
 */

'use strict';

const Router = (() => {
  const routes = {};
  let currentPage = 'dashboard';

  function register(pageId, initFn) {
    routes[pageId] = initFn;
  }

  function navigate(pageId) {
    // Deactivate all pages and nav items
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));

    // Activate target page
    const target = document.getElementById('page-' + pageId);
    if (!target) return;
    target.classList.add('active');

    // Activate nav item
    document.querySelectorAll(`.nav-item[data-page="${pageId}"]`).forEach(n => n.classList.add('active'));

    // Update topbar title
    const titles = {
      dashboard:  'Dashboard',
      agents:     'AI Agents',
      workflows:  'Workflows',
      rules:      'Rules Engine',
      run:        'Run Console',
      mcp:        'MCP Server Manager',
      kanban:     'Jira Kanban',
      analytics:  'Analytics',
      repo:       'Repo Linking'
    };
    const titleEl = document.getElementById('topbar-title');
    if (titleEl) titleEl.textContent = titles[pageId] || pageId;

    currentPage = pageId;
    Store.setState({ currentPage: pageId });

    // Run page init if registered
    if (routes[pageId]) {
      setTimeout(() => routes[pageId](), 50);
    }

    // Save to sessionStorage (non-sensitive)
    try { sessionStorage.setItem('pmhq_page', pageId); } catch(_) {}
  }

  function getCurrent() { return currentPage; }

  function init() {
    // Wire up nav items
    document.querySelectorAll('.nav-item[data-page]').forEach(item => {
      item.addEventListener('click', () => navigate(item.dataset.page));
    });

    // Restore last page if available
    let startPage = 'dashboard';
    try {
      const saved = sessionStorage.getItem('pmhq_page');
      if (saved && routes[saved] !== undefined) startPage = saved;
    } catch(_) {}

    navigate(startPage);
  }

  return { register, navigate, getCurrent, init };
})();

window.Router = Router;
