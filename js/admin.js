/**
 * Rahul A. — Admin Control Console Logic
 */

(function () {
  'use strict';

  const API_BASE = window.location.origin;
  const TOKEN_KEY = 'rahul_portfolio_admin_token';

  const overlay = document.getElementById('login-overlay');
  const loginForm = document.getElementById('admin-login-form');
  const loginError = document.getElementById('login-error');
  const btnLogout = document.getElementById('btn-logout');

  let adminToken = sessionStorage.getItem(TOKEN_KEY);

  // Handle Login Submission
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const password = document.getElementById('admin-password').value;
    loginError.style.display = 'none';

    try {
      const res = await fetch(`${API_BASE}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password })
      });

      const data = await res.json();
      if (res.ok && data.success && data.token) {
        adminToken = data.token;
        sessionStorage.setItem(TOKEN_KEY, adminToken);
        overlay.style.display = 'none';
        loadDashboard();
      } else {
        loginError.textContent = data.error || 'Authentication rejected.';
        loginError.style.display = 'flex';
      }
    } catch (err) {
      loginError.textContent = 'Failed to connect to backend server.';
      loginError.style.display = 'flex';
    }
  });

  // Logout
  btnLogout.addEventListener('click', () => {
    sessionStorage.removeItem(TOKEN_KEY);
    adminToken = null;
    window.location.reload();
    overlay.style.display = 'flex';
    document.getElementById('admin-password').value = '';
  });

  let loading = false;
  const el = id => document.getElementById(id);
  const format = value => value?.toLocaleString() ?? '—';
  function breakdown(id, rows, daily) {
    const box = el(id);
    box.replaceChildren();
    if (!rows?.length) {
      const note = document.createElement('p');
      note.className = 'traffic-note';
      note.textContent = rows ? 'No traffic recorded for this period.' : 'Report unavailable.';
      box.append(note);
      return;
    }
    function line(values) {
      const row = document.createElement('div');
      row.className = 'traffic-row';
      for (const value of values) {
        const span = document.createElement('span');
        span.textContent = value;
        row.append(span);
      }
      box.append(row);
    }
    line([daily ? 'Date' : 'Source', 'Visitors', 'Views']);
    const peak = Math.max(1, ...rows.map(row => row.pageviews));
    for (const row of rows) {
      const label = daily ? new Date(row.label).toLocaleDateString('en-GB', { timeZone:'UTC', day:'numeric', month:'short' }) : row.label || 'Direct';
      line([label, format(row.visitors), format(row.pageviews)]);
      const bar = document.createElement('div');
      bar.className = 'traffic-bar';
      bar.style.width = (100 * row.pageviews / peak) + '%';
      box.append(bar);
    }
  }

  async function loadMetricsAndAnalytics() {
    if (!adminToken || loading) return;
    loading = true;
    const token = adminToken;
    el('refresh-traffic').disabled = true;
    try {
      const res = await fetch(API_BASE + '/api/admin/analytics', {
        headers: { Authorization: 'Bearer ' + token }, cache: 'no-store'
      });
      if (token !== adminToken) return;
      if ([401,403].includes(res.status)) { btnLogout.click(); return; }
      if (!res.ok) throw new Error();
      const { data } = await res.json();
      if (token !== adminToken) return;
      overlay.style.display = 'none';
      const report = data.traffic || {};
      el('stat-visitors').textContent = format(report.visitors);
      el('stat-visits').textContent = format(report.pageviews);
      el('stat-downloads').textContent = format(data.resumeDownloads);
      const fallback = data.totalVisits == null ? '' : ' Portfolio counter · ' + format(data.totalVisits) + ' all-time page views.';
      const notices = {
        unconfigured: 'Set VERCEL_ANALYTICS_TOKEN on the server to connect Vercel Web Analytics.',
        access: 'Check the Vercel token and its project access.'
      };
      el('traffic-status').textContent = report.status === 'ready'
        ? 'Vercel Web Analytics · Last 7 days including today · Updated ' + new Date(report.updated).toLocaleTimeString()
        : (notices[report.status] || 'Vercel Web Analytics is temporarily unavailable.') + fallback;
      breakdown('traffic-days', report.days?.sort((a,b) => a.label.localeCompare(b.label)), true);
      breakdown('traffic-sources', report.sources);
      showDeliveries(data.deliveries);
      return data;
    } catch {
      el('traffic-status').textContent = 'Could not refresh analytics. Try again shortly.';
      if (overlay.style.display !== 'none') {
        overlay.style.display = 'flex';
        loginError.textContent = 'Unable to verify the session. Please sign in again.';
        loginError.style.display = 'block';
      }
    } finally {
      loading = false;
      el('refresh-traffic').disabled = false;
    }
  }

  async function loadDashboard() {
    const data = await loadMetricsAndAnalytics();
    if (!data) return;

    loadSystemTelemetry();
  }
  el('refresh-traffic').addEventListener('click', loadMetricsAndAnalytics);
  setInterval(() => {
    if (adminToken && !document.hidden && el('tab-system').style.display === 'none') loadMetricsAndAnalytics();
  }, 60000);
  if (adminToken) loadDashboard();
  else overlay.style.display = 'flex';

  function showDeliveries(report) {
    const list = el('messages-container');
    list.replaceChildren();
    const ready = report?.status === 'ready';
    const items = ready ? report.items : [];
    el('inbox-count').textContent = ready ? '(' + items.length + ')' : '';
    const permissions = report?.status === 'access' || report?.status === 'unconfigured';
    el('inbox-summary').textContent = ready
      ? 'Up to 15 portfolio inquiries from the last 100 Resend emails. Open Gmail to read and reply.'
      : permissions ? 'Delivery history needs a Resend key with read access. Set RESEND_STATUS_API_KEY on the server.'
      : 'Resend delivery history is unavailable. Check Gmail or try refreshing.';
    if (ready && !items.length) list.textContent = 'No matching inquiries in recent Resend activity.';
    for (const item of items) {
      const card = document.createElement('article');
      card.className = 'metric-card delivery';
      const subject = document.createElement('strong');
      subject.textContent = item.subject;
      const date = document.createElement('time');
      date.textContent = new Date(item.time).toLocaleString();
      const status = document.createElement('span');
      status.textContent = item.event.replaceAll('_', ' ');
      status.dataset.event = item.event;
      card.append(subject, date, status);
      list.append(card);
    }
  }

  async function loadSystemTelemetry() {
    const pre = document.getElementById('system-telemetry-pre');
    try {
      const res = await fetch(`${API_BASE}/api/health`);
      const data = await res.json();
      pre.textContent = JSON.stringify(data, null, 2);
    } catch (err) {
      pre.textContent = 'Telemetry unreachable.';
    }
  }

  // Tabs Switching
  document.querySelectorAll('.admin-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      const target = tab.getAttribute('data-tab');
      document.querySelectorAll('.tab-content').forEach(c => c.style.display = 'none');
      const targetEl = document.getElementById(`tab-${target}`);
      if (targetEl) targetEl.style.display = 'block';
      if (target === 'messages') loadMetricsAndAnalytics();
    });
  });

})();
