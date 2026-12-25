import crypto from 'node:crypto';
import express from 'express';
import {
  CONFIG,
  ACCIDENT_FILE_DOC_TYPES,
  DAMAGE_VIEWS,
  DAMAGE_SEVERITY
} from '../config.js';
import { logAudit } from '../services/audit.js';
import {
  calculateExcess,
  estimateRepairAndReserve,
  roundOMR
} from '../services/ratingEngine.js';
import {
  runGroundedAgent,
  generateAiDamagePremark,
  scoreFraudIndicators
} from '../services/agentOrchestrator.js';
import { assertAgencyAccess, requireRoles } from '../middleware/auth.js';

function genId(prefix) {
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

export function createClaimsRouter(db) {
  const router = express.Router();

  // List claims (row-level broker scoped)
  router.get('/', (req, res) => {
    const sql = req.scopeAgencyId
      ? `SELECT cl.*, p.policy_no, p.cover_type, c.full_name as client_name, v.vin, v.plate_no, v.make, v.model, v.year
         FROM claims cl
         JOIN policies p ON cl.policy_id = p.id
         JOIN clients c ON cl.client_id = c.id
         JOIN vehicles v ON p.vehicle_id = v.id
         WHERE cl.owner_agency_id = ? ORDER BY cl.created_at DESC`
      : `SELECT cl.*, p.policy_no, p.cover_type, c.full_name as client_name, v.vin, v.plate_no, v.make, v.model, v.year
         FROM claims cl
         JOIN policies p ON cl.policy_id = p.id
         JOIN clients c ON cl.client_id = c.id
         JOIN vehicles v ON p.vehicle_id = v.id
         ORDER BY cl.created_at DESC`;
    const rows = req.scopeAgencyId ? db.prepare(sql).all(req.scopeAgencyId) : db.prepare(sql).all();
    res.json({ claims: rows });
  });

  // Get full claim details including SVG damage zones & 7-item completion checklist
  router.get('/:id', (req, res) => {
    const claim = db.prepare(`
      SELECT cl.*, p.policy_no, p.cover_type, p.start_date as policy_start_date, p.end_date as policy_end_date,
             p.schedule_json, p.sum_insured_omr, c.full_name as client_name, c.id_number, c.mobile,
             v.vin, v.plate_no, v.make, v.model, v.year, v.vehicle_type, v.market_value_omr
      FROM claims cl
      JOIN policies p ON cl.policy_id = p.id
      JOIN clients c ON cl.client_id = c.id
      JOIN vehicles v ON p.vehicle_id = v.id
      WHERE cl.id = ?
    `).get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found' });
    if (!assertAgencyAccess(req, res, claim.owner_agency_id)) return;

    const damageZones = db.prepare('SELECT * FROM damage_zones WHERE claim_id = ? ORDER BY view, zone_id').all(claim.id);
    const documents = db.prepare('SELECT * FROM claim_documents WHERE claim_id = ?').all(claim.id);
    const agentHistory = db.prepare('SELECT action_id, agent_id, autonomy_level, model_version, confidence, guardrail_status, timestamp, decision_output_json FROM agent_actions WHERE entity_type = ? AND entity_id = ? ORDER BY id DESC').all('CLAIM', claim.id);

    res.json({
      claim: { ...claim, fraud_flags: JSON.parse(claim.fraud_flags_json || '[]') },
      damageZones,
      documents,
      agentHistory: agentHistory.map((a) => ({ ...a, output: JSON.parse(a.decision_output_json || '{}') }))
    });
  });

  // Create FNOL (L2 FNOL Agent — NO autonomous denial!)
  router.post('/', async (req, res) => {
    try {
      const {
        policyId, accidentDate, accidentLocation, accidentNarrative = '',
        driverName, driverAge = 32, driverLicenseNo, driverLicenseYears = 5,
        isFaultParty = true, faultSharePct = 100, ropReportNo = '', isNightTime = false,
        garageEstimateOMR = null
      } = req.body || {};

      const policy = db.prepare(`
        SELECT p.*, q.schedule1_json, q.schedule3_json, v.vehicle_type, v.year, v.vin, v.market_value_omr
        FROM policies p
        JOIN quotes q ON p.quote_id = q.id
        JOIN vehicles v ON p.vehicle_id = v.id
        WHERE p.id = ?
      `).get(policyId);
      if (!policy) return res.status(404).json({ error: 'Policy not found' });
      if (!assertAgencyAccess(req, res, policy.owner_agency_id)) return;

      const sch1 = JSON.parse(policy.schedule1_json || '{}');
      const sch3 = JSON.parse(policy.schedule3_json || '[]');
      const authorizedList = (sch1.authorizedDrivers || []).map((d) => String(d.name || '').toLowerCase());
      const driverNameLower = String(driverName || '').toLowerCase();
      const isPrimaryInsured = driverNameLower && String(sch1.name || '').toLowerCase().includes(driverNameLower.split(' ')[0]);
      const isDriverListed = isPrimaryInsured || authorizedList.some((n) => n && driverNameLower.includes(n.split(' ')[0]));

      // Enforce Schedule 1 Authorized Driver rule: non-listed driver NEVER voids claim!
      const excessCalc = calculateExcess({
        vehicleCategory: ['light_commercial', 'rent_or_school', 'heavy_commercial'].includes(policy.vehicle_type) ? policy.vehicle_type : 'private',
        driverAge,
        isDriverListed,
        licenseYears: driverLicenseYears,
        hasZeroExcessAddon: sch3.includes('S3_03'),
        isNoFaultRecourse: !isFaultParty && policy.cover_type === 'COMPREHENSIVE'
      });

      const id = genId('CLM');
      const claimNo = `CLM-2026-${Math.floor(10000 + Math.random() * 89999)}`;
      const decisionDue = new Date(Date.now() + CONFIG.CLAIM_DECISION_SLA_DAYS * 86400000).toISOString().slice(0, 10);

      db.prepare(`
        INSERT INTO claims (id, claim_no, policy_id, owner_agency_id, client_id, accident_date, accident_location, accident_narrative, driver_name, driver_age, driver_license_no, driver_license_years, is_driver_listed, is_fault_party, fault_share_pct, rop_report_no, is_night_time, excess_omr, excess_note, vehicle_value_at_accident, garage_estimate_omr, decision_due_date, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id, claimNo, policy.id, policy.owner_agency_id, policy.client_id,
        accidentDate || new Date().toISOString().slice(0, 10), accidentLocation || 'Muscat', accidentNarrative,
        driverName || sch1.name || 'Driver', Number(driverAge), driverLicenseNo || 'DL-VERIFIED', Number(driverLicenseYears),
        isDriverListed ? 1 : 0, isFaultParty ? 1 : 0, Number(faultSharePct), ropReportNo, isNightTime ? 1 : 0,
        excessCalc.excessOMR, excessCalc.clause, policy.sum_insured_omr || policy.market_value_omr,
        garageEstimateOMR ? Number(garageEstimateOMR) : null, decisionDue, 'OPEN'
      );

      // Initialize 7 mandatory Accident File Completion checklist items (Ch.1 Def. 28)
      const insDoc = db.prepare(`INSERT INTO claim_documents (id, claim_id, doc_type, label_en, label_ar, required, status) VALUES (?, ?, ?, ?, ?, ?, ?)`);
      for (const doc of ACCIDENT_FILE_DOC_TYPES) {
        const required = doc.faultPartyOnly ? (isFaultParty ? 1 : 0) : 1;
        insDoc.run(`${id}-${doc.code}`, id, doc.code, doc.en, doc.ar, required, required ? 'PENDING' : 'WAIVED');
      }

      // Run FNOL Agent (L2 — logged immutably, zero autonomous denial)
      const agentOut = await runGroundedAgent(db, {
        agentId: 'fnol-agent',
        query: `FNOL opened for policy ${policy.policy_no} (${policy.cover_type}). Non-listed driver rule & 7-item completion checklist. Narrative: ${accidentNarrative}`,
        actor: req.user,
        entityType: 'CLAIM',
        entityId: id,
        toolResults: [{ tool: 'validate_policy_active', status: policy.status }, { tool: 'calculate_excess', excessOMR: excessCalc.excessOMR, voidsClaim: false }]
      });

      logAudit(db, {
        actorId: req.user.id, actorRole: req.user.role, agencyId: policy.owner_agency_id, impersonatedBy: req.user.impersonatedBy,
        action: 'CLAIM_FNOL_CREATED', entityType: 'CLAIM', entityId: id,
        details: { claimNo, policyNo: policy.policy_no, isDriverListed, excessOMR: excessCalc.excessOMR }
      });

      res.status(201).json({
        claimId: id, claimNo, excess: excessCalc, decisionDueDate: decisionDue,
        agentAction: agentOut
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Upsert dynamic SVG damage zone (keyboard or mouse)
  router.post('/:id/damage', (req, res) => {
    const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found' });
    if (!assertAgencyAccess(req, res, claim.owner_agency_id)) return;

    const { zones = [] } = req.body || {};
    const upsert = db.prepare(`
      INSERT INTO damage_zones (id, claim_id, view, zone_id, severity, color, photo_ref, notes, ai_premarked, confidence, human_confirmed, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
      ON CONFLICT(claim_id, view, zone_id) DO UPDATE SET
        severity = excluded.severity,
        color = excluded.color,
        photo_ref = COALESCE(excluded.photo_ref, damage_zones.photo_ref),
        notes = COALESCE(excluded.notes, damage_zones.notes),
        human_confirmed = excluded.human_confirmed,
        updated_at = CURRENT_TIMESTAMP
    `);

    const saved = [];
    for (const z of zones) {
      if (!DAMAGE_VIEWS[z.view]?.includes(z.zone_id || z.zoneId)) continue;
      const sev = Math.max(1, Math.min(5, Number(z.severity) || 1));
      const sevMeta = DAMAGE_SEVERITY[sev];
      const zoneId = z.zone_id || z.zoneId;
      upsert.run(
        genId('DZ'), claim.id, z.view, zoneId, sev, sevMeta.color,
        z.photo_ref || z.photoRef || null, z.notes || null,
        z.ai_premarked ? 1 : 0, z.confidence ?? null, z.human_confirmed === false ? 0 : 1
      );
      saved.push({ view: z.view, zone_id: zoneId, severity: sev, color: sevMeta.color });
    }

    // Recompute estimate immediately
    const allZones = db.prepare('SELECT * FROM damage_zones WHERE claim_id = ?').all(claim.id);
    const pol = db.prepare('SELECT q.schedule3_json, v.year FROM policies p JOIN quotes q ON p.quote_id = q.id JOIN vehicles v ON p.vehicle_id = v.id WHERE p.id = ?').get(claim.policy_id);
    const est = estimateRepairAndReserve({
      damageZones: allZones,
      vehicleValueOMR: claim.vehicle_value_at_accident,
      modelYear: pol?.year || 2024,
      garageEstimateOMR: claim.garage_estimate_omr,
      schedule3Codes: JSON.parse(pol?.schedule3_json || '[]')
    });

    db.prepare(`
      UPDATE claims SET ai_estimate_low_omr = ?, ai_estimate_mid_omr = ?, ai_estimate_high_omr = ?,
        variance_pct = ?, variance_flagged = ?, reserve_omr = ?, is_ctl = ?, ctl_ratio = ?, status = 'IN_ESTIMATION'
      WHERE id = ?
    `).run(
      est.rangeLowOMR, est.netEstimateOMR, est.rangeHighOMR,
      est.varianceCheck?.variancePct ?? null, est.varianceCheck?.flagged ? 1 : 0,
      est.recommendedReserveOMR, est.isConstructiveTotalLoss ? 1 : 0, est.ctlRatio, claim.id
    );

    logAudit(db, {
      actorId: req.user.id, actorRole: req.user.role, agencyId: claim.owner_agency_id, impersonatedBy: req.user.impersonatedBy,
      action: 'DAMAGE_ZONES_UPDATED', entityType: 'CLAIM', entityId: claim.id,
      details: { count: saved.length, estimateMid: est.netEstimateOMR, isCTL: est.isConstructiveTotalLoss }
    });

    res.json({ saved, totalZones: allZones.length, damageZones: allZones, estimate: est });
  });

  // AI Pre-Marking Agent (L2 — marks zones as unconfirmed until human confirms!)
  router.post('/:id/damage/ai-premark', async (req, res) => {
    const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found' });
    if (!assertAgencyAccess(req, res, claim.owner_agency_id)) return;

    const suggestions = generateAiDamagePremark(claim.accident_narrative, req.body?.impactSide || 'front');
    const upsert = db.prepare(`
      INSERT INTO damage_zones (id, claim_id, view, zone_id, severity, color, notes, ai_premarked, confidence, human_confirmed)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, 0)
      ON CONFLICT(claim_id, view, zone_id) DO UPDATE SET
        severity = excluded.severity, color = excluded.color, ai_premarked = 1, confidence = excluded.confidence
    `);
    for (const s of suggestions) {
      const sevMeta = DAMAGE_SEVERITY[s.severity];
      upsert.run(genId('DZ'), claim.id, s.view, s.zone_id, s.severity, sevMeta.color, s.reason, s.confidence);
    }

    const agentOut = await runGroundedAgent(db, {
      agentId: 'damage-marking-agent',
      query: `Pre-mark SVG damage zones for narrative: ${claim.accident_narrative}. Check Schedule 5 zero-depreciation safety parts (glass, airbags, brakes, steering).`,
      actor: req.user, entityType: 'CLAIM', entityId: claim.id,
      requiresHumanApproval: true,
      toolResults: [{ tool: 'premark_svg_zones', suggestions }],
      overrideOutput: { suggestions, requiresHumanConfirmation: true }
    });

    const allZones = db.prepare('SELECT * FROM damage_zones WHERE claim_id = ?').all(claim.id);
    res.json({ suggestions, damageZones: allZones, agentAction: agentOut });
  });

  // Remove a damage zone
  router.delete('/:id/damage/:view/:zoneId', (req, res) => {
    const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found' });
    if (!assertAgencyAccess(req, res, claim.owner_agency_id)) return;
    db.prepare('DELETE FROM damage_zones WHERE claim_id = ? AND view = ? AND zone_id = ?').run(claim.id, req.params.view, req.params.zoneId);
    res.json({ ok: true });
  });

  // Update 7-item Accident File Completion Checklist
  router.patch('/:id/documents/:docType', (req, res) => {
    const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found' });
    if (!assertAgencyAccess(req, res, claim.owner_agency_id)) return;

    const { status = 'SUBMITTED', fileRef = null } = req.body || {};
    db.prepare(`UPDATE claim_documents SET status = ?, file_ref = COALESCE(?, file_ref), updated_at = CURRENT_TIMESTAMP WHERE claim_id = ? AND doc_type = ?`).run(
      status, fileRef, claim.id, req.params.docType
    );

    const remaining = db.prepare(`SELECT COUNT(*) as c FROM claim_documents WHERE claim_id = ? AND required = 1 AND status NOT IN ('SUBMITTED','VERIFIED','WAIVED')`).get(claim.id).c;
    let fileCompletedAt = claim.file_completed_at;
    if (remaining === 0 && !fileCompletedAt) {
      fileCompletedAt = new Date().toISOString();
      db.prepare('UPDATE claims SET file_completed_at = ? WHERE id = ?').run(fileCompletedAt, claim.id);
    }

    logAudit(db, {
      actorId: req.user.id, actorRole: req.user.role, agencyId: claim.owner_agency_id, impersonatedBy: req.user.impersonatedBy,
      action: 'CLAIM_DOC_UPDATED', entityType: 'CLAIM', entityId: claim.id,
      details: { docType: req.params.docType, status, remainingRequired: remaining, fileCompletedAt }
    });

    const documents = db.prepare('SELECT * FROM claim_documents WHERE claim_id = ?').all(claim.id);
    res.json({ documents, remainingRequired: remaining, fileCompletedAt });
  });

  // Run repair estimate + garage variance + reserve calculation
  router.post('/:id/estimate', async (req, res) => {
    const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found' });
    if (!assertAgencyAccess(req, res, claim.owner_agency_id)) return;

    const garageEstimateOMR = req.body?.garageEstimateOMR !== undefined ? Number(req.body.garageEstimateOMR) : claim.garage_estimate_omr;
    const zones = db.prepare('SELECT * FROM damage_zones WHERE claim_id = ?').all(claim.id);
    const pol = db.prepare('SELECT q.schedule3_json, v.year FROM policies p JOIN quotes q ON p.quote_id = q.id JOIN vehicles v ON p.vehicle_id = v.id WHERE p.id = ?').get(claim.policy_id);
    const est = estimateRepairAndReserve({
      damageZones: zones,
      vehicleValueOMR: claim.vehicle_value_at_accident,
      modelYear: pol?.year || 2024,
      garageEstimateOMR,
      schedule3Codes: JSON.parse(pol?.schedule3_json || '[]'),
      isAgencyRepair: Boolean(req.body?.isAgencyRepair)
    });

    db.prepare(`
      UPDATE claims SET ai_estimate_low_omr = ?, ai_estimate_mid_omr = ?, ai_estimate_high_omr = ?,
        garage_estimate_omr = ?, variance_pct = ?, variance_flagged = ?, reserve_omr = ?, is_ctl = ?, ctl_ratio = ?
      WHERE id = ?
    `).run(
      est.rangeLowOMR, est.netEstimateOMR, est.rangeHighOMR, garageEstimateOMR,
      est.varianceCheck?.variancePct ?? null, est.varianceCheck?.flagged ? 1 : 0,
      est.recommendedReserveOMR, est.isConstructiveTotalLoss ? 1 : 0, est.ctlRatio, claim.id
    );

    const agentOut = await runGroundedAgent(db, {
      agentId: 'settlement-agent',
      query: `Repair estimate OMR ${est.netEstimateOMR} (range ${est.rangeLowOMR}-${est.rangeHighOMR}). CTL ratio ${(est.ctlRatio * 100).toFixed(1)}% vs 75% threshold. Variance flagged: ${Boolean(est.varianceCheck?.flagged)}.`,
      actor: req.user, entityType: 'CLAIM', entityId: claim.id,
      toolResults: [{ tool: 'estimate_repair', ...est }],
      requiresHumanApproval: est.isConstructiveTotalLoss || est.netEstimateOMR > CONFIG.STP_CLAIM_THRESHOLD_OMR
    });

    res.json({ estimate: est, agentAction: agentOut });
  });

  // Coverage Validation + Fraud Triage + STP Routing
  router.post('/:id/validate-coverage', async (req, res) => {
    const claim = db.prepare(`
      SELECT cl.*, p.policy_no, p.status as policy_status, p.cover_type, p.start_date as p_start, p.end_date as p_end,
             q.schedule3_json, v.vin, v.vehicle_type, v.year
      FROM claims cl JOIN policies p ON cl.policy_id = p.id JOIN quotes q ON p.quote_id = q.id JOIN vehicles v ON p.vehicle_id = v.id
      WHERE cl.id = ?
    `).get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found' });
    if (!assertAgencyAccess(req, res, claim.owner_agency_id)) return;

    const sch3 = JSON.parse(claim.schedule3_json || '[]');
    const excessCheck = calculateExcess({
      vehicleCategory: ['light_commercial', 'rent_or_school', 'heavy_commercial'].includes(claim.vehicle_type) ? claim.vehicle_type : 'private',
      driverAge: claim.driver_age,
      isDriverListed: Boolean(claim.is_driver_listed),
      licenseYears: claim.driver_license_years,
      hasZeroExcessAddon: sch3.includes('S3_03'),
      isNoFaultRecourse: !claim.is_fault_party && claim.cover_type === 'COMPREHENSIVE'
    });

    const recentSameVin = db.prepare(`
      SELECT COUNT(*) as c FROM claims c2 JOIN policies p2 ON c2.policy_id = p2.id JOIN vehicles v2 ON p2.vehicle_id = v2.id
      WHERE v2.vin = ? AND c2.id != ? AND c2.accident_date >= date('now', '-90 days')
    `).get(claim.vin, claim.id).c;

    const fraud = scoreFraudIndicators({
      policyStartDate: claim.p_start,
      accidentDate: claim.accident_date,
      sameVinRecentClaims: recentSameVin,
      variancePct: claim.variance_pct || 0,
      isNightTime: Boolean(claim.is_night_time),
      isUnlistedDriver: !claim.is_driver_listed,
      estimatedOMR: claim.ai_estimate_mid_omr
    });

    const routingTrack = fraud.tier === 'HIGH_SIU_REVIEW'
      ? 'FRAUD_SIU'
      : claim.is_ctl || claim.ai_estimate_mid_omr > CONFIG.FOUR_EYES_SETTLEMENT_OMR
        ? 'SENIOR_REVIEW'
        : claim.ai_estimate_mid_omr > 0 && claim.ai_estimate_mid_omr <= CONFIG.STP_CLAIM_THRESHOLD_OMR && !claim.variance_flagged && fraud.riskScore < 25
          ? 'STP'
          : 'MANUAL_REVIEW';

    db.prepare(`UPDATE claims SET excess_omr = ?, excess_note = ?, fraud_score = ?, fraud_tier = ?, fraud_flags_json = ?, routing_track = ? WHERE id = ?`).run(
      excessCheck.excessOMR, excessCheck.clause, fraud.riskScore, fraud.tier, JSON.stringify(fraud.flags), routingTrack, claim.id
    );

    const covAgent = await runGroundedAgent(db, {
      agentId: 'coverage-excess-agent',
      query: `Validate coverage for ${claim.claim_no}. Authorized driver listed=${Boolean(claim.is_driver_listed)}. Non-listed driver does NOT void claim, Schedule 11 excess applies. CTL=${Boolean(claim.is_ctl)} (${(claim.ctl_ratio * 100).toFixed(1)}% vs 75%).`,
      actor: req.user, entityType: 'CLAIM', entityId: claim.id,
      toolResults: [{ tool: 'calculate_excess', ...excessCheck }]
    });

    const fraudAgent = await runGroundedAgent(db, {
      agentId: 'fraud-triage-agent',
      query: `Fraud triage score ${fraud.riskScore} (${fraud.tier}) for claim ${claim.claim_no}. Advisory L1 only — human SIU investigator decision required.`,
      actor: req.user, entityType: 'CLAIM', entityId: claim.id,
      requiresHumanApproval: fraud.tier !== 'LOW_CLEAN',
      toolResults: [{ tool: 'score_fraud_indicators', ...fraud }]
    });

    res.json({
      policyActive: claim.policy_status === 'ACTIVE' && claim.accident_date >= claim.p_start && claim.accident_date <= claim.p_end,
      excess: excessCheck,
      ctlTriggered: Boolean(claim.is_ctl),
      ctlRatio: claim.ctl_ratio,
      fraud,
      routingTrack,
      agents: { coverage: covAgent, fraud: fraudAgent }
    });
  });

  // Human Claim Decision — STRICTLY blocks autonomous denial, mandates written reason!
  router.post('/:id/decision', requireRoles('CLAIMS_ADJUSTER', 'SENIOR_CLAIMS', 'FRAUD_INVESTIGATOR', 'ADMIN'), (req, res) => {
    const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found' });

    const { decision, writtenReason = '', settlementAmountOMR = null, actorType = 'HUMAN' } = req.body || {};

    // HARD GUARDRAIL: Block any automated/agent denial!
    if (decision === 'DENY' && actorType !== 'HUMAN') {
      return res.status(403).json({ error: 'GUARDRAIL: Autonomous claim denial is strictly forbidden (Ch.6 Cl. 22 & PDPL Art. 14).' });
    }
    if (decision === 'DENY') {
      if (!String(writtenReason).trim() || String(writtenReason).trim().length < 15) {
        return res.status(400).json({ error: 'Written reasons (min 15 chars) are mandatory for claim denial under Ch.6 Clause 22 (within 14-day SLA).' });
      }
      db.prepare(`UPDATE claims SET status = 'DENIED', denial_reason = ?, decision_by = ? WHERE id = ?`).run(
        writtenReason.trim(), req.user.id, claim.id
      );
      logAudit(db, {
        actorId: req.user.id, actorRole: req.user.role, impersonatedBy: req.user.impersonatedBy,
        action: 'CLAIM_DENIED_BY_HUMAN', entityType: 'CLAIM', entityId: claim.id,
        details: { writtenReason: writtenReason.trim(), regulatoryClause: 'Ch.6 Cl. 22 (14-day written notice)' }
      });
      return res.json({ status: 'DENIED', writtenReason: writtenReason.trim(), decisionBy: req.user.id, pdplObjectionEligible: true });
    }

    if (decision === 'APPROVE') {
      const amount = roundOMR(settlementAmountOMR ?? Math.max(0, claim.ai_estimate_mid_omr - claim.excess_omr));
      const needsFourEyes = amount > CONFIG.FOUR_EYES_SETTLEMENT_OMR || claim.is_ctl;
      if (needsFourEyes && !claim.decision_by && req.user.role !== 'SENIOR_CLAIMS' && req.user.role !== 'ADMIN') {
        db.prepare(`UPDATE claims SET status = 'PENDING_APPROVAL', settlement_amount_omr = ?, decision_by = ? WHERE id = ?`).run(amount, req.user.id, claim.id);
        logAudit(db, {
          actorId: req.user.id, actorRole: req.user.role, impersonatedBy: req.user.impersonatedBy,
          action: 'CLAIM_FIRST_APPROVAL', entityType: 'CLAIM', entityId: claim.id,
          details: { amount, awaitingSecondApprover: true }
        });
        return res.json({ status: 'PENDING_APPROVAL', settlementAmountOMR: amount, note: `Exceeds OMR ${CONFIG.FOUR_EYES_SETTLEMENT_OMR} — second approval required (4-eyes control).` });
      }
      if (needsFourEyes && claim.decision_by && claim.decision_by === req.user.id) {
        return res.status(403).json({ error: 'Four-eyes control: second approver must be a different user.' });
      }

      const mode = CONFIG.FSA_2026_AMENDMENTS ? 'FSA_2026_TWO_STAGE_70_30' : 'DIRECT_SETTLEMENT';
      db.prepare(`UPDATE claims SET status = 'SETTLED', settlement_amount_omr = ?, settlement_mode = ?, second_approver = ?, decision_by = COALESCE(decision_by, ?) WHERE id = ?`).run(
        amount, mode, claim.decision_by && claim.decision_by !== req.user.id ? req.user.id : null, req.user.id, claim.id
      );

      logAudit(db, {
        actorId: req.user.id, actorRole: req.user.role, impersonatedBy: req.user.impersonatedBy,
        action: 'CLAIM_SETTLED', entityType: 'CLAIM', entityId: claim.id,
        details: { amount, mode, fourEyes: needsFourEyes, firstApprover: claim.decision_by || req.user.id, secondApprover: req.user.id }
      });

      return res.json({
        status: 'SETTLED',
        settlementAmountOMR: amount,
        mode,
        fsa70_30: CONFIG.FSA_2026_AMENDMENTS ? { stage1_70pct: roundOMR(amount * 0.7), stage2_30pct: roundOMR(amount * 0.3) } : null
      });
    }

    res.status(400).json({ error: 'Invalid decision. Use APPROVE or DENY.' });
  });

  // Straight-through settlement for eligible clean low-value claims (<= OMR 750)
  router.post('/:id/stp-settle', (req, res) => {
    const claim = db.prepare('SELECT * FROM claims WHERE id = ?').get(req.params.id);
    if (!claim) return res.status(404).json({ error: 'Claim not found' });
    if (!assertAgencyAccess(req, res, claim.owner_agency_id)) return;

    if (claim.ai_estimate_mid_omr > CONFIG.STP_CLAIM_THRESHOLD_OMR || claim.is_ctl || claim.fraud_score >= 25 || claim.variance_flagged) {
      return res.status(409).json({
        error: `Not eligible for STP. Must be ≤ OMR ${CONFIG.STP_CLAIM_THRESHOLD_OMR}, non-CTL, low fraud risk, and no variance flag.`,
        routingTrack: claim.routing_track
      });
    }
    const netPayout = roundOMR(Math.max(0, claim.ai_estimate_mid_omr - claim.excess_omr));
    db.prepare(`UPDATE claims SET status = 'SETTLED', routing_track = 'STP', settlement_amount_omr = ?, settlement_mode = 'STP_LOW_VALUE', decision_by = 'STP_ENGINE' WHERE id = ?`).run(netPayout, claim.id);

    logAudit(db, {
      actorId: req.user.id, actorRole: req.user.role, agencyId: claim.owner_agency_id,
      action: 'CLAIM_STP_SETTLED', entityType: 'CLAIM', entityId: claim.id,
      details: { netPayout, threshold: CONFIG.STP_CLAIM_THRESHOLD_OMR, excessDeducted: claim.excess_omr }
    });
    res.json({ status: 'SETTLED', routingTrack: 'STP', settlementAmountOMR: netPayout });
  });

  return router;
}
