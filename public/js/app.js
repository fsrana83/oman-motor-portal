import { I18N, applyLanguage } from './i18n.js';
import { renderOverview, renderQuoteView, bindQuoteEvents, renderPoliciesView, bindPoliciesEvents } from './viewsOps.js';
import { renderClaimsView, bindClaimsEvents } from './viewsClaims.js';
import { renderBrokersView, bindBrokersEvents, renderFinanceView, bindFinanceEvents, renderAgentsView, bindAgentsEvents, renderPdplView, bindPdplEvents } from './viewsCommercial.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const ctx = {
  token: localStorage.getItem('om_portal_token') || null,
  originalToken: null,
  user: null,
  catalog: null,
  lang: localStorage.getItem('om_portal_lang') || 'en',
  currentView: 'overview',
  selectedClaimId: null,
  damageView: 'front',
  focusedZoneId: 'front_bumper',
  activeSeverity: 2,
  showFnolForm: false,
  lastBoundResult: null,
  quoteDraft: {
    coverType: 'COMPREHENSIVE',
    sumInsured: 13800,
    claimFreeYears: 3,
    priorClaimsCount: 0,
    paIndemnityLimit: 10000,
    includeOrangeCard: true,
    orangeCardCountries: ['OM', 'AE'],
    schedule2Plus: [],
    schedule3Addons: ['S3_02', 'S3_05', 'S3_08'],
    schedule1: {
      idNo: '10482914', fullName: 'Salim Rashid Mohammed Al-Hinai', mobile: '+96891234567',
      city: 'Muscat', licenseNo: 'DL-409128', licenseType: 'Light', driverAge: 38, licenseYears: 15,
      authorizedDrivers: [{ name: 'Maryam Ahmed Al-Hinai', age: 34, gender: 'F', relationship: 'Spouse', idNo: '10482999' }]
    },
    vehicle: {
      vin: 'JTMB1RFV5ND094128', make: 'Toyota', model: 'RAV4', year: 2026,
      seats: 5, vehicleType: 'private', usage: 'Private', marketValueOMR: 13800
    },
    vinFields: {}, idFields: {}, lookupConflicts: []
  },

  toast(msg, type = 'info') {
    const bar = document.getElementById('toast-bar');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    bar.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  },

  async api(path, opts = {}) {
    const headers = { 'Content-Type': 'application/json', ...(opts.headers || {}) };
    if (ctx.token) headers.Authorization = `Bearer ${ctx.token}`;
    const res = await fetch(path, { ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      ctx.toast(data.error || `HTTP ${res.status}`, 'err');
      throw new Error(data.error || `HTTP ${res.status}`);
    }
    return data;
  },

  async navigate(view) {
    ctx.currentView = view;
    document.querySelectorAll('.nav-item').forEach((n) => n.classList.toggle('active', n.dataset.view === view));
    const dict = I18N[ctx.lang] || I18N.en;
    document.getElementById('page-title').textContent = dict.titles[view] || view;
    const container = document.getElementById('view-container');
    container.innerHTML = '<div class="card muted">Loading…</div>';
    try {
      if (view === 'overview') {
        container.innerHTML = await renderOverview(ctx);
        container.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => ctx.navigate(b.dataset.nav)));
      } else if (view === 'quote') {
        container.innerHTML = await renderQuoteView(ctx);
        bindQuoteEvents(ctx, container);
      } else if (view === 'policies') {
        container.innerHTML = await renderPoliciesView(ctx);
        bindPoliciesEvents(ctx, container);
      } else if (view === 'claims') {
        container.innerHTML = await renderClaimsView(ctx);
        bindClaimsEvents(ctx, container);
      } else if (view === 'brokers') {
        container.innerHTML = await renderBrokersView(ctx);
        bindBrokersEvents(ctx, container);
      } else if (view === 'finance') {
        container.innerHTML = await renderFinanceView(ctx);
        bindFinanceEvents(ctx, container);
      } else if (view === 'agents') {
        container.innerHTML = await renderAgentsView(ctx);
        bindAgentsEvents(ctx, container);
      } else if (view === 'pdpl') {
        container.innerHTML = await renderPdplView(ctx);
        bindPdplEvents(ctx, container);
      }
    } catch (err) {
      container.innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
    }
  },

  openDrawer(title, html) {
    document.getElementById('drawer-title').textContent = title;
    document.getElementById('drawer-body').innerHTML = html;
    document.getElementById('side-drawer').classList.remove('hidden');
  },

  closeDrawer() {
    document.getElementById('side-drawer').classList.add('hidden');
  },

  async openPolicyDrawer(policyId) {
    const res = await ctx.api(`/api/policies/${policyId}`);
    const p = res.policy;
    const s9 = p.schedule?.schedule9 || {};
    ctx.openDrawer(`Policy Schedule · ${p.policy_no}`, `
      <div class="stack">
        <div class="qr-card">
          <img src="${res.qrDataUrl}" alt="Policy QR" />
          <div class="small"><strong>${esc(p.policy_no)}</strong><br/>${esc(p.cover_type)} · <span class="badge badge-ok">${esc(p.status)}</span><br/>Token: <span class="mono">${esc(p.qr_token)}</span><br/>Binding: ${esc(p.binding_basis)} (${esc(p.collected_status)})</div>
        </div>
        <div class="small"><strong>Insured (Schedule 1):</strong> ${esc(p.client_name)} (${esc(p.id_number)})<br/><strong>Vehicle:</strong> ${esc(p.year)} ${esc(p.make)} ${esc(p.model)} · VIN <span class="mono">${esc(p.vin)}</span> · Plate ${esc(p.plate_no)}<br/><strong>Period:</strong> ${esc(p.start_date)} → ${esc(p.end_date)}</div>
        <div class="waterfall mono small">
          <div class="wf-row"><span>Basic Premium</span><span>OMR ${Number(s9.a_basicPremium || 0).toFixed(3)}</span></div>
          <div class="wf-row"><span>Net Premium</span><span>OMR ${Number(s9.i_netPremium || 0).toFixed(3)}</span></div>
          <div class="wf-row"><span>Supervision (0.6%) + Emergency (1.0%)</span><span>OMR ${(Number(s9.j_supervisionFee || 0) + Number(s9.k_emergencyFundFee || 0)).toFixed(3)}</span></div>
          <div class="wf-row total"><span>Paid Premium</span><span>OMR ${Number(p.paid_premium_omr || 0).toFixed(3)}</span></div>
        </div>
        ${res.orangeCards.length ? `<div class="alert alert-ok small"><strong>Orange Card:</strong> ${esc(res.orangeCards[0].card_no)} · Countries: ${res.orangeCards[0].countries.join(', ')} (TPL only; SA excluded)</div>` : ''}
        <div class="small muted">E-Signature: <span class="mono">${esc(p.esig_hash || '—')}</span><br/>PDPL Art. 10bis(d) Notice: Data processed for contractual motor insurance &amp; statutory ROP/FSA obligations.</div>
      </div>
    `);
  },

  startImpersonation(token, targetUser) {
    ctx.originalToken = ctx.token;
    ctx.token = token;
    ctx.user = targetUser;
    renderSessionChrome();
    ctx.toast(`Impersonating ${targetUser.name} (${targetUser.role}) — audited!`, 'warn');
    ctx.navigate('brokers');
  },

  stopImpersonation() {
    if (!ctx.originalToken) return;
    ctx.token = ctx.originalToken;
    ctx.originalToken = null;
    bootstrapSession();
  }
};

