import { renderVehicleSvg, SVG_VIEWS } from './svgDamage.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtOMR = (n) => `OMR ${Number(n || 0).toFixed(3)}`;

export async function renderClaimsView(ctx) {
  const [listRes, polRes] = await Promise.all([
    ctx.api('/api/claims'),
    ctx.api('/api/policies')
  ]);
  const claims = listRes.claims;
  if (!ctx.selectedClaimId && claims.length) ctx.selectedClaimId = claims[0].id;
  const detail = ctx.selectedClaimId ? await ctx.api(`/api/claims/${ctx.selectedClaimId}`) : null;
  const cl = detail?.claim;
  const zones = detail?.damageZones || [];
  const docs = detail?.documents || [];
  const sevEntries = Object.entries(ctx.catalog.damageSeverity);
  const viewKey = ctx.damageView || 'front';
  const focusId = ctx.focusedZoneId || SVG_VIEWS[viewKey].zones[0].id;

  return `
    <div class="split-claim">
      <div class="stack">
        <div class="card">
          <div class="card-header"><h2>Claims Queue</h2><button class="btn btn-primary btn-sm" id="btn-toggle-fnol">+ New FNOL</button></div>
          <div class="stack" style="gap:8px">
            ${claims.map((c) => `
              <button class="persona-btn ${c.id === ctx.selectedClaimId ? 'selected' : ''}" data-claim-id="${c.id}" style="width:100%;${c.id === ctx.selectedClaimId ? 'background:var(--brand-soft);border-color:var(--brand)' : ''}">
                <div class="row between" style="width:100%"><strong class="mono">${esc(c.claim_no)}</strong><span class="badge ${c.status === 'SETTLED' ? 'badge-ok' : c.status === 'DENIED' ? 'badge-err' : 'badge-warn'}">${esc(c.status)}</span></div>
                <small>${esc(c.client_name)} · ${esc(c.make)} ${esc(c.model)}</small>
                <small class="mono">Est: ${fmtOMR(c.ai_estimate_mid_omr)} · ${esc(c.routing_track)}</small>
              </button>
            `).join('') || '<p class="muted small">No claims in your scope.</p>'}
          </div>
        </div>

        <div id="fnol-form-card" class="card ${ctx.showFnolForm ? '' : 'hidden'}">
          <div class="card-header"><h3>New FNOL (L2 Agent — No Auto-Deny)</h3></div>
          <div class="stack" style="gap:8px">
            <div><label class="field-label">Policy</label>
              <select id="fnol-pol">${polRes.policies.map((p) => `<option value="${p.id}">${esc(p.policy_no)} — ${esc(p.client_name)}</option>`).join('')}</select>
            </div>
            <div class="form-grid-2">
              <div><label class="field-label">Driver Name</label><input id="fnol-driver" value="Hamad Unlisted Driver" /></div>
              <div><label class="field-label">Driver Age</label><input id="fnol-age" type="number" value="23" /></div>
            </div>
            <div class="form-grid-2">
              <div><label class="field-label">ROP Report No.</label><input id="fnol-rop" value="ROP-2026-88321" /></div>
              <div><label class="field-label">Garage Quote (OMR)</label><input id="fnol-garage" type="number" placeholder="Optional" /></div>
            </div>
            <div><label class="field-label">Accident Narrative</label><textarea id="fnol-narrative">Rear bumper and tailgate impact at roundabout junction.</textarea></div>
            <button class="btn btn-primary btn-full" id="btn-submit-fnol">Open FNOL Claim File</button>
          </div>
        </div>
      </div>

      ${cl ? `
        <div class="stack">
          <!-- Header Metrics -->
          <div class="card">
            <div class="card-header">
              <div>
                <h2 class="mono">${esc(cl.claim_no)} <span class="badge ${cl.is_ctl ? 'badge-err' : 'badge-info'}">${cl.is_ctl ? 'CTL >75%' : esc(cl.routing_track)}</span></h2>
                <div class="small muted">Policy: <span class="mono">${esc(cl.policy_no)}</span> · ${esc(cl.year)} ${esc(cl.make)} ${esc(cl.model)} · Decision SLA due: <strong>${esc(cl.decision_due_date)}</strong></div>
              </div>
              <div class="row" style="gap:6px">
                <button class="btn btn-secondary btn-sm" id="btn-validate-cov">Run Coverage &amp; Fraud Check</button>
                <button class="btn btn-accent btn-sm" id="btn-ai-premark">AI Pre-Mark <kbd>A</kbd></button>
              </div>
            </div>
            <div class="grid-4">
              <div class="kpi"><div class="kpi-label">Excess (Clause 11)</div><div class="kpi-value" style="font-size:18px">${fmtOMR(cl.excess_omr)}</div><div class="kpi-sub">${cl.is_driver_listed ? 'Listed driver' : 'Non-listed (NOT voided!)'}</div></div>
              <div class="kpi"><div class="kpi-label">AI Estimate Range</div><div class="kpi-value" style="font-size:16px">${Number(cl.ai_estimate_low_omr || 0).toFixed(0)}–${Number(cl.ai_estimate_high_omr || 0).toFixed(0)}</div><div class="kpi-sub">Mid: ${fmtOMR(cl.ai_estimate_mid_omr)}</div></div>
              <div class="kpi"><div class="kpi-label">Garage Variance</div><div class="kpi-value" style="font-size:18px;color:${cl.variance_flagged ? 'var(--err)' : 'var(--ok)'}">${cl.variance_pct !== null ? `${cl.variance_pct}%` : '—'}</div><div class="kpi-sub">${cl.garage_estimate_omr ? fmtOMR(cl.garage_estimate_omr) : 'No quote'}</div></div>
              <div class="kpi"><div class="kpi-label">Fraud Triage (L1)</div><div class="kpi-value" style="font-size:18px">${cl.fraud_score}/100</div><div class="kpi-sub">${esc(cl.fraud_tier)}</div></div>
            </div>
          </div>

          <!-- Interactive 5-View Keyboard-Usable SVG Damage Marker -->
          <div class="card" id="damage-workspace" tabindex="0">
            <div class="card-header">
              <h3>Interactive Vehicle Damage Marker (Keyboard-First)</h3>
              <span class="small muted">Keys: <kbd>←↑↓→</kbd> zone · <kbd>Space</kbd> select · <kbd>1–5</kbd> severity · <kbd>P</kbd> photo</span>
            </div>
            <div class="damage-toolbar">
              <div class="view-tabs" role="tablist">
                ${Object.entries(SVG_VIEWS).map(([k, v]) => `<button type="button" class="view-tab ${viewKey === k ? 'active' : ''}" data-svg-view="${k}">${esc(v.label)}</button>`).join('')}
              </div>
              <div class="sev-legend">
                ${sevEntries.map(([k, s]) => `<button type="button" class="sev-pill ${ctx.activeSeverity === Number(k) ? 'active' : ''}" data-sev="${k}"><span class="sev-dot" style="background:${s.color}"></span>${k}: ${esc(s.en)}</button>`).join('')}
              </div>
            </div>
            <div class="svg-stage" id="svg-stage">${renderVehicleSvg(viewKey, zones, focusId)}</div>
            <div class="row between" style="margin-top:10px">
              <span class="small">Focused Zone: <strong class="mono">${esc(focusId)}</strong> · Total Marked: <strong>${zones.length}</strong></span>
              <div class="row" style="gap:6px">
                <button class="btn btn-secondary btn-sm" id="btn-link-photo">Link Photo <kbd>P</kbd></button>
                <button class="btn btn-secondary btn-sm" id="btn-clear-zone">Clear Zone</button>
              </div>
            </div>
            ${zones.length ? `
              <div class="table-wrap" style="margin-top:12px">
                <table>
                  <thead><tr><th>View / Zone</th><th>Severity</th><th>Photo</th><th>Source / Confirmation</th></tr></thead>
                  <tbody>
                    ${zones.map((z) => {
                      const sm = ctx.catalog.damageSeverity[z.severity] || {};
                      return `<tr><td class="mono">${esc(z.view)} / ${esc(z.zone_id)}</td><td><span class="badge" style="background:${z.color};color:#fff">${z.severity} · ${esc(sm.en)}</span></td><td class="mono small">${z.photo_ref ? esc(z.photo_ref) : '<span class="muted">None</span>'}</td><td>${z.ai_premarked ? `AI ${(z.confidence * 100).toFixed(0)}%` : 'Manual'} · ${z.human_confirmed ? '<span class="badge badge-ok">Confirmed</span>' : '<span class="badge badge-warn">Needs Review</span>'}</td></tr>`;
                    }).join('')}
                  </tbody>
                </table>
              </div>` : ''}
          </div>

          <!-- 7-Item Completion Checklist & Estimate / Settlement -->
          <div class="grid-2">
            <div class="card">
              <div class="card-header"><h3>Accident File Completion (7 Items)</h3><span class="badge ${cl.file_completed_at ? 'badge-ok' : 'badge-warn'}">${cl.file_completed_at ? 'Complete' : 'Pending'}</span></div>
              <div class="checklist">
                ${docs.map((d) => `
                  <div class="check-item">
                    <div class="small"><strong>${esc(d.label_en)}</strong><div class="muted">${esc(d.label_ar || '')}</div></div>
                    <button class="btn btn-sm ${d.status === 'SUBMITTED' || d.status === 'VERIFIED' ? 'btn-primary' : 'btn-secondary'} btn-toggle-doc" data-doc="${esc(d.doc_type)}" data-next="${d.status === 'SUBMITTED' ? 'PENDING' : 'SUBMITTED'}">${esc(d.status)}</button>
                  </div>
                `).join('')}
              </div>
              <div class="small muted" style="margin-top:8px">Ch.6 Cl. 17–18: Repair SLA 30 days &amp; Cash SLA 14 days start from Completion Date.</div>
            </div>

            <div class="card">
              <div class="card-header"><h3>Estimate, Reserve &amp; Human Decision</h3></div>
              <div class="stack" style="gap:10px">
                <div class="input-group">
                  <input id="clm-garage-est" type="number" placeholder="Garage Estimate (OMR)" value="${esc(cl.garage_estimate_omr || '')}" />
                  <button class="btn btn-secondary btn-sm" id="btn-recalc-est">Recalc Variance</button>
                </div>
                <div class="alert alert-info small">
                  Reserve: <strong class="mono">${fmtOMR(cl.reserve_omr)}</strong> · CTL Ratio: <strong>${(Number(cl.ctl_ratio || 0) * 100).toFixed(1)}%</strong> (Threshold 75%).<br/>
                  FSA 2026 cash settlement pays <strong>70% upfront / 30% on repair proof</strong>.
                </div>
                <div class="row" style="gap:6px">
                  <button class="btn btn-secondary btn-sm" id="btn-stp-settle">Run STP (≤ OMR 750)</button>
                  <button class="btn btn-primary btn-sm" id="btn-approve-claim">Human Approve / Settle</button>
                </div>
                <div style="border-top:1px solid var(--border);padding-top:10px">
                  <label class="field-label">Written Denial Reason (Human Only — Ch.6 Cl. 22, ≤ 14d)</label>
                  <textarea id="clm-deny-reason" placeholder="Mandatory written regulatory/policy clause justification (min 15 chars)…"></textarea>
                  <button class="btn btn-danger btn-sm" id="btn-deny-claim" style="margin-top:6px">Issue Human Denial w/ Written Reason</button>
                </div>
              </div>
            </div>
          </div>
        </div>` : '<div class="card"><p class="muted">Select or open a claim.</p></div>'}
    </div>
  `;
}

