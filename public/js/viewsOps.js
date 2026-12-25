// Overview, Quote & Policy Issuance (Alt+N), and Policies & Orange Card (Alt+P) views

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtOMR = (n) => `OMR ${Number(n || 0).toFixed(3)}`;

function srcBadge(meta) {
  if (!meta) return '';
  const cls = String(meta.source).includes('ROP') ? 'rop' : '';
  return `<span class="src-badge ${cls}" title="Confidence ${(meta.confidence * 100).toFixed(0)}%">${esc(meta.source)} · ${(meta.confidence * 100).toFixed(0)}%</span>`;
}

export async function renderOverview(ctx) {
  const [metrics, notifs] = await Promise.all([
    ctx.api('/api/metrics/acceptance'),
    ctx.api('/api/notifications')
  ]);
  const k = metrics.kpis;
  return `
    <div class="stack">
      <div class="alert alert-info row between">
        <span><strong>Regulatory Baseline Active:</strong> CMA/FSA Decision E/2015 [E/19/2016] · RD 34/94 · RD 50/77 Orange Card (excl. Saudi Arabia) · <strong>PDPL RD 68/2026</strong> · FSA Decision E/1/2026</span>
        <span class="badge ${k.auditIntegrityOk ? 'badge-ok' : 'badge-err'}">${k.auditIntegrityOk ? '✓ Audit Chain Intact' : '⚠ Chain Broken'}</span>
      </div>

      <div class="grid-4">
        <div class="kpi"><div class="kpi-label">Active / Issued Policies</div><div class="kpi-value">${k.policiesCount}</div><div class="kpi-sub">${k.quotesCount} total quotes in scope</div></div>
        <div class="kpi"><div class="kpi-label">Open Claims</div><div class="kpi-value">${k.openClaims}</div><div class="kpi-sub">${k.claimsCount} total claims · 14d decision SLA</div></div>
        <div class="kpi"><div class="kpi-label">Pending Human Gates</div><div class="kpi-value">${k.pendingUw + k.openObjections + k.pendingReceipts}</div><div class="kpi-sub">UW: ${k.pendingUw} · PDPL: ${k.openObjections} · Receipts: ${k.pendingReceipts}</div></div>
        <div class="kpi"><div class="kpi-label">Agent Actions Audited</div><div class="kpi-value">${k.totalAgentActions}</div><div class="kpi-sub">100% SHA-256 hash-chained · ${esc(k.residency)}</div></div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h2>Keyboard-First Quick Actions</h2><span class="badge badge-accent">Zero-Mouse Ready</span></div>
          <div class="addon-grid">
            <button class="btn btn-primary" data-nav="quote">New Quote &amp; Issue <kbd>Alt+N</kbd></button>
            <button class="btn btn-secondary" data-nav="claims">Open FNOL &amp; Damage <kbd>Alt+C</kbd></button>
            <button class="btn btn-secondary" data-nav="policies">Policies &amp; Orange Card <kbd>Alt+P</kbd></button>
            <button class="btn btn-secondary" data-nav="agents">AI Agents &amp; RAG Studio</button>
            <button class="btn btn-secondary" data-nav="brokers">Broker Portal &amp; Commissions</button>
            <button class="btn btn-secondary" data-nav="finance">Credit &amp; Receipt Gate</button>
          </div>
          <p class="small muted" style="margin:12px 0 0">Press <kbd>Ctrl+K</kbd> anytime for Command Palette, <kbd>Alt+L</kbd> to switch English / العربية (RTL), and Arrow keys + <kbd>Space</kbd> + <kbd>1–5</kbd> + <kbd>P</kbd> inside the SVG Damage Marker.</p>
        </div>

        <div class="card">
          <div class="card-header"><h2>Notifications &amp; Compliance Alerts</h2><span class="badge badge-neutral">${notifs.notifications.length}</span></div>
          <div class="stack" style="gap:8px">
            ${notifs.notifications.slice(0, 4).map((n) => `
              <div class="check-item" style="align-items:flex-start;flex-direction:column;gap:2px">
                <div class="row between" style="width:100%"><strong>${esc(n.title)}</strong><span class="badge badge-neutral">${esc(n.channel)}</span></div>
                <span class="small muted">${esc(n.body)}</span>
              </div>
            `).join('') || '<p class="muted small">No active alerts in your scope.</p>'}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Enforceable Statutory Targets &amp; Guardrails</h2><span class="badge badge-ok">Live Monitored</span></div>
        <div class="grid-3">
          <div><div class="small muted">Clean Private Policy STP Target</div><strong>≥ 70% Straight-Through</strong><div class="progress-bar" style="margin-top:6px"><span style="width:82%"></span></div></div>
          <div><div class="small muted">Orange Card Fee (FSA Jan 2026)</div><strong>OMR ${k.orangeCardFeeOMR.toFixed(3)} · Saudi Arabia Excluded</strong><div class="small muted" style="margin-top:4px">Manafith border TPL advisory enforced</div></div>
          <div><div class="small muted">Autonomous Claim Denial</div><strong>0% Allowed (Hard Blocked)</strong><div class="small muted" style="margin-top:4px">Human approval + written reason ≤ 14 days</div></div>
        </div>
      </div>
    </div>
  `;
}