function renderSessionChrome() {
  document.getElementById('login-screen').classList.add('hidden');
  document.getElementById('app-shell').classList.remove('hidden');
  document.getElementById('user-chip').innerHTML = `<strong>${esc(ctx.user.name)}</strong><span>${esc(ctx.user.role)} · ${esc(ctx.user.agency_name || 'HQ')}</span>`;
  const scoped = ['BROKER_MANAGER', 'BROKER_AGENT'].includes(ctx.user.role);
  const ind = document.getElementById('scope-indicator');
  ind.textContent = scoped ? `Scoped: ${ctx.user.agency_name}` : `HQ View · ${ctx.user.role}`;
  ind.className = `badge ${scoped ? 'badge-accent' : 'badge-neutral'}`;

  const banner = document.getElementById('impersonation-banner');
  if (ctx.user.impersonatedBy) {
    banner.classList.remove('hidden');
    document.getElementById('impersonation-text').textContent = `AUDITED IMPERSONATION ACTIVE: Viewing as ${ctx.user.name} (${ctx.user.role}) by ${ctx.user.impersonatedBy} — Reason: ${ctx.user.impersonationReason}`;
  } else {
    banner.classList.add('hidden');
  }
  applyLanguage(ctx.lang);
}

async function loadDemoPersonas() {
  const res = await fetch('/api/auth/demo-accounts').then((r) => r.json());
  const list = document.getElementById('persona-list');
  list.innerHTML = res.users.map((u) => `
    <button type="button" class="persona-btn" data-email="${esc(u.email)}">
      <strong>${esc(u.role.replaceAll('_', ' '))}</strong>
      <small>${esc(u.name)} · ${esc(u.agency_name || 'HQ')}</small>
      <small class="mono">${esc(u.email)}</small>
    </button>
  `).join('');
  list.querySelectorAll('.persona-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById('login-email').value = btn.dataset.email;
      document.getElementById('login-password').value = 'Oman@2026';
      document.getElementById('login-form').dispatchEvent(new Event('submit'));
    });
  });
}

