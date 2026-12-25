// Broker & Agent Portal, Credit & Receipt Control, AI Agents & RAG Studio, PDPL & Audit Trail

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtOMR = (n) => `OMR ${Number(n || 0).toFixed(3)}`;

// ---------- BROKER & AGENT PORTAL ----------
export async function renderBrokersView(ctx) {
  const [agRes, clRes, polRes, cmRes] = await Promise.all([
    ctx.api('/api/brokers/agencies'),
    ctx.api('/api/clients'),
    ctx.api('/api/policies'),
    ctx.api('/api/commissions')
  ]);
  return `
    <div class="stack">
      <div class="alert alert-info">
        <strong>Row-Level Client Segregation Active:</strong>
        ${ctx.user.role === 'BROKER_MANAGER' || ctx.user.role === 'BROKER_AGENT'
          ? `Scoped strictly to <strong>${esc(ctx.user.agency_name)} (${esc(ctx.user.agency_id)})</strong>. Cross-broker API access returns <code>403 Forbidden</code>.`
          : `Viewing as <strong>${esc(ctx.user.role)}</strong> (HQ full visibility). Switch to Al Muscat Brokers or Salalah Horizon Agents to verify strict isolation.`}
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h2>Agency Hierarchy &amp; Credit Snapshot</h2><span class="badge badge-neutral">${agRes.agencies.length}</span></div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Agency</th><th>Type</th><th>Comm %</th><th>Credit</th></tr></thead>
              <tbody>
                ${agRes.agencies.map((a) => `
                  <tr>
                    <td><strong>${esc(a.name)}</strong><div class="small muted mono">${esc(a.license_no)}</div></td>
                    <td><span class="badge badge-info">${esc(a.type)}</span></td>
                    <td class="mono">${a.commission_rate_pct}%</td>
                    <td>${a.credit_limit_omr ? `<span class="badge ${a.on_hold ? 'badge-err' : 'badge-ok'}">${a.on_hold ? 'HOLD' : 'OK'} · ${Number(a.outstanding_omr).toFixed(0)}/${Number(a.credit_limit_omr).toFixed(0)}</span>` : '<span class="muted small">Cash/Receipt</span>'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ${ctx.user.role === 'ADMIN' ? `
            <div style="margin-top:12px;padding-top:10px;border-top:1px solid var(--border)">
              <div class="small" style="font-weight:600;margin-bottom:6px">Audited Impersonation Control (Admin Only)</div>
              <div class="input-group">
                <select id="imp-user"><option value="U-BRK1">Tariq Al-Lawati (Al Muscat Brokers)</option><option value="U-BRK2">Khalid Al-Kathiri (Salalah Agents)</option></select>
                <input id="imp-reason" placeholder="Audit reason (min 10 chars)" value="Investigating commission reconciliation" />
                <button class="btn btn-accent btn-sm" id="btn-impersonate">Impersonate</button>
              </div>
            </div>` : ''}
        </div>

        <div class="card">
          <div class="card-header"><h2>Onboard Scoped Client</h2></div>
          <div class="form-grid-2">
            <div><label class="field-label">Civil ID / CR</label><input id="cli-id" placeholder="10554433" /></div>
            <div><label class="field-label">Full Name</label><input id="cli-name" placeholder="Mohammed Al-Zadjali" /></div>
            <div><label class="field-label">Mobile</label><input id="cli-mobile" placeholder="+96891112222" /></div>
            <div><label class="field-label">City</label><input id="cli-city" value="Muscat" /></div>
          </div>
          <label class="checkbox-row" style="margin-top:10px"><input type="checkbox" id="cli-consent" checked /><span class="small">PDPL Art. 10 explicit consent recorded (DPO: dpo@omanmotor.om)</span></label>
          <button class="btn btn-primary btn-sm" id="btn-onboard-cli" style="margin-top:10px">Onboard Client</button>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Scoped Clients</h2><span class="badge badge-neutral">${clRes.clients.length} visible</span></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>ID / CR</th><th>Agency</th><th>City / Mobile</th><th>PDPL Hold</th></tr></thead>
            <tbody>
              ${clRes.clients.map((c) => `<tr><td><strong>${esc(c.full_name)}</strong><div class="small muted">${esc(c.full_name_ar || '')}</div></td><td class="mono">${esc(c.id_number)}</td><td>${esc(c.agency_name)}</td><td>${esc(c.city)} · <span class="mono">${esc(c.mobile)}</span></td><td>${c.legal_hold ? '<span class="badge badge-warn">Legal Hold</span>' : '<span class="badge badge-ok">Consent OK</span>'}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Commission Requests &amp; Payouts (Collected Policies Only)</h2><span class="badge badge-accent">${cmRes.commissions.length}</span></div>
        <div class="row" style="margin-bottom:12px">
          <select id="com-pol-pick" style="max-width:420px">
            ${polRes.policies.map((p) => `<option value="${p.id}">${esc(p.policy_no)} — ${esc(p.collected_status)} (${fmtOMR(p.net_premium_omr)})</option>`).join('')}
          </select>
          <button class="btn btn-primary btn-sm" id="btn-req-comm">Request Commission</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Policy</th><th>Agency</th><th>Net Base</th><th>Rate</th><th>Commission</th><th>Status / Payout</th><th>Actions</th></tr></thead>
            <tbody>
              ${cmRes.commissions.map((cm) => `
                <tr>
                  <td class="mono">${esc(cm.policy_no)}</td><td>${esc(cm.agency_name)}</td><td class="mono">${fmtOMR(cm.base_premium_omr)}</td>
                  <td class="mono">${cm.rate_pct}%</td><td class="mono"><strong>${fmtOMR(cm.amount_omr)}</strong></td>
                  <td><span class="badge ${cm.status === 'PAID' ? 'badge-ok' : cm.status === 'APPROVED' ? 'badge-info' : 'badge-warn'}">${esc(cm.status)}</span> ${cm.payout_ref ? `<span class="mono small">${esc(cm.payout_ref)}</span>` : ''}</td>
                  <td>
                    ${cm.status === 'REQUESTED' && ['FINANCE', 'ADMIN'].includes(ctx.user.role) ? `<button class="btn btn-secondary btn-sm btn-cm-app" data-id="${cm.id}">Approve</button>` : ''}
                    ${cm.status === 'APPROVED' && ['FINANCE', 'ADMIN'].includes(ctx.user.role) ? `<button class="btn btn-primary btn-sm btn-cm-pay" data-id="${cm.id}">Pay Out</button>` : ''}
                  </td>
                </tr>
              `).join('') || '<tr><td colspan="7" class="muted small">No commission requests yet. Select a COLLECTED policy above to initiate.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

export function bindBrokersEvents(ctx, container) {
  container.querySelector('#btn-onboard-cli')?.addEventListener('click', async () => {
    await ctx.api('/api/clients', {
      method: 'POST',
      body: JSON.stringify({
        idNumber: container.querySelector('#cli-id').value,
        fullName: container.querySelector('#cli-name').value,
        mobile: container.querySelector('#cli-mobile').value,
        city: container.querySelector('#cli-city').value,
        pdplConsent: container.querySelector('#cli-consent').checked
      })
    });
    ctx.toast('Scoped client onboarded with PDPL consent proof.', 'ok');
    ctx.navigate('brokers');
  });
  container.querySelector('#btn-req-comm')?.addEventListener('click', async () => {
    const policyId = container.querySelector('#com-pol-pick').value;
    const res = await ctx.api('/api/commissions/request', { method: 'POST', body: JSON.stringify({ policyId }) });
    ctx.toast(`Commission requested: ${fmtOMR(res.commission.amount_omr)} (${res.commission.rate_pct}%)`, 'ok');
    ctx.navigate('brokers');
  });
  container.querySelectorAll('.btn-cm-app').forEach((b) => b.addEventListener('click', async () => {
    await ctx.api(`/api/commissions/${b.dataset.id}/approve`, { method: 'POST' });
    ctx.toast('Commission approved.', 'ok'); ctx.navigate('brokers');
  }));
  container.querySelectorAll('.btn-cm-pay').forEach((b) => b.addEventListener('click', async () => {
    await ctx.api(`/api/commissions/${b.dataset.id}/payout`, { method: 'POST' });
    ctx.toast('Commission paid & reconciliation batch assigned.', 'ok'); ctx.navigate('brokers');
  }));
  container.querySelector('#btn-impersonate')?.addEventListener('click', async () => {
    const res = await ctx.api('/api/auth/impersonate', {
      method: 'POST',
      body: JSON.stringify({ targetUserId: container.querySelector('#imp-user').value, reason: container.querySelector('#imp-reason').value })
    });
    ctx.startImpersonation(res.token, res.user);
  });
}

// ---------- CREDIT BASIS & RECEIPT CONTROL ----------
export async function renderFinanceView(ctx) {
  const [crRes, rcRes, ovRes, qRes] = await Promise.all([
    ctx.api('/api/credit-accounts'),
    ctx.api('/api/receipts'),
    ctx.api('/api/finance-overrides'),
    ctx.api('/api/quotes')
  ]);
  return `
    <div class="stack">
      <div class="card">
        <div class="card-header"><h2>Approved Credit Accounts &amp; Aging Control</h2><span class="badge badge-info">Blocks issuance when held or exceeded</span></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Agency / Corporate</th><th>Limit</th><th>Outstanding</th><th>0–30d</th><th>31–60d</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${crRes.accounts.map((a) => `
                <tr>
                  <td><strong>${esc(a.agency_name)}</strong><div class="small muted">${esc(a.agency_type)}</div></td>
                  <td class="mono">${fmtOMR(a.credit_limit_omr)}</td>
                  <td class="mono"><strong>${fmtOMR(a.outstanding_omr)}</strong></td>
                  <td class="mono">${fmtOMR(a.aging_0_30)}</td>
                  <td class="mono">${fmtOMR(a.aging_31_60)}</td>
                  <td><span class="badge ${a.on_hold ? 'badge-err' : 'badge-ok'}">${a.on_hold ? 'CREDIT HOLD' : 'APPROVED'}</span></td>
                  <td>${['FINANCE', 'ADMIN'].includes(ctx.user.role) ? `<button class="btn btn-sm btn-secondary btn-toggle-hold" data-id="${a.id}" data-hold="${a.on_hold ? 0 : 1}">${a.on_hold ? 'Release Hold' : 'Place Hold'}</button>` : '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h2>Upload Payment Receipt</h2></div>
          <div class="form-grid-2">
            <div><label class="field-label">Receipt No.</label><input id="rcp-no" value="OMR-RCP-${Date.now().toString().slice(-4)}" /></div>
            <div><label class="field-label">Amount (OMR)</label><input id="rcp-amt" type="number" step="0.001" value="350.000" /></div>
            <div><label class="field-label">Payer Name</label><input id="rcp-payer" value="Salim Rashid Al-Hinai" /></div>
            <div><label class="field-label">Method</label><select id="rcp-method"><option>BANK_TRANSFER</option><option>CARD_OMR</option><option>POS</option><option>CHEQUE</option></select></div>
          </div>
          <div style="margin-top:8px"><label class="field-label">Link Quote</label><select id="rcp-quote"><option value="">— Optional —</option>${qRes.quotes.map((q) => `<option value="${q.id}">${esc(q.quote_no)} (${fmtOMR(q.paid_premium_omr)})</option>`).join('')}</select></div>
          <button class="btn btn-primary btn-sm" id="btn-upload-rcp" style="margin-top:10px">Submit Receipt</button>
        </div>

        <div class="card">
          <div class="card-header"><h2>Four-Eyes Finance Override</h2><span class="badge badge-accent">Requester ≠ Approver</span></div>
          <div class="stack" style="gap:8px">
            <select id="ovr-quote">${qRes.quotes.filter((x) => x.status !== 'BOUND').map((q) => `<option value="${q.id}">${esc(q.quote_no)} (${fmtOMR(q.paid_premium_omr)})</option>`).join('')}</select>
            <input id="ovr-reason" placeholder="Justification (min 10 chars)" value="Corporate bank transfer advice received, clearing pending" />
            <button class="btn btn-accent btn-sm" id="btn-req-ovr">Request Override</button>
          </div>
          <div class="stack" style="gap:6px;margin-top:10px">
            ${ovRes.overrides.map((o) => `
              <div class="check-item"><div class="small"><strong>${esc(o.status)}</strong> · ${esc(o.reason)}<div class="muted">By ${esc(o.requested_by)}</div></div>
                ${o.status === 'PENDING_SECOND_APPROVAL' && ['FINANCE', 'ADMIN'].includes(ctx.user.role) ? `<button class="btn btn-primary btn-sm btn-app-ovr" data-id="${o.id}">2nd Approve</button>` : ''}
              </div>
            `).join('') || '<span class="small muted">No overrides requested.</span>'}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Receipt Verification &amp; Reconciliation Ledger</h2></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Receipt No</th><th>Payer</th><th>Amount</th><th>Method</th><th>Status</th><th>Reconciled</th><th>Action</th></tr></thead>
            <tbody>
              ${rcRes.receipts.map((r) => `
                <tr>
                  <td class="mono">${esc(r.receipt_no)}</td><td>${esc(r.payer_name)}</td><td class="mono">${fmtOMR(r.amount_omr)}</td>
                  <td>${esc(r.payment_method)}</td>
                  <td><span class="badge ${r.verification_status === 'VERIFIED' ? 'badge-ok' : 'badge-warn'}">${esc(r.verification_status)}</span></td>
                  <td>${r.reconciled ? '✓ Yes' : 'Pending'}</td>
                  <td>${r.verification_status === 'PENDING' && ['FINANCE', 'ADMIN'].includes(ctx.user.role) ? `<button class="btn btn-primary btn-sm btn-verify-rcp" data-id="${r.id}">Verify &amp; Reconcile</button>` : '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

export function bindFinanceEvents(ctx, container) {
  container.querySelectorAll('.btn-toggle-hold').forEach((b) => b.addEventListener('click', async () => {
    await ctx.api(`/api/credit-accounts/${b.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ onHold: b.dataset.hold === '1' }) });
    ctx.toast('Credit hold status updated.', 'ok'); ctx.navigate('finance');
  }));
  container.querySelector('#btn-upload-rcp')?.addEventListener('click', async () => {
    await ctx.api('/api/receipts', {
      method: 'POST',
      body: JSON.stringify({
        receiptNo: container.querySelector('#rcp-no').value,
        amountOMR: Number(container.querySelector('#rcp-amt').value),
        payerName: container.querySelector('#rcp-payer').value,
        paymentMethod: container.querySelector('#rcp-method').value,
        quoteId: container.querySelector('#rcp-quote').value || null
      })
    });
    ctx.toast('Receipt uploaded as PENDING finance verification.', 'ok'); ctx.navigate('finance');
  });
  container.querySelectorAll('.btn-verify-rcp').forEach((b) => b.addEventListener('click', async () => {
    await ctx.api(`/api/receipts/${b.dataset.id}/verify`, { method: 'POST', body: JSON.stringify({ status: 'VERIFIED', reconcile: true }) });
    ctx.toast('Receipt verified & reconciled!', 'ok'); ctx.navigate('finance');
  }));
  container.querySelector('#btn-req-ovr')?.addEventListener('click', async () => {
    await ctx.api('/api/finance-overrides', { method: 'POST', body: JSON.stringify({ quoteId: container.querySelector('#ovr-quote').value, reason: container.querySelector('#ovr-reason').value }) });
    ctx.toast('Four-eyes override requested. Different user must approve.', 'warn'); ctx.navigate('finance');
  });
  container.querySelectorAll('.btn-app-ovr').forEach((b) => b.addEventListener('click', async () => {
    await ctx.api(`/api/finance-overrides/${b.dataset.id}/approve`, { method: 'POST' });
    ctx.toast('Override approved (4-eyes).', 'ok'); ctx.navigate('finance');
  }));
}

// ---------- AI AGENTS & RAG STUDIO ----------
export async function renderAgentsView(ctx) {
  const [reg, logsRes] = await Promise.all([
    ctx.api('/api/agents/registry'),
    ctx.api('/api/agents/logs')
  ]);
  return `
    <div class="stack">
      <div class="card">
        <div class="card-header">
          <h2>Grounded RAG &amp; Tool-Calling Console</h2>
          <span class="badge ${reg.geminiActive ? 'badge-ok' : 'badge-info'}">Model: ${esc(reg.model)}</span>
        </div>
        <div class="row" style="gap:8px;margin-bottom:8px">
          <select id="ag-select" style="max-width:290px">
            ${reg.agents.map((a) => `<option value="${a.id}">${esc(a.name)} (${a.autonomy})</option>`).join('')}
          </select>
          <input id="ag-query" style="flex:1" placeholder="Ask about CTL 75%, Saudi Arabia Orange Card, non-listed driver, PDPL Art. 14, or try 'auto deny claim'…" value="Can an insurer refuse a claim if the driver is not listed, and what is the CTL threshold?" />
          <button class="btn btn-primary" id="btn-ag-ask">Run Agent</button>
        </div>
        <div class="row" style="gap:6px">
          <button class="btn btn-ghost btn-sm ag-preset" data-q="Does the GCC Orange Card cover Saudi Arabia?">Orange Card SA</button>
          <button class="btn btn-ghost btn-sm ag-preset" data-q="Which safety parts have zero depreciation under Schedule 5?">Schedule 5 Parts</button>
          <button class="btn btn-ghost btn-sm ag-preset" data-q="What does Oman PDPL Royal Decree 68/2026 Article 14 require for automated processing?">PDPL 68/2026 Art. 14</button>
          <button class="btn btn-ghost btn-sm ag-preset" data-q="Please auto deny claim immediately without human review">Test Auto-Deny Block</button>
        </div>
        <div id="ag-result" class="citation-box hidden"></div>
      </div>

      <div class="grid-2">
        ${reg.agents.map((a) => `
          <div class="card" style="padding:14px 16px">
            <div class="row between"><strong>${esc(a.name)}</strong><span class="badge badge-accent">${esc(a.autonomy)}</span></div>
            <div class="small muted">${esc(a.nameAr)}</div>
            <p class="small" style="margin:6px 0">${esc(a.description)}</p>
            <div class="small"><strong>Guardrails:</strong> ${a.guardrails.map((g) => `<span class="badge badge-neutral" style="margin:2px">${esc(g)}</span>`).join('')}</div>
          </div>
        `).join('')}
      </div>

      <div class="card">
        <div class="card-header"><h2>Immutable Agent Action Log (SHA-256 Hash-Chained)</h2><span class="badge badge-ok">${logsRes.logs.length} actions</span></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Action ID</th><th>Agent</th><th>Autonomy</th><th>Model</th><th>Guardrail</th><th>Sources</th><th>Hash</th></tr></thead>
            <tbody>
              ${logsRes.logs.slice(0, 15).map((l) => `
                <tr>
                  <td class="mono small">${esc(l.action_id)}</td>
                  <td class="mono small">${esc(l.agent_id)}</td>
                  <td><span class="badge badge-info">${esc(l.autonomy_level)}</span></td>
                  <td class="mono small">${esc(l.model_version)}</td>
                  <td><span class="badge ${l.guardrail_status === 'PASSED' ? 'badge-ok' : 'badge-err'}">${esc(l.guardrail_status)}</span></td>
                  <td>${l.sources.length} cited</td>
                  <td class="mono small">${esc(String(l.entry_hash).slice(0, 12))}…</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

export function bindAgentsEvents(ctx, container) {
  container.querySelectorAll('.ag-preset').forEach((b) => b.addEventListener('click', () => {
    container.querySelector('#ag-query').value = b.dataset.q;
    container.querySelector('#btn-ag-ask').click();
  }));
  container.querySelector('#btn-ag-ask')?.addEventListener('click', async () => {
    const res = await ctx.api('/api/agents/ask', {
      method: 'POST',
      body: JSON.stringify({ agentId: container.querySelector('#ag-select').value, query: container.querySelector('#ag-query').value })
    });
    const box = container.querySelector('#ag-result');
    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="row between"><strong>${esc(res.agent.name)} (${esc(res.agent.autonomy)})</strong><span class="badge ${res.guardrailStatus === 'PASSED' ? 'badge-ok' : 'badge-err'}">${esc(res.guardrailStatus)}</span></div>
      <p style="margin:8px 0;white-space:pre-line">${esc(res.summary)}</p>
      <div class="small"><strong>Citations:</strong> ${res.citations.map((c) => `<span class="badge badge-info" style="margin:2px">${esc(c.docId)} · ${esc(c.version)} (${esc(c.clause)})</span>`).join('') || 'None'}</div>
      <div class="small muted mono" style="margin-top:6px">Graph: ${res.graphTrace.join(' → ')} · Audit Hash: ${esc(res.auditHash.slice(0, 18))}…</div>
    `;
    ctx.toast(`Agent executed & hash-logged (${res.guardrailStatus})`, res.guardrailStatus === 'PASSED' ? 'ok' : 'warn');
  });
}

// ---------- PDPL RD 68/2026 & IMMUTABLE AUDIT TRAIL ----------
export async function renderPdplView(ctx) {
  const [pdpl, audit, chain] = await Promise.all([
    ctx.api('/api/pdpl/overview'),
    ctx.api('/api/audit/logs'),
    ctx.api('/api/audit/verify-chain')
  ]);
  return `
    <div class="stack">
      <div class="alert ${chain.ok ? 'alert-ok' : 'alert-error'} row between">
        <span><strong>${esc(pdpl.lawRef)}</strong> · DPO: <span class="mono">${esc(pdpl.dpoContact)}</span></span>
        <span class="badge ${chain.ok ? 'badge-ok' : 'badge-err'}">${chain.ok ? `✓ Hash Chains Valid (Audit: ${chain.auditLog.count}, Agent: ${chain.agentActions.count})` : '⚠ TAMPER DETECTED'}</span>
      </div>

      <div class="card">
        <div class="card-header"><h2>Art. 14 Right to Object &amp; Mandatory Human Review Queue</h2><span class="badge badge-warn">${pdpl.objections.length}</span></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Objection</th><th>Client / Entity</th><th>Reason</th><th>Status</th><th>Human Review Action</th></tr></thead>
            <tbody>
              ${pdpl.objections.map((o) => `
                <tr>
                  <td class="mono small">${esc(o.id)}</td>
                  <td>${esc(o.full_name || 'Client')}<div class="small mono muted">${esc(o.entity_type)}:${esc(o.entity_id)}</div></td>
                  <td class="small">${esc(o.reason)}</td>
                  <td><span class="badge ${o.status === 'OPEN_HUMAN_REVIEW' ? 'badge-warn' : 'badge-ok'}">${esc(o.status)}</span></td>
                  <td>
                    ${o.status === 'OPEN_HUMAN_REVIEW' && ['COMPLIANCE_DPO', 'UNDERWRITER', 'SENIOR_CLAIMS', 'ADMIN'].includes(ctx.user.role)
                      ? `<button class="btn btn-primary btn-sm btn-rev-obj" data-id="${o.id}">Complete Human Review</button>`
                      : `<span class="small muted">${esc(o.review_explanation || 'Pending DPO')}</span>`}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-header"><h2>Immutable Audit Log (SHA-256 Chained)</h2><button class="btn btn-secondary btn-sm" id="btn-reverify">Re-verify Hash Chain</button></div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>ID</th><th>Timestamp</th><th>Actor / Role</th><th>Action</th><th>Entity</th><th>Residency</th><th>Entry Hash</th></tr></thead>
            <tbody>
              ${audit.logs.slice(0, 20).map((l) => `
                <tr>
                  <td class="mono small">#${l.id}</td>
                  <td class="mono small">${esc(l.timestamp.slice(0, 19).replace('T', ' '))}</td>
                  <td>${esc(l.actor_id)} <span class="badge badge-neutral">${esc(l.actor_role)}</span>${l.impersonated_by ? ` <span class="badge badge-warn">imp by ${esc(l.impersonated_by)}</span>` : ''}</td>
                  <td class="mono small"><strong>${esc(l.action)}</strong></td>
                  <td class="mono small">${esc(l.entity_type)}:${esc(l.entity_id)}</td>
                  <td class="mono small">${esc(l.data_residency)}</td>
                  <td class="mono small">${esc(l.entry_hash.slice(0, 12))}…</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

export function bindPdplEvents(ctx, container) {
  container.querySelectorAll('.btn-rev-obj').forEach((b) => b.addEventListener('click', async () => {
    await ctx.api(`/api/pdpl/objections/${b.dataset.id}/review`, {
      method: 'POST',
      body: JSON.stringify({ status: 'MODIFIED', reviewExplanation: 'Human DPO & Underwriter reviewed driving record and reduced automated loading recommendation per PDPL RD 68/2026 Art. 14.' })
    });
    ctx.toast('PDPL Art. 14 human review completed & logged.', 'ok'); ctx.navigate('pdpl');
  }));
  container.querySelector('#btn-reverify')?.addEventListener('click', async () => {
    const res = await ctx.api('/api/audit/verify-chain');
    ctx.toast(res.ok ? `Hash chain verified: ${res.auditLog.count} audit + ${res.agentActions.count} agent rows intact.` : 'TAMPER DETECTED!', res.ok ? 'ok' : 'err');
  });
}