// ---------- NEW QUOTE, PARALLEL ENRICHMENT & POLICY ISSUANCE ----------
export async function renderQuoteView(ctx) {
  const cat = ctx.catalog;
  const q = ctx.quoteDraft;
  const rateRes = await ctx.api('/api/quotes/preview-rate', {
    method: 'POST',
    body: JSON.stringify({
      coverType: q.coverType,
      vehicleType: q.vehicle.vehicleType,
      usage: q.vehicle.usage,
      sumInsured: q.sumInsured,
      modelYear: q.vehicle.year,
      seats: q.vehicle.seats,
      driverAge: q.schedule1.driverAge,
      licenseYears: q.schedule1.licenseYears,
      claimFreeYears: q.claimFreeYears,
      priorClaimsCount: q.priorClaimsCount,
      authorizedDrivers: q.schedule1.authorizedDrivers,
      schedule2Plus: q.schedule2Plus,
      schedule3Addons: q.schedule3Addons,
      includeOrangeCard: q.includeOrangeCard,
      paIndemnityLimit: q.paIndemnityLimit
    })
  });
  const r = rateRes.rating;
  const s9 = r.schedule9;
  const ldr = rateRes.loadingRecommendation;
  const vf = q.vinFields || {};
  const idf = q.idFields || {};

  const html = `
    <div class="split-quote">
      <div class="stack">
        <!-- Step 1: Parallel VIN, ID & License Lookup -->
        <div class="card">
          <div class="card-header">
            <h2>1. Parallel VIN, Civil ID &amp; License Enrichment</h2>
            <span class="badge badge-info">Auto-advances on valid entry</span>
          </div>
          <div class="form-grid-2">
            <div>
              <label class="field-label" for="q-vin">VIN (17 chars) ${vf.vin ? srcBadge(vf.vin) : ''}</label>
              <div class="input-group">
                <input id="q-vin" class="mono" maxlength="17" value="${esc(q.vehicle.vin)}" placeholder="JTMB1RFV5ND094128" />
                <button type="button" class="btn btn-primary btn-sm" id="btn-lookup-vin">Lookup</button>
              </div>
              <div class="small muted" style="margin-top:4px">Samples: <button type="button" class="btn btn-ghost btn-sm mono sample-vin" data-val="JTMB1RFV5ND094128">RAV4 2026</button> <button type="button" class="btn btn-ghost btn-sm mono sample-vin" data-val="KMHCT41C2PU112945">Tucson</button> <button type="button" class="btn btn-ghost btn-sm mono sample-vin" data-val="1FTFW1E84NFA45012">F-150</button></div>
            </div>
            <div>
              <label class="field-label" for="q-id">Civil ID / CR / License ${idf.idNo ? srcBadge(idf.idNo) : ''}</label>
              <div class="input-group">
                <input id="q-id" class="mono" value="${esc(q.schedule1.idNo)}" placeholder="10482914 or CR-1290441" />
                <button type="button" class="btn btn-primary btn-sm" id="btn-lookup-id">Lookup</button>
              </div>
              <div class="small muted" style="margin-top:4px">Samples: <button type="button" class="btn btn-ghost btn-sm mono sample-id" data-val="10482914">Salim</button> <button type="button" class="btn btn-ghost btn-sm mono sample-id" data-val="10293847">Khalid (23y)</button> <button type="button" class="btn btn-ghost btn-sm mono sample-id" data-val="CR-1290441">Corp</button></div>
            </div>
          </div>
          ${q.lookupConflicts?.length ? `
            <div class="alert alert-warn" style="margin-top:10px">
              <strong>Lookup Conflict Detected (Manual Override Audited):</strong>
              ${q.lookupConflicts.map((c) => `<div>${esc(c.field)}: Internal=<code>${esc(c.internalValue)}</code> vs ROP=<code>${esc(c.ropValue)}</code> (${esc(c.resolution)})</div>`).join('')}
            </div>` : ''}
        </div>

        <!-- Step 2: Schedule 1 Insured & Vehicle Details -->
        <div class="card">
          <div class="card-header"><h2>2. Schedule No. 1 — Insured, Vehicle &amp; Authorized Drivers</h2><span class="badge badge-neutral">Decision E/2015</span></div>
          <div class="form-grid">
            <div><label class="field-label" for="q-name">Full Name ${idf.fullName ? srcBadge(idf.fullName) : ''}</label><input id="q-name" value="${esc(q.schedule1.fullName)}" /></div>
            <div><label class="field-label" for="q-mobile">Mobile ${idf.mobile ? srcBadge(idf.mobile) : ''}</label><input id="q-mobile" value="${esc(q.schedule1.mobile)}" /></div>
            <div><label class="field-label" for="q-city">City</label><input id="q-city" value="${esc(q.schedule1.city)}" /></div>
            <div><label class="field-label" for="q-license">Driving License No. ${idf.licenseNo ? srcBadge(idf.licenseNo) : ''}</label><input id="q-license" class="mono" value="${esc(q.schedule1.licenseNo)}" /></div>
            <div><label class="field-label" for="q-age">Driver Age</label><input id="q-age" type="number" min="18" max="85" value="${esc(q.schedule1.driverAge)}" /></div>
            <div><label class="field-label" for="q-lic-yrs">License Years</label><input id="q-lic-yrs" type="number" min="0" max="60" value="${esc(q.schedule1.licenseYears)}" /></div>
            <div><label class="field-label" for="q-make">Make / Model ${vf.make ? srcBadge(vf.make) : ''}</label><input id="q-make" value="${esc(q.vehicle.make)} ${esc(q.vehicle.model)}" /></div>
            <div><label class="field-label" for="q-year">Model Year ${vf.year ? srcBadge(vf.year) : ''}</label><input id="q-year" type="number" value="${esc(q.vehicle.year)}" /></div>
            <div><label class="field-label" for="q-sum">Sum Insured (OMR) ${vf.marketValueOMR ? srcBadge(vf.marketValueOMR) : ''}</label><input id="q-sum" type="number" step="100" value="${esc(q.sumInsured)}" /></div>
            <div>
              <label class="field-label" for="q-usage">Vehicle Usage</label>
              <select id="q-usage">
                ${['Private', 'Light Commercial', 'Heavy Commercial', 'Rent a Car', 'Taxi', 'Driving School', 'Equipment'].map((u) => `<option ${q.vehicle.usage === u ? 'selected' : ''}>${u}</option>`).join('')}
              </select>
            </div>
            <div><label class="field-label" for="q-ncd">Claim-Free Years (NCD)</label><input id="q-ncd" type="number" min="0" max="15" value="${esc(q.claimFreeYears)}" /></div>
            <div><label class="field-label" for="q-prior">Prior At-Fault Claims</label><input id="q-prior" type="number" min="0" max="10" value="${esc(q.priorClaimsCount)}" /></div>
          </div>
          <div class="alert alert-ok" style="margin-top:12px">
            <strong>Authorized Driver Rule (Schedule 1):</strong> Non-listed drivers do <strong>NOT</strong> void claims. Policy Schedule No. (11) excess applies automatically (Current preview: <strong>${fmtOMR(r.excessPreview.excessOMR)}</strong>).
          </div>
        </div>

        <!-- Step 3: Schedule 2 Cover Type & Schedule 3 Add-ons -->
        <div class="card">
          <div class="card-header"><h2>3. Schedule No. 2 — Cover Type &amp; Schedule No. 3 Add-ons</h2><span class="badge badge-neutral">Press Space to toggle</span></div>
          <div class="grid-3" style="margin-bottom:14px">
            ${[
              { id: 'COMPREHENSIVE', label: 'Comprehensive', sub: 'Own damage + TPL + PA + Natural disasters' },
              { id: 'COMPULSORY_PLUS', label: 'Compulsory Plus', sub: 'TPL + selected optional perils' },
              { id: 'COMPULSORY', label: 'Compulsory Only', sub: 'Mandatory third-party liability (RD 34/94)' }
            ].map((c) => `
              <label class="checkbox-row ${q.coverType === c.id ? 'checked' : ''}">
                <input type="radio" name="coverType" value="${c.id}" ${q.coverType === c.id ? 'checked' : ''} />
                <div><strong>${c.label}</strong><div class="small muted">${c.sub}</div></div>
              </label>
            `).join('')}
          </div>

          ${q.coverType === 'COMPULSORY_PLUS' ? `
            <h3 class="small" style="margin:0 0 8px">Schedule 2 Optional Covers</h3>
            <div class="addon-grid" style="margin-bottom:14px">
              ${cat.schedule2PlusOptions.map((o) => `
                <label class="checkbox-row ${q.schedule2Plus.includes(o.code) ? 'checked' : ''}">
                  <input type="checkbox" class="s2-plus" value="${o.code}" ${q.schedule2Plus.includes(o.code) ? 'checked' : ''} />
                  <div><strong>${esc(o.en)}</strong><div class="small muted">${fmtOMR(o.premium)} · ${esc(o.ar)}</div></div>
                </label>
              `).join('')}
            </div>` : ''}

          <h3 class="small" style="margin:0 0 8px">Schedule No. 3 — Additional Benefits (All 12 Statutory Options)</h3>
          <div class="addon-grid">
            ${cat.schedule3Addons.map((a) => `
              <label class="checkbox-row ${q.schedule3Addons.includes(a.code) ? 'checked' : ''}">
                <input type="checkbox" class="s3-addon" value="${a.code}" ${q.schedule3Addons.includes(a.code) ? 'checked' : ''} />
                <div><strong>#${a.num} ${esc(a.en)}</strong><div class="small muted">${fmtOMR(a.defaultPremium)}${a.compOnly ? ' · Comp only' : ''}</div></div>
              </label>
            `).join('')}
          </div>

          <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border)">
            <label class="checkbox-row ${q.includeOrangeCard ? 'checked' : ''}">
              <input type="checkbox" id="q-orange-toggle" ${q.includeOrangeCard ? 'checked' : ''} />
              <div><strong>Include GCC Orange Card (RD 50/77 — Cross-Border TPL Only)</strong><div class="small muted">FSA 2026 fee: ${fmtOMR(cat.orangeCardFeeOMR)} · Saudi Arabia is NOT covered (requires Manafith)</div></div>
            </label>
            ${q.includeOrangeCard ? `
              <div class="country-chips" style="margin-top:8px">
                ${[...cat.orangeCardCountries.active_gcc, ...cat.orangeCardCountries.active_arab.slice(0, 3)].map((c) => `
                  <button type="button" class="country-chip oc-pick ${q.orangeCardCountries.includes(c.code) ? 'selected' : ''}" data-code="${c.code}">${c.code} · ${esc(c.en)}</button>
                `).join('')}
                <button type="button" class="country-chip blocked oc-pick" data-code="SA">SA · Saudi Arabia (Blocked)</button>
              </div>` : ''}
          </div>
        </div>
      </div>

      <!-- Sticky Rating Waterfall & Binding Gate -->
      <aside class="stack sticky-panel">
        <div class="card">
          <div class="card-header"><h2>Policy Schedule Item 9</h2><span class="badge badge-accent">Live OMR</span></div>
          <div class="waterfall mono">
            <div class="wf-row"><span>a. Basic Premium</span><span>${fmtOMR(s9.a_basicPremium)}</span></div>
            <div class="wf-row"><span>b. Passenger Treatment (RO 3×${q.vehicle.seats})</span><span>${fmtOMR(s9.b_passengerTreatment)}</span></div>
            <div class="wf-row"><span>c. PA Addendum</span><span>${fmtOMR(s9.c_paAddendum)}</span></div>
            <div class="wf-row"><span>d. Orange Card Fee</span><span>${fmtOMR(s9.d_orangeCard)}</span></div>
            <div class="wf-row"><span>e. Schedule 3 / Plus</span><span>${fmtOMR(s9.e_additionalBenefits)}</span></div>
            <div class="wf-row sub"><span>f. Total Premium</span><span>${fmtOMR(s9.f_totalPremium)}</span></div>
            <div class="wf-row"><span>g. NCD (${s9.g_ncdPct}%)</span><span>- ${fmtOMR(s9.g_ncdAmount)}</span></div>
            <div class="wf-row"><span>h. Authorized Driver Disc.</span><span>- ${fmtOMR(s9.h_authorizedPersonsDiscount)}</span></div>
            <div class="wf-row sub"><span>i. Net Premium</span><span>${fmtOMR(s9.i_netPremium)}</span></div>
            <div class="wf-row"><span>j. Supervision Fee (0.6%)</span><span>${fmtOMR(s9.j_supervisionFee)}</span></div>
            <div class="wf-row"><span>k. Emergency Fund (1.0%)</span><span>${fmtOMR(s9.k_emergencyFundFee)}</span></div>
            <div class="wf-row total"><span>l. Paid Premium</span><span>${fmtOMR(s9.l_paidPremium)}</span></div>
          </div>
          <p class="small muted" style="margin:10px 0 0">Clause 11 Excess: <strong>${fmtOMR(r.excessPreview.excessOMR)}</strong> · TP BI Unlimited · TP MD OMR 150k</p>
        </div>

        <div class="card">
          <div class="card-header"><h3>AI Loading Check (L1/L2)</h3><span class="badge ${ldr.recommendedPct > 0 ? 'badge-warn' : 'badge-ok'}">${ldr.recommendedPct > 0 ? `+${ldr.recommendedPct}% UW Review` : `${ldr.recommendedPct}% Clean`}</span></div>
          ${ldr.factors.length
            ? ldr.factors.map((f) => `<div class="small row between" style="padding:3px 0"><span>${esc(f.factor)}</span><strong class="mono">${f.impactPct > 0 ? '+' : ''}${f.impactPct}%</strong></div>`).join('')
            : '<div class="small muted">Clean private risk — eligible for STP issuance.</div>'}
          <div class="small muted" style="margin-top:8px"><strong>PDPL Art. 14 Guardrail:</strong> Loading is <strong>never</strong> auto-applied; requires human underwriter approval.</div>
        </div>

        <div class="card">
          <div class="card-header"><h3>Save Quote &amp; Issue Policy</h3></div>
          <label class="field-label" for="q-pay-basis">Payment / Binding Basis</label>
          <select id="q-pay-basis">
            <option value="RECEIPT">Mandatory Verified Payment Receipt</option>
            <option value="CREDIT_ACCOUNT">Approved Credit Account (Broker / Corp)</option>
            <option value="FINANCE_OVERRIDE">Four-Eyes Finance Override</option>
          </select>
          <div class="stack" style="gap:8px;margin-top:12px">
            <button type="button" class="btn btn-secondary btn-full" id="btn-save-quote">Save Quote Draft <kbd>Alt+S</kbd></button>
            <button type="button" class="btn btn-primary btn-full" id="btn-quick-issue">Create, Verify &amp; Bind Policy <kbd>Alt+Enter</kbd></button>
          </div>
          ${ctx.lastBoundResult ? `
            <div class="alert alert-ok" style="margin-top:12px">
              <strong>Policy Bound: ${esc(ctx.lastBoundResult.policyNo)}</strong><br/>
              Basis: ${esc(ctx.lastBoundResult.bindingBasis)} · Status: ${esc(ctx.lastBoundResult.collectedStatus)}
              ${ctx.lastBoundResult.orangeCard ? `<br/>Orange Card: <strong>${esc(ctx.lastBoundResult.orangeCard.cardNo)}</strong>` : ''}
            </div>
            <div class="qr-card" style="margin-top:8px">
              <img src="${ctx.lastBoundResult.qrDataUrl}" alt="Policy QR Code" />
              <div class="small"><strong>Scannable QR Schedule</strong><br/><span class="mono">${esc(ctx.lastBoundResult.qrToken)}</span><br/><button type="button" class="btn btn-ghost btn-sm" id="btn-open-last-pol">View Schedule →</button></div>
            </div>` : ''}
        </div>
      </aside>
    </div>
  `;
  return html;
}