async function bootstrapSession() {
  try {
    const me = await ctx.api('/api/auth/me');
    ctx.user = me.user;
    ctx.catalog = await ctx.api('/api/catalog');
    renderSessionChrome();
    ctx.navigate(ctx.currentView || 'overview');
  } catch {
    ctx.token = null;
    localStorage.removeItem('om_portal_token');
    document.getElementById('app-shell').classList.add('hidden');
    document.getElementById('login-screen').classList.remove('hidden');
    loadDemoPersonas();
  }
}

// ---------- COMMAND PALETTE (Ctrl+K) ----------
const PALETTE_CMDS = [
  { label: 'New quote & policy issuance (Alt+N)', run: () => ctx.navigate('quote') },
  { label: 'Lookup VIN in quote wizard', run: async () => { await ctx.navigate('quote'); document.getElementById('q-vin')?.focus(); } },
  { label: 'Issue GCC Orange Card / Policies (Alt+P)', run: () => ctx.navigate('policies') },
  { label: 'Open FNOL & Claims workspace (Alt+C)', run: async () => { ctx.showFnolForm = true; await ctx.navigate('claims'); } },
  { label: 'Mark vehicle damage on SVG schematic', run: async () => { await ctx.navigate('claims'); document.getElementById('damage-workspace')?.focus(); } },
  { label: 'Open Broker & Agent Portal', run: () => ctx.navigate('brokers') },
  { label: 'Open Credit & Receipt Control', run: () => ctx.navigate('finance') },
  { label: 'Open AI Agents & RAG Studio', run: () => ctx.navigate('agents') },
  { label: 'Open PDPL (RD 68/2026) & Audit Trail', run: () => ctx.navigate('pdpl') },
  { label: 'Toggle Sidebar Collapse (Alt+B)', run: () => toggleSidebar() },
  { label: 'Toggle Language EN ↔ العربية RTL (Alt+L)', run: () => toggleLanguage() }
];

let paletteIdx = 0;
function openPalette() {
  const ov = document.getElementById('cmd-palette');
  ov.classList.remove('hidden');
  const inp = document.getElementById('palette-input');
  inp.value = '';
  paletteIdx = 0;
  renderPaletteItems('');
  inp.focus();
}
function closePalette() { document.getElementById('cmd-palette').classList.add('hidden'); }
function renderPaletteItems(q) {
  const filtered = PALETTE_CMDS.filter((c) => c.label.toLowerCase().includes(q.toLowerCase()));
  const list = document.getElementById('palette-list');
  list.innerHTML = filtered.map((c, i) => `<button type="button" class="palette-item ${i === paletteIdx ? 'active' : ''}" data-i="${i}">${esc(c.label)}</button>`).join('');
  list.querySelectorAll('.palette-item').forEach((b) => b.addEventListener('click', () => { closePalette(); filtered[Number(b.dataset.i)].run(); }));
}

function toggleSidebar(forceVal) {
  const shell = document.getElementById('app-shell');
  const next = typeof forceVal === 'boolean' ? forceVal : !shell.classList.contains('sidebar-collapsed');
  shell.classList.toggle('sidebar-collapsed', next);
  localStorage.setItem('om_portal_sidebar_collapsed', next ? '1' : '0');
  const btn = document.getElementById('btn-sidebar-toggle');
  if (btn) btn.setAttribute('aria-expanded', next ? 'false' : 'true');
}

function toggleLanguage() {
  ctx.lang = ctx.lang === 'en' ? 'ar' : 'en';
  localStorage.setItem('om_portal_lang', ctx.lang);
  applyLanguage(ctx.lang);
  if (ctx.user) ctx.navigate(ctx.currentView);
}

// ---------- GLOBAL EVENT WIRING ----------
document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const errEl = document.getElementById('login-error');
  errEl.classList.add('hidden');
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: document.getElementById('login-email').value,
        password: document.getElementById('login-password').value,
        mfaCode: document.getElementById('login-mfa').value
      })
    });
    const raw = await res.text();
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch { data = { error: raw || `HTTP ${res.status}` }; }
    if (!res.ok) throw new Error(data.error || `Login failed (HTTP ${res.status})`);
    ctx.token = data.token;
    localStorage.setItem('om_portal_token', data.token);
    ctx.user = data.user;
    ctx.catalog = await ctx.api('/api/catalog');
    ctx.currentView = 'overview';
    renderSessionChrome();
    ctx.navigate('overview');
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
});

