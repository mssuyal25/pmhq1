/**
 * PMHQ — UI Helpers & Component Renderers
 * Version: 1.0 | May 2026
 */

'use strict';

const UI = (() => {

  // ── Toast Notifications ──
  let toastContainer;

  function getToastContainer() {
    if (!toastContainer) {
      toastContainer = document.createElement('div');
      toastContainer.id = 'toast-container';
      toastContainer.style.cssText = `
        position: fixed; bottom: 24px; right: 24px; z-index: 9000;
        display: flex; flex-direction: column; gap: 8px; pointer-events: none;
      `;
      document.body.appendChild(toastContainer);
    }
    return toastContainer;
  }

  function toast(message, type = 'info', duration = 3500) {
    const colors = {
      success: { bg: 'rgba(0,200,150,0.15)', border: 'rgba(0,200,150,0.4)', color: '#00C896', icon: '✓' },
      error:   { bg: 'rgba(255,64,87,0.15)',  border: 'rgba(255,64,87,0.4)',  color: '#FF4057', icon: '✕' },
      warning: { bg: 'rgba(255,184,0,0.15)',  border: 'rgba(255,184,0,0.4)',  color: '#FFB800', icon: '⚠' },
      info:    { bg: 'rgba(0,186,242,0.15)',  border: 'rgba(0,186,242,0.4)',  color: '#00BAF2', icon: 'ℹ' }
    };
    const c = colors[type] || colors.info;
    const el = document.createElement('div');
    el.style.cssText = `
      display: flex; align-items: center; gap: 10px;
      padding: 12px 16px;
      background: ${c.bg};
      border: 1px solid ${c.border};
      border-radius: 10px;
      backdrop-filter: blur(12px);
      box-shadow: 0 8px 32px rgba(0,0,0,0.4);
      font-size: 13px; font-weight: 500;
      color: var(--text-primary);
      pointer-events: all;
      animation: toastIn 0.25s ease;
      max-width: 320px;
    `;
    el.innerHTML = `
      <span style="color:${c.color};font-weight:700;font-size:15px">${c.icon}</span>
      <span>${escapeHTML(message)}</span>
    `;
    const style = document.createElement('style');
    style.textContent = `
      @keyframes toastIn { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
      @keyframes toastOut { from { opacity:1; } to { opacity:0; transform:translateY(8px); } }
    `;
    document.head.appendChild(style);

    getToastContainer().appendChild(el);
    setTimeout(() => {
      el.style.animation = 'toastOut 0.25s ease forwards';
      setTimeout(() => el.remove(), 300);
    }, duration);
  }

  // ── Modal Helpers ──
  function openModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.add('open');
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.remove('open');
  }

  function closeModalOnOutsideClick(e) {
    if (e.target.classList.contains('modal-overlay')) {
      e.target.classList.remove('open');
    }
  }

  // ── Status Badge ──
  function statusBadge(status) {
    const map = {
      active:            '<span class="badge badge-green"><span class="status-dot active"></span>Active</span>',
      inactive:          '<span class="badge badge-muted"><span class="status-dot inactive"></span>Inactive</span>',
      connected:         '<span class="badge badge-green"><span class="status-dot active"></span>Connected</span>',
      disconnected:      '<span class="badge badge-muted"><span class="status-dot inactive"></span>Disconnected</span>',
      // PRD v1.2: new MCP states
      disabled:          '<span class="badge badge-muted"><span class="status-dot inactive"></span>Disabled</span>',
      credentials_saved: '<span class="badge badge-yellow"><span class="status-dot warning"></span>Creds Saved</span>',
      paused:            '<span class="badge badge-yellow"><span class="status-dot warning"></span>Paused</span>',
      error:             '<span class="badge badge-red"><span class="status-dot error"></span>Error</span>',
      success:           '<span class="badge badge-green">✓ Success</span>',
      off:               '<span class="badge badge-muted">Off</span>',
    };
    return map[status] || `<span class="badge badge-muted">${escapeHTML(status)}</span>`;
  }

  // ── Priority Badge ──
  function priorityBadge(priority) {
    const map = {
      critical: '<span class="badge badge-red">🔥 Critical</span>',
      high:     '<span class="badge badge-orange">⬆ High</span>',
      medium:   '<span class="badge badge-yellow">— Medium</span>',
      low:      '<span class="badge badge-muted">↓ Low</span>'
    };
    return map[priority] || `<span class="badge badge-muted">${escapeHTML(priority)}</span>`;
  }

  // ── Source Badge ──
  function sourceBadge(source) {
    const map = {
      repo:     '<span class="badge badge-purple">📁 From Repo</span>',
      template: '<span class="badge badge-cyan">⭐ Template</span>',
      portal:   '<span class="badge badge-muted">✏ Portal</span>'
    };
    return map[source] || '';
  }

  // ── Trigger Badge ──
  function triggerBadge(trigger) {
    const map = {
      schedule:   '<span class="badge badge-cyan">⏰ Schedule</span>',
      webhook:    '<span class="badge badge-purple">🔗 Webhook</span>',
      jira_event: '<span class="badge badge-orange">🎯 Jira Event</span>',
      manual:     '<span class="badge badge-muted">▶ Manual</span>'
    };
    return map[trigger] || `<span class="badge badge-muted">${escapeHTML(trigger)}</span>`;
  }

  // ── Escape HTML ──
  function escapeHTML(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ── Confirm Dialog ──
  function confirm(message, onConfirm, onCancel) {
    const overlay = document.createElement('div');
    overlay.style.cssText = `
      position:fixed;inset:0;background:rgba(0,0,0,0.7);backdrop-filter:blur(6px);
      display:flex;align-items:center;justify-content:center;z-index:8000;
    `;
    overlay.innerHTML = `
      <div style="background:var(--surface-2);border:1px solid var(--border-soft);border-radius:14px;
                  padding:24px;max-width:400px;width:100%;margin:16px;box-shadow:0 24px 80px rgba(0,0,0,0.6);">
        <div style="font-size:15px;font-weight:600;margin-bottom:8px;">Confirm Action</div>
        <div style="font-size:13px;color:var(--text-secondary);margin-bottom:20px;">${escapeHTML(message)}</div>
        <div style="display:flex;gap:8px;justify-content:flex-end;">
          <button id="confirm-cancel" class="btn btn-ghost">Cancel</button>
          <button id="confirm-ok" class="btn btn-danger">Confirm</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('#confirm-cancel').addEventListener('click', () => {
      overlay.remove();
      if (onCancel) onCancel();
    });
    overlay.querySelector('#confirm-ok').addEventListener('click', () => {
      overlay.remove();
      if (onConfirm) onConfirm();
    });
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) { overlay.remove(); if (onCancel) onCancel(); }
    });
  }

  // ── Download File ──
  function downloadFile(content, filename, mimeType = 'text/plain') {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Format number ──
  function formatNumber(n) {
    if (n >= 1000000) return (n / 1000000).toFixed(1) + 'M';
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
    return String(n);
  }

  // ── Copy to clipboard ──
  function copyToClipboard(text, successMsg = 'Copied to clipboard!') {
    navigator.clipboard.writeText(text).then(() => {
      toast(successMsg, 'success');
    }).catch(() => {
      toast('Failed to copy', 'error');
    });
  }

  // ── Render empty state ──
  function emptyState(icon, title, subtitle, actionHTML = '') {
    return `
      <div class="empty-state">
        <div class="empty-state-icon">${icon}</div>
        <div class="empty-state-text">${escapeHTML(title)}</div>
        <div class="empty-state-sub text-muted">${escapeHTML(subtitle)}</div>
        ${actionHTML ? `<div style="margin-top:16px">${actionHTML}</div>` : ''}
      </div>
    `;
  }

  // ── Spinner ──
  function spinner(size = 20, color = 'var(--cyan)') {
    return `<div style="
      width:${size}px;height:${size}px;border-radius:50%;
      border:2px solid rgba(255,255,255,0.1);
      border-top-color:${color};
      animation:spin 0.7s linear infinite;display:inline-block;">
    </div>`;
  }

  // Register global spinner animation
  const spinStyle = document.createElement('style');
  spinStyle.textContent = `@keyframes spin { to { transform: rotate(360deg); } }`;
  document.head.appendChild(spinStyle);

  return {
    toast,
    openModal,
    closeModal,
    closeModalOnOutsideClick,
    statusBadge,
    priorityBadge,
    sourceBadge,
    triggerBadge,
    escapeHTML,
    confirm,
    downloadFile,
    formatNumber,
    copyToClipboard,
    emptyState,
    spinner
  };
})();

window.UI = UI;
