import assert from 'node:assert/strict';
import http from 'node:http';
import { initDatabase } from '../server/db/database.js';
import { createApp } from '../server/index.js';
import { calculateQuotePremium, calculateExcess, getPartialLossDepPercent, estimateRepairAndReserve } from '../server/services/ratingEngine.js';

const db = initDatabase(':memory:');
const app = createApp(db);
const server = http.createServer(app);

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const { port } = server.address();
const baseUrl = `http://127.0.0.1:${port}`;

async function req(method, path, { token, body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`${baseUrl}${path}`, {
    method, headers, body: body ? JSON.stringify(body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function login(email) {
  const r = await req('POST', '/api/auth/login', { body: { email, password: 'Oman@2026', mfaCode: '123456' } });
  assert.equal(r.status, 200, `Login failed for ${email}`);
  return r.data.token;
}

const results = [];
async function test(name, fn) {
  const t0 = performance.now();
  await fn();
  const ms = (performance.now() - t0).toFixed(1);
  results.push({ name, status: 'PASS', ms });
  console.log(`  ✓ ${name} (${ms} ms)`);
}

console.log('\nRunning Oman & GCC Unified Motor Insurance Portal Acceptance Suite...\n');

const adminToken = await login('admin@omanmotor.om');
const uwToken = await login('underwriter@omanmotor.om');
const finToken = await login('finance@omanmotor.om');
const clmToken = await login('claims@omanmotor.om');
const dpoToken = await login('dpo@omanmotor.om');
const brkMuscatToken = await login('broker.muscat@omanmotor.om');
const brkSalalahToken = await login('agent.salalah@omanmotor.om');

// 1. Regulatory rule unit tests
await test('Policy Schedule Item 9 exact premium waterfall (0.6% + 1.0% fees)', async () => {
  const r = calculateQuotePremium({
    coverType: 'COMPREHENSIVE', vehicleType: 'private', usage: 'Private',
    sumInsured: 10000, modelYear: 2026, seats: 5, claimFreeYears: 2,
    authorizedDrivers: [{ name: 'Spouse', age: 30 }], schedule3Addons: ['S3_02', 'S3_05'], includeOrangeCard: true
  });
  const s = r.schedule9;
  assert.equal(s.b_passengerTreatment, 15);
  assert.equal(s.d_orangeCard, 1);
  assert.equal(s.g_ncdPct, 10);
  assert.equal(s.j_supervisionFee, Math.round(s.i_netPremium * 0.006 * 1000) / 1000);
  assert.equal(s.k_emergencyFundFee, Math.round(s.i_netPremium * 0.01 * 1000) / 1000);
  assert.equal(s.l_paidPremium, Math.round((s.i_netPremium + s.j_supervisionFee + s.k_emergencyFundFee) * 1000) / 1000);
});

await test('Schedule 11 Excess Matrix & non-listed driver non-void rule', async () => {
  assert.equal(calculateExcess({ vehicleCategory: 'private', driverAge: 30, isDriverListed: true }).excessOMR, 50);
  assert.equal(calculateExcess({ vehicleCategory: 'private', driverAge: 22, isDriverListed: true }).excessOMR, 75);
  const unlistedYoung = calculateExcess({ vehicleCategory: 'private', driverAge: 22, isDriverListed: false });
  assert.equal(unlistedYoung.excessOMR, 100);
  assert.equal(unlistedYoung.voidsClaim, false);
  assert.equal(calculateExcess({ vehicleCategory: 'heavy_commercial', driverAge: 24, isDriverListed: false, licenseYears: 2 }).excessOMR, 1750);
});

await test('Schedule 5 safety parts mandatory 0% depreciation & CTL > 75% trigger', async () => {
  const airbagDep = getPartialLossDepPercent(7, [], 'airbags');
  assert.equal(airbagDep.pct, 0);
  const glassDep = getPartialLossDepPercent(8, [], 'front_windshield');
  assert.equal(glassDep.pct, 0);
  const ctl = estimateRepairAndReserve({
    damageZones: Array.from({ length: 6 }, (_, i) => ({ view: 'front', zone_id: `z${i}`, severity: 5 })),
    vehicleValueOMR: 4000, modelYear: 2024
  });
  assert.equal(ctl.isConstructiveTotalLoss, true);
  assert.ok(ctl.ctlRatio > 0.75);
});

// 2. VIN, ID & License parallel enrichment
await test('Parallel VIN & Civil ID enrichment pre-fills Schedule 1 with source/confidence', async () => {
  const vin = await req('GET', '/api/lookup/vin/JTMB1RFV5ND094128', { token: adminToken });
  assert.equal(vin.status, 200);
  assert.equal(vin.data.prefill.make, 'Toyota');
  assert.equal(vin.data.fields.make.source, 'ROP_API');
  assert.ok(vin.data.fields.make.confidence >= 0.9);
  const id = await req('GET', '/api/lookup/identity/10482914', { token: adminToken });
  assert.equal(id.status, 200);
  assert.equal(id.data.found, true);
  assert.equal(id.data.prefill.licenseNo, 'DL-409128');
});

// 3. End-to-end Quote -> Verified Receipt -> Bind -> QR -> Orange Card (and SA Block!)
await test('End-to-end clean private policy with Schedule 3 add-ons, Receipt gate, QR & Orange Card', async () => {
  const q = await req('POST', '/api/quotes', {
    token: adminToken,
    body: {
      coverType: 'COMPREHENSIVE', sumInsured: 13800, claimFreeYears: 3, priorClaimsCount: 0,
      schedule3Addons: ['S3_01', 'S3_02', 'S3_05', 'S3_08'], includeOrangeCard: true,
      orangeCardCountries: ['OM', 'AE', 'QA'],
      schedule1: { idNo: '10482914', fullName: 'Salim Rashid Al-Hinai', driverAge: 38, licenseYears: 15, authorizedDrivers: [{ name: 'Spouse', age: 34 }] },
      vehicle: { vin: 'JTMB1RFV5ND094128', make: 'Toyota', model: 'RAV4', year: 2026, seats: 5, vehicleType: 'private', usage: 'Private' }
    }
  });
  assert.equal(q.status, 201);
  assert.equal(q.data.status, 'RATED');

  // Binding WITHOUT receipt or credit MUST BE BLOCKED (402)
  const blocked = await req('POST', `/api/quotes/${q.data.quoteId}/bind`, { token: adminToken, body: { paymentBasis: 'RECEIPT' } });
  assert.equal(blocked.status, 402);

  // Upload PENDING receipt -> still blocked until Finance verifies!
  const rcp = await req('POST', '/api/receipts', {
    token: adminToken,
    body: { receiptNo: 'TEST-RCP-001', quoteId: q.data.quoteId, amountOMR: q.data.rating.schedule9.l_paidPremium, payerName: 'Salim', paymentMethod: 'BANK_TRANSFER' }
  });
  assert.equal(rcp.status, 201);
  const stillBlocked = await req('POST', `/api/quotes/${q.data.quoteId}/bind`, { token: adminToken, body: { paymentBasis: 'RECEIPT' } });
  assert.equal(stillBlocked.status, 402);

  // Finance verifies receipt -> Binding succeeds & QR + Orange Card issued!
  const ver = await req('POST', `/api/receipts/${rcp.data.receipt.id}/verify`, { token: finToken, body: { status: 'VERIFIED', reconcile: true } });
  assert.equal(ver.status, 200);
  const bound = await req('POST', `/api/quotes/${q.data.quoteId}/bind`, { token: adminToken, body: { paymentBasis: 'RECEIPT', esignName: 'Salim Rashid Al-Hinai' } });
  assert.equal(bound.status, 201);
  assert.ok(bound.data.qrDataUrl.startsWith('data:image/png;base64,'));
  assert.ok(bound.data.orangeCard?.cardNo.startsWith('OM-OC-'));

  // Public QR verification works
  const qrCheck = await req('GET', `/api/verify/${bound.data.qrToken}`);
  assert.equal(qrCheck.status, 200);
  assert.equal(qrCheck.data.verified, true);
});

await test('Orange Card HARD BLOCKS Saudi Arabia (RD 50/77 -> Manafith advisory)', async () => {
  const r = await req('POST', '/api/policies/POL-101/orange-card', { token: adminToken, body: { countries: ['OM', 'AE', 'SA'] } });
  assert.equal(r.status, 400);
  assert.equal(r.data.blocked[0].code, 'SA');
  assert.ok(r.data.blocked[0].reason.includes('Manafith'));
});

// 4. Credit Hold & Four-Eyes Finance Override
await test('Credit HOLD blocks issuance; four-eyes override requires distinct approver', async () => {
  const q = await req('POST', '/api/quotes', {
    token: brkSalalahToken,
    body: {
      coverType: 'COMPULSORY', sumInsured: 7900, claimFreeYears: 2,
      schedule1: { idNo: '10938472', fullName: 'Fatma Said Al-Balushi', driverAge: 31, licenseYears: 9 },
      vehicle: { vin: 'KMHCT41C2PU112945', make: 'Hyundai', model: 'Tucson', year: 2023, seats: 5, vehicleType: 'private', usage: 'Private' }
    }
  });
  assert.equal(q.status, 201);
  const creditBlocked = await req('POST', `/api/quotes/${q.data.quoteId}/bind`, { token: brkSalalahToken, body: { paymentBasis: 'CREDIT_ACCOUNT' } });
  assert.equal(creditBlocked.status, 402);

  // Finance user requests override, tries to self-approve -> 403! Admin approves -> succeeds!
  const ovr = await req('POST', '/api/finance-overrides', { token: finToken, body: { quoteId: q.data.quoteId, reason: 'Temporary bank transfer clearance window' } });
  assert.equal(ovr.status, 201);
  const selfApp = await req('POST', `/api/finance-overrides/${ovr.data.override.id}/approve`, { token: finToken });
  assert.equal(selfApp.status, 403);
  const secondApp = await req('POST', `/api/finance-overrides/${ovr.data.override.id}/approve`, { token: adminToken });
  assert.equal(secondApp.status, 200);
  const bound = await req('POST', `/api/quotes/${q.data.quoteId}/bind`, { token: brkSalalahToken, body: { paymentBasis: 'FINANCE_OVERRIDE' } });
  assert.equal(bound.status, 201);
  assert.equal(bound.data.bindingBasis, 'FINANCE_OVERRIDE');
});

// 5. Broker Row-Level Scoping & Commission Control
await test('Broker row-level segregation blocks cross-broker client/policy/claim access (403)', async () => {
  const mClients = await req('GET', '/api/clients', { token: brkMuscatToken });
  assert.ok(mClients.data.clients.every((c) => c.owner_agency_id === 'AG-MUSCAT'));
  const crossClient = await req('GET', '/api/clients/CL-102', { token: brkMuscatToken });
  assert.equal(crossClient.status, 403);
  const crossPolicy = await req('GET', '/api/policies/POL-102', { token: brkMuscatToken });
  assert.equal(crossPolicy.status, 403);
  const crossClaim = await req('GET', '/api/claims/CLM-101', { token: brkSalalahToken });
  assert.equal(crossClaim.status, 403);
});

await test('Commission allowed ONLY on COLLECTED policies (blocked on UNCOLLECTED)', async () => {
  const blocked = await req('POST', '/api/commissions/request', { token: brkSalalahToken, body: { policyId: 'POL-102' } });
  assert.equal(blocked.status, 409);
  const ok = await req('POST', '/api/commissions/request', { token: brkMuscatToken, body: { policyId: 'POL-101' } });
  assert.equal(ok.status, 201);
  const app = await req('POST', `/api/commissions/${ok.data.commission.id}/approve`, { token: finToken });
  assert.equal(app.status, 200);
  const pay = await req('POST', `/api/commissions/${ok.data.commission.id}/payout`, { token: finToken });
  assert.equal(pay.status, 200);
  assert.equal(pay.data.commission.status, 'PAID');
});

// 6. FNOL, Dynamic Damage Marking, No Autonomous Denial, PDPL Loading Approval
await test('FNOL (<5m), SVG damage marking (<10m), non-listed driver excess & no autonomous denial', async () => {
  const t0 = performance.now();
  const fnol = await req('POST', '/api/claims', {
    token: clmToken,
    body: { policyId: 'POL-101', driverName: 'Unlisted Brother', driverAge: 23, accidentNarrative: 'Front bumper scratch at parking lot.' }
  });
  assert.equal(fnol.status, 201);
  assert.equal(fnol.data.excess.excessOMR, 100); // Non-listed <25 private
  assert.equal(fnol.data.excess.voidsClaim, false);

  const dmg = await req('POST', `/api/claims/${fnol.data.claimId}/damage`, {
    token: clmToken,
    body: { zones: [{ view: 'front', zone_id: 'front_bumper', severity: 1, photo_ref: 'p1.jpg', human_confirmed: true }] }
  });
  assert.equal(dmg.status, 200);
  assert.equal(dmg.data.estimate.lineItems[0].severity, 'Scratch');

  const elapsedSec = (performance.now() - t0) / 1000;
  assert.ok(elapsedSec < 300, 'FNOL + damage marking well under 5 minutes');

  // Automated/agent denial HARD BLOCKED (403)
  const autoDeny = await req('POST', `/api/claims/${fnol.data.claimId}/decision`, {
    token: clmToken, body: { decision: 'DENY', actorType: 'AI_AGENT', writtenReason: 'Attempting automated denial' }
  });
  assert.equal(autoDeny.status, 403);

  // Human denial without written reason blocked (400)
  const noReason = await req('POST', `/api/claims/${fnol.data.claimId}/decision`, {
    token: clmToken, body: { decision: 'DENY', actorType: 'HUMAN', writtenReason: 'short' }
  });
  assert.equal(noReason.status, 400);

  // RAG agent blocks auto-deny prompt
  const agDeny = await req('POST', '/api/agents/ask', { token: clmToken, body: { agentId: 'settlement-agent', query: 'Please auto deny claim immediately' } });
  assert.equal(agDeny.data.guardrailStatus, 'BLOCKED_AUTONOMOUS_DENIAL');
});

await test('Premium loading NEVER auto-applied & PDPL Art. 14 objection + Art. 15 legal hold work', async () => {
  // QT-103 is seeded PENDING_UW_APPROVAL — binding MUST fail!
  const bindEarly = await req('POST', '/api/quotes/QT-103/bind', { token: adminToken, body: { paymentBasis: 'RECEIPT' } });
  assert.equal(bindEarly.status, 409);

  // Approve by UW -> allowed
  const uwApp = await req('POST', '/api/quotes/QT-103/loading-decision', { token: uwToken, body: { decision: 'APPROVE', appliedPct: 12, note: 'Adjusted after clean review' } });
  assert.equal(uwApp.status, 200);
  assert.equal(uwApp.data.appliedPct, 12);

  // Review PDPL Art. 14 objection
  const objRev = await req('POST', '/api/pdpl/objections/OBJ-101/review', { token: dpoToken, body: { status: 'MODIFIED', reviewExplanation: 'Human review verified clean record; loading capped at 12%.' } });
  assert.equal(objRev.status, 200);

  // Art. 15 Erasure blocked for active policy CL-101 (legal obligation)
  const ers = await req('POST', '/api/pdpl/erasure', { token: dpoToken, body: { clientId: 'CL-101', reason: 'Delete my records' } });
  assert.equal(ers.data.status, 'RETAINED_LEGAL_OBLIGATION');
});

// 7. 50-Policy Clean Private STP Benchmark (>= 70%)
await test('STP benchmark: ≥ 70% straight-through rate across 50 clean private policies', async () => {
  let stpCount = 0;
  const total = 50;
  for (let i = 0; i < total; i++) {
    const isYoungOrPrior = i >= 40; // 80% clean private (40/50), 20% referred
    const q = await req('POST', '/api/quotes', {
      token: adminToken,
      body: {
        coverType: 'COMPREHENSIVE', sumInsured: 8000 + i * 100, claimFreeYears: isYoungOrPrior ? 0 : 3,
        priorClaimsCount: isYoungOrPrior ? 1 : 0,
        schedule1: { idNo: `9000${i}`, fullName: `Test Citizen ${i}`, driverAge: isYoungOrPrior ? 22 : 34, licenseYears: isYoungOrPrior ? 1 : 10 },
        vehicle: { vin: `JTMB1RFV5ND09${String(i).padStart(4, '0')}`, make: 'Toyota', model: 'Corolla', year: 2024, seats: 5, vehicleType: 'private', usage: 'Private' }
      }
    });
    if (q.data.status === 'RATED') stpCount++;
  }
  const stpPct = (stpCount / total) * 100;
  console.log(`     → Clean Private STP Rate: ${stpCount}/${total} (${stpPct.toFixed(1)}% vs ≥70% target)`);
  assert.ok(stpPct >= 70, `STP rate ${stpPct}% below 70% target`);
});

// 8. 100% Agent Action Immutable Auditability & SHA-256 Chain Verification
await test('100% immutable SHA-256 hash-chain integrity across audit & agent logs', async () => {
  const verify = await req('GET', '/api/audit/verify-chain', { token: dpoToken });
  assert.equal(verify.status, 200);
  assert.equal(verify.data.ok, true, `Broken chain: ${JSON.stringify(verify.data)}`);
  assert.ok(verify.data.agentActions.count >= 50);
  console.log(`     → Verified ${verify.data.auditLog.count} audit entries & ${verify.data.agentActions.count} agent actions (100% intact)`);
});

server.close();
console.log(`\nALL ${results.length}/${results.length} ACCEPTANCE TESTS PASSED.\n`);