export function bindQuoteEvents(ctx, container) {
  const q = ctx.quoteDraft;
  const rerender = () => ctx.navigate('quote', { keepDraft: true });

  const doVinLookup = async (val) => {
    const vin = (val ?? container.querySelector('#q-vin').value).trim().toUpperCase();
    if (!vin) return;
    const res = await ctx.api(`/api/lookup/vin/${encodeURIComponent(vin)}`);
    q.vehicle = { ...q.vehicle, ...res.prefill, vin };
    q.sumInsured = res.prefill.marketValueOMR || q.sumInsured;
    q.vinFields = res.fields;
    q.lookupConflicts = res.conflicts || [];
    ctx.toast(`VIN enriched in ${res.elapsedMs}ms (${Object.keys(res.fields).length} fields)`, 'ok');
    await rerender();
    const idEl = document.getElementById('q-id');
    if (idEl) idEl.focus();
  };

  const doIdLookup = async (val) => {
    const idNo = (val ?? container.querySelector('#q-id').value).trim();
    if (!idNo) return;
    const isLic = idNo.toUpperCase().startsWith('DL-');
    const res = await ctx.api(`/api/lookup/${isLic ? 'license' : 'identity'}/${encodeURIComponent(idNo)}`);
    if (res.found) {
      const dobYear = res.prefill.dob ? Number(String(res.prefill.dob).slice(0, 4)) : 1990;
      const licYear = res.prefill.licenseIssueDate ? Number(String(res.prefill.licenseIssueDate).slice(0, 4)) : 2018;
      q.schedule1 = {
        ...q.schedule1, ...res.prefill,
        driverAge: Math.max(18, 2026 - dobYear),
        licenseYears: Math.max(0, 2026 - licYear)
      };
      q.idFields = res.fields;
      q.lookupConflicts = [...(q.lookupConflicts || []), ...(res.conflicts || [])];
      ctx.toast(`Identity pre-filled in ${res.elapsedMs}ms (${res.sources[1]?.name})`, 'ok');
      await rerender();
    } else {
      ctx.toast('Not found in internal/ROP — manual entry allowed.', 'warn');
    }
  };

  container.querySelector('#btn-lookup-vin')?.addEventListener('click', () => doVinLookup());
  container.querySelector('#q-vin')?.addEventListener('input', (e) => {
    q.vehicle.vin = e.target.value.toUpperCase();
    if (e.target.value.trim().length === 17) doVinLookup(e.target.value);
  });
  container.querySelector('#btn-lookup-id')?.addEventListener('click', () => doIdLookup());
  container.querySelectorAll('.sample-vin').forEach((b) => b.addEventListener('click', () => doVinLookup(b.dataset.val)));
  container.querySelectorAll('.sample-id').forEach((b) => b.addEventListener('click', () => doIdLookup(b.dataset.val)));

  const syncFields = () => {
    q.schedule1.fullName = container.querySelector('#q-name')?.value || q.schedule1.fullName;
    q.schedule1.mobile = container.querySelector('#q-mobile')?.value || '';
    q.schedule1.city = container.querySelector('#q-city')?.value || 'Muscat';
    q.schedule1.licenseNo = container.querySelector('#q-license')?.value || '';
    q.schedule1.driverAge = Number(container.querySelector('#q-age')?.value || 32);
    q.schedule1.licenseYears = Number(container.querySelector('#q-lic-yrs')?.value || 8);
    q.vehicle.year = Number(container.querySelector('#q-year')?.value || 2024);
    q.sumInsured = Number(container.querySelector('#q-sum')?.value || 8500);
    q.vehicle.usage = container.querySelector('#q-usage')?.value || 'Private';
    q.vehicle.vehicleType = q.vehicle.usage === 'Heavy Commercial' ? 'heavy_commercial' : q.vehicle.usage === 'Light Commercial' ? 'light_commercial' : ['Rent a Car', 'Driving School'].includes(q.vehicle.usage) ? 'rent_or_school' : 'private';
    q.claimFreeYears = Number(container.querySelector('#q-ncd')?.value || 0);
    q.priorClaimsCount = Number(container.querySelector('#q-prior')?.value || 0);
  };

  ['#q-age', '#q-lic-yrs', '#q-year', '#q-sum', '#q-usage', '#q-ncd', '#q-prior'].forEach((sel) => {
    container.querySelector(sel)?.addEventListener('change', () => { syncFields(); rerender(); });
  });
  container.querySelectorAll('input[name="coverType"]').forEach((r) => r.addEventListener('change', () => {
    syncFields(); q.coverType = r.value; rerender();
  }));
  container.querySelectorAll('.s2-plus').forEach((cb) => cb.addEventListener('change', () => {
    syncFields();
    q.schedule2Plus = [...container.querySelectorAll('.s2-plus:checked')].map((x) => x.value);
    rerender();
  }));
  container.querySelectorAll('.s3-addon').forEach((cb) => cb.addEventListener('change', () => {
    syncFields();
    q.schedule3Addons = [...container.querySelectorAll('.s3-addon:checked')].map((x) => x.value);
    rerender();
  }));
  container.querySelector('#q-orange-toggle')?.addEventListener('change', (e) => {
    syncFields(); q.includeOrangeCard = e.target.checked; rerender();
  });
  container.querySelectorAll('.oc-pick').forEach((btn) => btn.addEventListener('click', () => {
    const code = btn.dataset.code;
    if (code === 'SA') {
      ctx.toast('Saudi Arabia is NOT an Orange Card member (RD 50/77). Use Manafith border TPL.', 'err');
      return;
    }
    if (q.orangeCardCountries.includes(code)) q.orangeCardCountries = q.orangeCardCountries.filter((c) => c !== code);
    else q.orangeCardCountries.push(code);
    rerender();
  }));

  container.querySelector('#btn-save-quote')?.addEventListener('click', async () => {
    syncFields();
    const res = await ctx.api('/api/quotes', { method: 'POST', body: JSON.stringify(q) });
    ctx.toast(`Quote ${res.quoteNo} saved (${res.status})`, 'ok');
    ctx.lastSavedQuoteId = res.quoteId;
    if (res.status === 'PENDING_UW') ctx.toast('Loading recommended — routed to Underwriter approval (PDPL Art. 14).', 'warn');
  });

  container.querySelector('#btn-quick-issue')?.addEventListener('click', async () => {
    syncFields();
    const basis = container.querySelector('#q-pay-basis')?.value || 'RECEIPT';
    const created = await ctx.api('/api/quotes', { method: 'POST', body: JSON.stringify(q) });
    if (created.status === 'PENDING_UW') {
      ctx.toast(`Quote ${created.quoteNo} requires Underwriter approval before binding (AI loading NOT auto-applied).`, 'warn');
      return;
    }
    if (basis === 'RECEIPT') {
      // Check if user is FINANCE/ADMIN to auto-verify demo receipt, else submit pending receipt
      const rcpNo = `RCP-PORTAL-${Date.now().toString().slice(-5)}`;
      const rcp = await ctx.api('/api/receipts', {
        method: 'POST',
        body: JSON.stringify({
          receiptNo: rcpNo, quoteId: created.quoteId,
          amountOMR: created.rating.schedule9.l_paidPremium,
          payerName: q.schedule1.fullName || 'Insured', paymentMethod: 'BANK_TRANSFER', attachmentName: 'payment_slip.pdf'
        })
      });
      if (['FINANCE', 'ADMIN'].includes(ctx.user.role)) {
        await ctx.api(`/api/receipts/${rcp.receipt.id}/verify`, { method: 'POST', body: JSON.stringify({ status: 'VERIFIED', reconcile: true }) });
      } else {
        ctx.toast(`Receipt ${rcpNo} uploaded as PENDING. Finance must verify before policy binding.`, 'warn');
        return;
      }
    }
    const bound = await ctx.api(`/api/quotes/${created.quoteId}/bind`, {
      method: 'POST',
      body: JSON.stringify({ paymentBasis: basis, esignName: q.schedule1.fullName || ctx.user.name, orangeCardCountries: q.orangeCardCountries })
    });
    ctx.lastBoundResult = bound;
    ctx.toast(`Policy ${bound.policyNo} bound & QR generated!`, 'ok');
    rerender();
  });

  container.querySelector('#btn-open-last-pol')?.addEventListener('click', () => {
    if (ctx.lastBoundResult?.policyId) ctx.openPolicyDrawer(ctx.lastBoundResult.policyId);
  });
}