document.querySelectorAll('.nav-item').forEach((btn) => btn.addEventListener('click', () => ctx.navigate(btn.dataset.view)));
document.getElementById('btn-sidebar-toggle').addEventListener('click', () => toggleSidebar());
document.getElementById('btn-lang-toggle').addEventListener('click', toggleLanguage);
document.getElementById('login-lang-toggle').addEventListener('click', toggleLanguage);
document.getElementById('drawer-close').addEventListener('click', () => ctx.closeDrawer());
document.getElementById('btn-open-palette').addEventListener('click', openPalette);
document.getElementById('btn-exit-impersonation').addEventListener('click', () => ctx.stopImpersonation());
document.getElementById('btn-switch-role').addEventListener('click', () => {
  document.getElementById('app-shell').classList.add('hidden');
  document.getElementById('login-screen').classList.remove('hidden');
  loadDemoPersonas();
});
document.getElementById('btn-logout').addEventListener('click', async () => {
  try { await ctx.api('/api/auth/logout', { method: 'POST' }); } catch {}
  ctx.token = null; localStorage.removeItem('om_portal_token');
  document.getElementById('app-shell').classList.add('hidden');
  document.getElementById('login-screen').classList.remove('hidden');
  loadDemoPersonas();
});
document.getElementById('btn-shortcuts-help').addEventListener('click', () => {
  ctx.openDrawer('Keyboard Shortcut Map', `
    <table class="small">
      <tr><td><kbd>Ctrl+K</kbd></td><td>Open Command Palette</td></tr>
      <tr><td><kbd>Alt+N</kbd></td><td>New Quote &amp; Issuance</td></tr>
      <tr><td><kbd>Alt+P</kbd></td><td>Policies &amp; Orange Card</td></tr>
      <tr><td><kbd>Alt+C</kbd></td><td>Claims, FNOL &amp; Damage</td></tr>
      <tr><td><kbd>Alt+B</kbd></td><td>Collapse / Expand Sidebar</td></tr>
      <tr><td><kbd>Alt+S</kbd></td><td>Save Quote Draft</td></tr>
      <tr><td><kbd>Alt+Enter</kbd></td><td>Bind / Submit Primary Action</td></tr>
      <tr><td><kbd>Alt+L</kbd></td><td>Toggle EN / العربية (RTL)</td></tr>
      <tr><td><kbd>Esc</kbd></td><td>Close Drawer / Palette</td></tr>
      <tr><td><kbd>← ↑ ↓ →</kbd></td><td>Navigate SVG Damage Zones</td></tr>
      <tr><td><kbd>Space</kbd> / <kbd>1–5</kbd></td><td>Select Zone / Set Severity</td></tr>
      <tr><td><kbd>P</kbd> / <kbd>A</kbd></td><td>Link Photo / AI Pre-Mark</td></tr>
    </table>
  `);
});

document.getElementById('palette-input').addEventListener('input', (e) => { paletteIdx = 0; renderPaletteItems(e.target.value); });
document.getElementById('palette-input').addEventListener('keydown', (e) => {
  const items = [...document.querySelectorAll('.palette-item')];
  if (e.key === 'ArrowDown') { e.preventDefault(); paletteIdx = Math.min(items.length - 1, paletteIdx + 1); items.forEach((x, i) => x.classList.toggle('active', i === paletteIdx)); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); paletteIdx = Math.max(0, paletteIdx - 1); items.forEach((x, i) => x.classList.toggle('active', i === paletteIdx)); }
  else if (e.key === 'Enter' && items[paletteIdx]) { e.preventDefault(); items[paletteIdx].click(); }
});
document.getElementById('cmd-palette').addEventListener('click', (e) => { if (e.target.id === 'cmd-palette') closePalette(); });

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); return; }
  if (e.key === 'Escape') { closePalette(); ctx.closeDrawer(); return; }
  if (!ctx.user) return;
  if (e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); ctx.navigate('quote'); }
  else if (e.altKey && e.key.toLowerCase() === 'p') { e.preventDefault(); ctx.navigate('policies'); }
  else if (e.altKey && e.key.toLowerCase() === 'c') { e.preventDefault(); ctx.navigate('claims'); }
  else if (e.altKey && e.key.toLowerCase() === 'b') { e.preventDefault(); toggleSidebar(); }
  else if (e.altKey && e.key.toLowerCase() === 'l') { e.preventDefault(); toggleLanguage(); }
  else if (e.altKey && e.key.toLowerCase() === 's') { e.preventDefault(); document.getElementById('btn-save-quote')?.click(); }
  else if (e.altKey && e.key === 'Enter') { e.preventDefault(); document.getElementById('btn-quick-issue')?.click(); }
});

applyLanguage(ctx.lang);
if (localStorage.getItem('om_portal_sidebar_collapsed') === '1') toggleSidebar(true);
if (ctx.token) bootstrapSession();
else loadDemoPersonas();