export function bindClaimsEvents(ctx, container) {
  container.querySelectorAll('[data-claim-id]').forEach((b) => b.addEventListener('click', () => {
    ctx.selectedClaimId = b.dataset.claimId;
    ctx.navigate('claims');
  }));
  container.querySelector('#btn-toggle-fnol')?.addEventListener('click', () => {
    ctx.showFnolForm = !ctx.showFnolForm;
    ctx.navigate('claims');
  });
  container.querySelector('#btn-submit-fnol')?.addEventListener('click', async () => {
    const res = await ctx.api('/api/claims', {
      method: 'POST',
      body: JSON.stringify({
        policyId: container.querySelector('#fnol-pol').value,
        driverName: container.querySelector('#fnol-driver').value,
        driverAge: Number(container.querySelector('#fnol-age').value || 30),
        ropReportNo: container.querySelector('#fnol-rop').value,
        garageEstimateOMR: container.querySelector('#fnol-garage').value || null,
        accidentNarrative: container.querySelector('#fnol-narrative').value
      })
    });
    ctx.selectedClaimId = res.claimId;
    ctx.showFnolForm = false;
    ctx.toast(`FNOL ${res.claimNo} opened. Excess: ${fmtOMR(res.excess.excessOMR)} (${res.excess.voidsClaim ? 'VOID' : 'NOT voided'}).`, 'ok');
    ctx.navigate('claims');
  });

  if (!ctx.selectedClaimId) return;

  const markFocusedZone = async (severity, photoRef = null) => {
    const view = ctx.damageView || 'front';
    const zoneId = ctx.focusedZoneId || SVG_VIEWS[view].zones[0].id;
    await ctx.api(`/api/claims/${ctx.selectedClaimId}/damage`, {
      method: 'POST',
      body: JSON.stringify({ zones: [{ view, zone_id: zoneId, severity, photo_ref: photoRef, human_confirmed: true }] })
    });
    ctx.toast(`Marked ${view}/${zoneId} as severity ${severity}${photoRef ? ' + photo linked' : ''}`, 'ok');
    ctx.navigate('claims');
  };

  container.querySelectorAll('[data-svg-view]').forEach((t) => t.addEventListener('click', () => {
    ctx.damageView = t.dataset.svgView;
    ctx.focusedZoneId = SVG_VIEWS[ctx.damageView].zones[0].id;
    ctx.navigate('claims');
  }));
  container.querySelectorAll('[data-sev]').forEach((p) => p.addEventListener('click', () => {
    ctx.activeSeverity = Number(p.dataset.sev);
    ctx.navigate('claims');
  }));
  container.querySelectorAll('#svg-stage [data-zone-id]').forEach((g) => {
    g.addEventListener('click', () => {
      ctx.focusedZoneId = g.dataset.zoneId;
      markFocusedZone(ctx.activeSeverity || 2);
    });
  });

  // Keyboard navigation for SVG damage marking: Arrow keys, Space, 1-5, P, A
  const ws = container.querySelector('#damage-workspace');
  ws?.addEventListener('keydown', async (e) => {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
    const view = ctx.damageView || 'front';
    const list = SVG_VIEWS[view].zones;
    let idx = list.findIndex((z) => z.id === (ctx.focusedZoneId || list[0].id));
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      ctx.focusedZoneId = list[(idx + 1) % list.length].id;
      ctx.navigate('claims');
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      ctx.focusedZoneId = list[(idx - 1 + list.length) % list.length].id;
      ctx.navigate('claims');
    } else if (e.key === ' ') {
      e.preventDefault();
      await markFocusedZone(ctx.activeSeverity || 2);
    } else if (['1', '2', '3', '4', '5'].includes(e.key)) {
      e.preventDefault();
      ctx.activeSeverity = Number(e.key);
      await markFocusedZone(Number(e.key));
    } else if (e.key.toLowerCase() === 'p') {
      e.preventDefault();
      await markFocusedZone(ctx.activeSeverity || 2, `photo_${ctx.focusedZoneId || list[0].id}.jpg`);
    } else if (e.key.toLowerCase() === 'a') {
      e.preventDefault();
      container.querySelector('#btn-ai-premark')?.click();
    }
  });

  container.querySelector('#btn-link-photo')?.addEventListener('click', () => markFocusedZone(ctx.activeSeverity || 2, `evidence_${Date.now().toString().slice(-4)}.jpg`));
  container.querySelector('#btn-clear-zone')?.addEventListener('click', async () => {
    const view = ctx.damageView || 'front';
    const zoneId = ctx.focusedZoneId || SVG_VIEWS[view].zones[0].id;
    await ctx.api(`/api/claims/${ctx.selectedClaimId}/damage/${view}/${zoneId}`, { method: 'DELETE' });
    ctx.toast(`Cleared ${view}/${zoneId}`, 'ok');
    ctx.navigate('claims');
  });
  container.querySelector('#btn-ai-premark')?.addEventListener('click', async () => {
    const res = await ctx.api(`/api/claims/${ctx.selectedClaimId}/damage/ai-premark`, { method: 'POST', body: JSON.stringify({ impactSide: ctx.damageView || 'front' }) });
    ctx.toast(`AI pre-marked ${res.suggestions.length} zone(s) — human confirmation required.`, 'warn');
    ctx.navigate('claims');
  });
  container.querySelector('#btn-validate-cov')?.addEventListener('click', async () => {
    const res = await ctx.api(`/api/claims/${ctx.selectedClaimId}/validate-coverage`, { method: 'POST' });
    ctx.toast(`Coverage valid · Excess ${fmtOMR(res.excess.excessOMR)} · Fraud ${res.fraud.riskScore} (${res.routingTrack})`, 'ok');
    ctx.navigate('claims');
  });
  container.querySelectorAll('.btn-toggle-doc').forEach((b) => b.addEventListener('click', async () => {
    await ctx.api(`/api/claims/${ctx.selectedClaimId}/documents/${b.dataset.doc}`, { method: 'PATCH', body: JSON.stringify({ status: b.dataset.next, fileRef: `${b.dataset.doc.toLowerCase()}.pdf` }) });
    ctx.toast(`Document ${b.dataset.doc} → ${b.dataset.next}`, 'ok');
    ctx.navigate('claims');
  }));
  container.querySelector('#btn-recalc-est')?.addEventListener('click', async () => {
    const g = container.querySelector('#clm-garage-est').value;
    const res = await ctx.api(`/api/claims/${ctx.selectedClaimId}/estimate`, { method: 'POST', body: JSON.stringify({ garageEstimateOMR: g ? Number(g) : null }) });
    ctx.toast(`Estimate recalculated: ${fmtOMR(res.estimate.netEstimateOMR)} ${res.estimate.varianceCheck?.flagged ? '⚠ Variance >15%' : ''}`, res.estimate.varianceCheck?.flagged ? 'warn' : 'ok');
    ctx.navigate('claims');
  });
  container.querySelector('#btn-stp-settle')?.addEventListener('click', async () => {
    const res = await ctx.api(`/api/claims/${ctx.selectedClaimId}/stp-settle`, { method: 'POST' });
    ctx.toast(`STP settled: ${fmtOMR(res.settlementAmountOMR)}`, 'ok');
    ctx.navigate('claims');
  });
  container.querySelector('#btn-approve-claim')?.addEventListener('click', async () => {
    const res = await ctx.api(`/api/claims/${ctx.selectedClaimId}/decision`, { method: 'POST', body: JSON.stringify({ decision: 'APPROVE' }) });
    ctx.toast(`Claim status: ${res.status} (${fmtOMR(res.settlementAmountOMR)})`, 'ok');
    ctx.navigate('claims');
  });
  container.querySelector('#btn-deny-claim')?.addEventListener('click', async () => {
    const reason = container.querySelector('#clm-deny-reason').value;
    await ctx.api(`/api/claims/${ctx.selectedClaimId}/decision`, { method: 'POST', body: JSON.stringify({ decision: 'DENY', writtenReason: reason, actorType: 'HUMAN' }) });
    ctx.toast('Human denial recorded with written reasons (Ch.6 Cl. 22).', 'warn');
    ctx.navigate('claims');
  });
}