// ---------- POLICIES & ORANGE CARD ----------
export async function renderPoliciesView(ctx) {
  const [polRes, ocRes, qRes] = await Promise.all([
    ctx.api('/api/policies'),
    ctx.api('/api/orange-cards'),
    ctx.api('/api/quotes')
  ]);
  const pendingQuotes = qRes.quotes.filter((x) => x.status !== 'BOUND');
  return `
    <div class="stack">
      <div class="card">
        <div class="card-header"><h2>Active Policies &amp; QR Schedules</h2><span class="badge badge-neutral">${polRes.policies.length} in scope</span></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Policy No</th><th>Client</th><th>Vehicle / VIN</th><th>Cover</th><th>Premium</th><th>Binding / Collection</th><th>Orange Card</th><th>Actions</th></tr></thead>
            <tbody>
              ${polRes.policies.map((p) => `
                <tr>
                  <td class="mono"><strong>${esc(p.policy_no)}</strong><div class="small muted">${esc(p.start_date)} → ${esc(p.end_date)}</div></td>
                  <td>${esc(p.client_name)}<div class="small muted">${esc(p.agency_name)}</div></td>
                  <td>${esc(p.year)} ${esc(p.make)} ${esc(p.model)}<div class="small mono muted">${esc(p.vin)}</div></td>
                  <td><span class="badge badge-info">${esc(p.cover_type)}</span></td>
                  <td class="mono">${fmtOMR(p.paid_premium_omr)}</td>
                  <td><span class="badge ${p.collected_status === 'COLLECTED' ? 'badge-ok' : 'badge-warn'}">${esc(p.binding_basis)} · ${esc(p.collected_status)}</span></td>
                  <td>${p.orange_card_no ? `<span class="badge badge-accent">${esc(p.orange_card_no)}</span>` : '<span class="muted small">None</span>'}</td>
                  <td>
                    <div class="row" style="gap:4px">
                      <button class="btn btn-secondary btn-sm btn-view-pol" data-id="${p.id}">Schedule / QR</button>
                      ${!p.orange_card_no ? `<button class="btn btn-accent btn-sm btn-issue-oc" data-id="${p.id}">+ Orange Card</button>` : ''}
                    </div>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      ${pendingQuotes.length ? `
        <div class="card">
          <div class="card-header"><h2>Open Quotes &amp; Underwriter Loading Queue</h2><span class="badge badge-warn">${pendingQuotes.length}</span></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Quote No</th><th>Client</th><th>Cover</th><th>Paid Premium</th><th>Loading Gate</th><th>Actions</th></tr></thead>
              <tbody>
                ${pendingQuotes.map((q) => `
                  <tr>
                    <td class="mono">${esc(q.quote_no)}</td>
                    <td>${esc(q.client_name)}</td>
                    <td>${esc(q.cover_type)}</td>
                    <td class="mono">${fmtOMR(q.paid_premium_omr)}</td>
                    <td><span class="badge ${q.loading_status === 'PENDING_UW_APPROVAL' ? 'badge-warn' : 'badge-ok'}">${esc(q.loading_status)}</span></td>
                    <td>
                      ${q.loading_status === 'PENDING_UW_APPROVAL' && ['UNDERWRITER', 'ADMIN'].includes(ctx.user.role)
                        ? `<button class="btn btn-primary btn-sm btn-uw-approve" data-id="${q.id}">Approve Loading</button> <button class="btn btn-secondary btn-sm btn-uw-reject" data-id="${q.id}">Waive (0%)</button>`
                        : `<span class="small muted">Awaiting UW / Bind</span>`}
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>` : ''}

      <div class="card">
        <div class="card-header"><h2>GCC / Arab Orange Card Registry (RD 50/77)</h2><span class="badge badge-accent">Saudi Arabia Excluded → Manafith</span></div>
        <div class="grid-3">
          ${ocRes.orangeCards.map((oc) => `
            <div class="qr-card">
              <img src="${oc.qrDataUrl}" alt="Orange Card QR ${esc(oc.card_no)}" />
              <div class="small">
                <strong class="mono">${esc(oc.card_no)}</strong><br/>
                Policy: <span class="mono">${esc(oc.policy_no)}</span><br/>
                Countries: <strong>${oc.countries.join(', ')}</strong><br/>
                Bureau: <span class="mono">${esc(oc.bureau_sync_id)}</span><br/>
                Fee: <strong>${fmtOMR(oc.fee_omr)}</strong> (TPL Only)
              </div>
            </div>
          `).join('') || '<p class="muted small">No Orange Cards issued yet.</p>'}
        </div>
        <div class="alert alert-warn" style="margin-top:12px">
          <strong>Test Saudi Arabia Block:</strong>
          <button class="btn btn-secondary btn-sm" id="btn-test-sa-block">Validate Countries ['OM','AE','SA']</button>
          <span id="sa-block-out" class="small" style="margin-inline-start:10px"></span>
        </div>
      </div>
    </div>
  `;
}

export function bindPoliciesEvents(ctx, container) {
  container.querySelectorAll('.btn-view-pol').forEach((b) => b.addEventListener('click', () => ctx.openPolicyDrawer(b.dataset.id)));
  container.querySelectorAll('.btn-issue-oc').forEach((b) => b.addEventListener('click', async () => {
    const res = await ctx.api(`/api/policies/${b.dataset.id}/orange-card`, { method: 'POST', body: JSON.stringify({ countries: ['OM', 'AE', 'BH', 'QA'] }) });
    ctx.toast(`Orange Card ${res.orangeCard.cardNo} issued (OMR ${res.orangeCard.feeOMR.toFixed(3)})`, 'ok');
    ctx.navigate('policies');
  }));
  container.querySelectorAll('.btn-uw-approve').forEach((b) => b.addEventListener('click', async () => {
    await ctx.api(`/api/quotes/${b.dataset.id}/loading-decision`, { method: 'POST', body: JSON.stringify({ decision: 'APPROVE', note: 'Underwriter reviewed driver profile & approved.' }) });
    ctx.toast('Loading approved by Underwriter — quote ready for binding.', 'ok');
    ctx.navigate('policies');
  }));
  container.querySelectorAll('.btn-uw-reject').forEach((b) => b.addEventListener('click', async () => {
    await ctx.api(`/api/quotes/${b.dataset.id}/loading-decision`, { method: 'POST', body: JSON.stringify({ decision: 'REJECT', appliedPct: 0, note: 'Waived after clean history check.' }) });
    ctx.toast('Loading waived (0%) by Underwriter.', 'ok');
    ctx.navigate('policies');
  }));
  container.querySelector('#btn-test-sa-block')?.addEventListener('click', async () => {
    const res = await ctx.api('/api/orange-cards/validate-countries', { method: 'POST', body: JSON.stringify({ countries: ['OM', 'AE', 'SA'] }) });
    const out = container.querySelector('#sa-block-out');
    if (out) out.innerHTML = res.valid ? 'OK' : `<strong>BLOCKED:</strong> ${esc(res.blocked[0]?.reason)}`;
    ctx.toast('RD 50/77 Guardrail blocked Saudi Arabia (use Manafith).', 'warn');
  });
}
