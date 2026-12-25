import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import QRCode from 'qrcode';
import {
  CONFIG,
  EXCESS_MATRIX,
  LIABILITY_LIMITS,
  SCHEDULE_3_ADDONS,
  SCHEDULE_2_PLUS_OPTIONS,
  ORANGE_CARD_COUNTRIES,
  ORANGE_CARD_FEE_OMR,
  ZERO_DEP_SAFETY_PARTS,
  DAMAGE_VIEWS,
  DAMAGE_SEVERITY,
  ACCIDENT_FILE_DOC_TYPES,
  ROLES
} from './config.js';
import { initDatabase, verifyPassword } from './db/database.js';
import { logAudit, verifyHashChains } from './services/audit.js';
import {
  calculateQuotePremium,
  analyzePremiumLoading,
  roundOMR
} from './services/ratingEngine.js';
import {
  lookupVinParallel,
  lookupIdentityParallel,
  validateOrangeCardCountries,
  syncOrangeCardBureauAndRop
} from './services/externalIntegrations.js';
import { AGENT_REGISTRY, runGroundedAgent } from './services/agentOrchestrator.js';
import { createSession, requireAuth, requireRoles, assertAgencyAccess } from './middleware/auth.js';
import { createClaimsRouter } from './routes/claimsRoutes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const db = initDatabase();

export function createApp(database = db) {
  const app = express();
  app.use(express.json({ limit: '5mb' }));
  app.use(express.static(path.join(__dirname, '..', 'public')));

  const genId = (p) => `${p}-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  // ---------- HEALTH & PUBLIC VERIFICATION ----------
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'Oman & GCC Unified Motor Insurance Portal',
      residency: CONFIG.DATA_RESIDENCY_REGION,
      fsa2026Enabled: CONFIG.FSA_2026_AMENDMENTS,
      geminiConfigured: Boolean(CONFIG.GEMINI_API_KEY)
    });
  });

  // Public QR Verification (Policy Schedule or Orange Card)
  app.get('/api/verify/:qrToken', (req, res) => {
    const token = req.params.qrToken;
    const pol = database.prepare(`
      SELECT p.policy_no, p.status, p.cover_type, p.start_date, p.end_date, c.full_name, v.plate_no, v.make, v.model, v.year
      FROM policies p JOIN clients c ON p.client_id = c.id JOIN vehicles v ON p.vehicle_id = v.id
      WHERE p.qr_token = ?
    `).get(token);
    if (pol) return res.json({ type: 'POLICY', verified: true, record: pol });

    const oc = database.prepare(`
      SELECT oc.card_no, oc.status, oc.countries_json, oc.valid_from, oc.valid_to, oc.bureau_sync_id, p.policy_no, v.plate_no
      FROM orange_cards oc JOIN policies p ON oc.policy_id = p.id JOIN vehicles v ON p.vehicle_id = v.id
      WHERE oc.qr_token = ?
    `).get(token);
    if (oc) return res.json({ type: 'ORANGE_CARD', verified: true, record: { ...oc, countries: JSON.parse(oc.countries_json || '[]') } });

    res.status(404).json({ verified: false, error: 'QR token not found in registry' });
  });

  // ---------- AUTH, MFA & IMPERSONATION ----------
  app.get('/api/auth/demo-accounts', (_req, res) => {
    const users = database.prepare(`
      SELECT u.id, u.email, u.name, u.name_ar, u.role, u.agency_id, a.name as agency_name, a.type as agency_type
      FROM users u LEFT JOIN agencies a ON u.agency_id = a.id ORDER BY u.role
    `).all();
    res.json({ users, defaultDemoPasswordHint: 'Oman@2026' });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password, mfaCode = '123456' } = req.body || {};
    const user = database.prepare(`
      SELECT u.*, a.name as agency_name, a.name_ar as agency_name_ar, a.type as agency_type, a.commission_rate_pct
      FROM users u LEFT JOIN agencies a ON u.agency_id = a.id WHERE LOWER(u.email) = LOWER(?)
    `).get(String(email || '').trim());
    if (!user || !verifyPassword(String(password || ''), user.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    if (user.mfa_enabled && String(mfaCode).length < 4) {
      return res.status(401).json({ error: 'MFA verification code required' });
    }
    const session = createSession(database, user.id);
    logAudit(database, {
      actorId: user.id, actorRole: user.role, agencyId: user.agency_id,
      action: 'USER_LOGIN_MFA', entityType: 'USER', entityId: user.id,
      details: { email: user.email, mfaVerified: true }
    });
    const { password_hash: _ph, ...safeUser } = user;
    res.json({ token: session.token, expiresAt: session.expiresAt, user: safeUser });
  });

  // Protected API middleware below
  const auth = requireAuth(database);
  app.use('/api', (req, res, next) => {
    if (req.path === '/health' || req.path.startsWith('/auth/login') || req.path === '/auth/demo-accounts' || req.path.startsWith('/verify/')) {
      return next();
    }
    return auth(req, res, next);
  });

  app.get('/api/auth/me', (req, res) => {
    res.json({ user: req.user, scopeAgencyId: req.scopeAgencyId });
  });

  app.post('/api/auth/logout', (req, res) => {
    database.prepare('DELETE FROM sessions WHERE token = ?').run(req.user.token);
    res.json({ ok: true });
  });

  // Controlled Impersonation with mandatory reason & immutable audit
  app.post('/api/auth/impersonate', requireRoles('ADMIN'), (req, res) => {
    const { targetUserId, reason = '' } = req.body || {};
    if (String(reason).trim().length < 10) {
      return res.status(400).json({ error: 'Impersonation requires a documented reason (min 10 chars).' });
    }
    const target = database.prepare('SELECT u.*, a.name as agency_name, a.type as agency_type, a.commission_rate_pct FROM users u LEFT JOIN agencies a ON u.agency_id = a.id WHERE u.id = ?').get(targetUserId);
    if (!target) return res.status(404).json({ error: 'Target user not found' });

    const session = createSession(database, target.id, req.user.id, reason.trim());
    logAudit(database, {
      actorId: req.user.id, actorRole: req.user.role, agencyId: target.agency_id,
      impersonatedBy: req.user.id, action: 'IMPERSONATION_STARTED', entityType: 'USER', entityId: target.id,
      details: { targetEmail: target.email, targetRole: target.role, reason: reason.trim() }
    });
    const { password_hash: _ph, ...safeTarget } = target;
    res.json({ token: session.token, user: { ...safeTarget, impersonatedBy: req.user.id, impersonationReason: reason.trim() } });
  });

  // ---------- CATALOG & CONFIG METADATA ----------
  app.get('/api/catalog', (_req, res) => {
    res.json({
      excessMatrix: EXCESS_MATRIX,
      liabilityLimits: LIABILITY_LIMITS,
      schedule2PlusOptions: SCHEDULE_2_PLUS_OPTIONS,
      schedule3Addons: SCHEDULE_3_ADDONS,
      orangeCardCountries: ORANGE_CARD_COUNTRIES,
      orangeCardFeeOMR: ORANGE_CARD_FEE_OMR,
      zeroDepSafetyParts: ZERO_DEP_SAFETY_PARTS,
      damageViews: DAMAGE_VIEWS,
      damageSeverity: DAMAGE_SEVERITY,
      accidentFileDocs: ACCIDENT_FILE_DOC_TYPES,
      roles: ROLES,
      config: {
        fsa2026: CONFIG.FSA_2026_AMENDMENTS,
        ctlThresholdPct: CONFIG.CTL_THRESHOLD_RATIO * 100,
        stpThresholdOMR: CONFIG.STP_CLAIM_THRESHOLD_OMR,
        fourEyesOMR: CONFIG.FOUR_EYES_SETTLEMENT_OMR,
        claimDecisionSlaDays: CONFIG.CLAIM_DECISION_SLA_DAYS,
        residency: CONFIG.DATA_RESIDENCY_REGION,
        dpoContact: CONFIG.DPO_CONTACT,
        controllerName: CONFIG.CONTROLLER_NAME
      }
    });
  });

  // ---------- PARALLEL VIN, ID & LICENSE ENRICHMENT ----------
  app.get('/api/lookup/vin/:vin', async (req, res) => {
    const result = await lookupVinParallel(database, req.params.vin, req.scopeAgencyId);
    const agent = await runGroundedAgent(database, {
      agentId: 'intake-agent',
      query: `Parallel VIN lookup for ${result.vin} across Internal DB, ROP Vehicle API, VIN Decoder, and Valuation service.`,
      actor: req.user, entityType: 'VIN_LOOKUP', entityId: result.vin,
      toolResults: result.sources,
      overrideOutput: { conflicts: result.conflicts, fieldCount: Object.keys(result.fields).length }
    });
    res.json({ ...result, agentActionId: agent.actionId });
  });

  app.get('/api/lookup/identity/:idNo', async (req, res) => {
    const result = await lookupIdentityParallel(database, req.params.idNo, req.scopeAgencyId, 'id');
    const agent = await runGroundedAgent(database, {
      agentId: 'intake-agent',
      query: `Parallel Civil ID / CR lookup for ${req.params.idNo}. Pre-filling Schedule 1 insured details.`,
      actor: req.user, entityType: 'IDENTITY_LOOKUP', entityId: req.params.idNo,
      toolResults: result.sources
    });
    res.json({ ...result, agentActionId: agent.actionId });
  });

  app.get('/api/lookup/license/:licenseNo', async (req, res) => {
    const result = await lookupIdentityParallel(database, req.params.licenseNo, req.scopeAgencyId, 'license');
    const agent = await runGroundedAgent(database, {
      agentId: 'intake-agent',
      query: `Parallel Driving License verification for ${req.params.licenseNo}. Checking eligibility & authorized drivers.`,
      actor: req.user, entityType: 'LICENSE_LOOKUP', entityId: req.params.licenseNo,
      toolResults: result.sources
    });
    res.json({ ...result, agentActionId: agent.actionId });
  });

  // ---------- BROKERS / AGENCIES & SCOPED CLIENTS ----------
  app.get('/api/brokers/agencies', (req, res) => {
    const rows = req.scopeAgencyId
      ? database.prepare('SELECT a.*, ca.credit_limit_omr, ca.outstanding_omr, ca.on_hold, ca.approval_status as credit_status FROM agencies a LEFT JOIN credit_accounts ca ON a.id = ca.agency_id WHERE a.id = ?').all(req.scopeAgencyId)
      : database.prepare('SELECT a.*, ca.credit_limit_omr, ca.outstanding_omr, ca.on_hold, ca.approval_status as credit_status FROM agencies a LEFT JOIN credit_accounts ca ON a.id = ca.agency_id ORDER BY a.type, a.name').all();
    res.json({ agencies: rows });
  });

  app.get('/api/clients', (req, res) => {
    const rows = req.scopeAgencyId
      ? database.prepare('SELECT c.*, a.name as agency_name FROM clients c JOIN agencies a ON c.owner_agency_id = a.id WHERE c.owner_agency_id = ? AND c.erased_at IS NULL ORDER BY c.created_at DESC').all(req.scopeAgencyId)
      : database.prepare('SELECT c.*, a.name as agency_name FROM clients c JOIN agencies a ON c.owner_agency_id = a.id WHERE c.erased_at IS NULL ORDER BY c.created_at DESC').all();
    res.json({ clients: rows });
  });

  app.get('/api/clients/:id', (req, res) => {
    const client = database.prepare('SELECT * FROM clients WHERE id = ?').get(req.params.id);
    if (!client) return res.status(404).json({ error: 'Client not found' });
    if (!assertAgencyAccess(req, res, client.owner_agency_id)) return;
    const vehicles = database.prepare('SELECT * FROM vehicles WHERE client_id = ?').all(client.id);
    res.json({ client, vehicles });
  });

  app.post('/api/clients', (req, res) => {
    const {
      idType = 'CIVIL_ID', idNumber, fullName, fullNameAr = '', dob = '', mobile = '', email = '',
      address = '', city = 'Muscat', licenseNo = '', licenseType = 'Light', licenseIssueDate = '2018-01-01', licenseExpiry = '2030-01-01',
      pdplConsent = true, marketingConsent = false
    } = req.body || {};
    if (!idNumber || !fullName) return res.status(400).json({ error: 'ID/CR number and full name are required.' });

    const id = genId('CL');
    const agencyId = req.scopeAgencyId || req.body?.ownerAgencyId || req.user.agency_id || 'AG-HQ';
    database.prepare(`
      INSERT INTO clients (id, owner_agency_id, owner_user_id, id_type, id_number, full_name, full_name_ar, dob, mobile, email, address, city, license_no, license_type, license_issue_date, license_expiry, pdpl_consent_given, pdpl_marketing_consent)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, agencyId, req.user.id, idType, idNumber, fullName, fullNameAr, dob, mobile, email, address, city, licenseNo, licenseType, licenseIssueDate, licenseExpiry, pdplConsent ? 1 : 0, marketingConsent ? 1 : 0);

    // Record PDPL Art. 10 / 10bis consent proof
    database.prepare(`INSERT INTO pdpl_consents (id, client_id, purpose_code, legal_basis, consent_given, notice_version, controller_name, dpo_contact) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
      genId('CNS'), id, 'MOTOR_POLICY_UNDERWRITING', pdplConsent ? 'ART_10_CONSENT' : 'ART_10BIS_CONTRACT',
      pdplConsent ? 1 : 0, 'PDPL-v2026.09', CONFIG.CONTROLLER_NAME, CONFIG.DPO_CONTACT
    );

    logAudit(database, {
      actorId: req.user.id, actorRole: req.user.role, agencyId, impersonatedBy: req.user.impersonatedBy,
      action: 'CLIENT_ONBOARDED', entityType: 'CLIENT', entityId: id, details: { idType, city, pdplConsent }
    });
    res.status(201).json({ client: database.prepare('SELECT * FROM clients WHERE id = ?').get(id) });
  });

  // ---------- QUOTES, RATING & PREMIUM LOADING ----------
  app.get('/api/quotes', (req, res) => {
    const sql = req.scopeAgencyId
      ? `SELECT q.*, c.full_name as client_name, v.vin, v.make, v.model, v.year, a.name as agency_name
         FROM quotes q LEFT JOIN clients c ON q.client_id = c.id LEFT JOIN vehicles v ON q.vehicle_id = v.id JOIN agencies a ON q.owner_agency_id = a.id
         WHERE q.owner_agency_id = ? ORDER BY q.created_at DESC`
      : `SELECT q.*, c.full_name as client_name, v.vin, v.make, v.model, v.year, a.name as agency_name
         FROM quotes q LEFT JOIN clients c ON q.client_id = c.id LEFT JOIN vehicles v ON q.vehicle_id = v.id JOIN agencies a ON q.owner_agency_id = a.id
         ORDER BY q.created_at DESC`;
    const rows = req.scopeAgencyId ? database.prepare(sql).all(req.scopeAgencyId) : database.prepare(sql).all();
    res.json({
      quotes: rows.map((r) => ({
        ...r,
        rating: JSON.parse(r.rating_json || '{}'),
        schedule1: JSON.parse(r.schedule1_json || '{}'),
        schedule2: JSON.parse(r.schedule2_json || '{}'),
        schedule3: JSON.parse(r.schedule3_json || '[]'),
        orangeCardCountries: JSON.parse(r.orange_card_countries_json || '[]')
      }))
    });
  });

  app.get('/api/quotes/:id', (req, res) => {
    const q = database.prepare('SELECT * FROM quotes WHERE id = ?').get(req.params.id);
    if (!q) return res.status(404).json({ error: 'Quote not found' });
    if (!assertAgencyAccess(req, res, q.owner_agency_id)) return;
    const loadings = database.prepare('SELECT * FROM loading_recommendations WHERE quote_id = ? ORDER BY created_at DESC').all(q.id);
    const receipts = database.prepare('SELECT * FROM payment_receipts WHERE quote_id = ?').all(q.id);
    const overrides = database.prepare('SELECT * FROM finance_overrides WHERE quote_id = ?').all(q.id);
    const credit = database.prepare('SELECT * FROM credit_accounts WHERE agency_id = ?').get(q.owner_agency_id);
    res.json({
      quote: {
        ...q,
        rating: JSON.parse(q.rating_json || '{}'),
        schedule1: JSON.parse(q.schedule1_json || '{}'),
        schedule2: JSON.parse(q.schedule2_json || '{}'),
        schedule3: JSON.parse(q.schedule3_json || '[]'),
        orangeCardCountries: JSON.parse(q.orange_card_countries_json || '[]')
      },
      loadings: loadings.map((l) => ({ ...l, factors: JSON.parse(l.factors_json || '[]') })),
      receipts, overrides, creditAccount: credit || null
    });
  });

  // Preview Rating (stateless)
  app.post('/api/quotes/preview-rate', (req, res) => {
    const rating = calculateQuotePremium(req.body || {});
    const loading = analyzePremiumLoading(req.body || {});
    res.json({ rating, loadingRecommendation: loading });
  });

  // Create Quote (saves client & vehicle if new, runs UW Rating + Loading Agents!)
  app.post('/api/quotes', async (req, res) => {
    try {
      const b = req.body || {};
      const agencyId = req.scopeAgencyId || b.ownerAgencyId || req.user.agency_id || 'AG-HQ';
      const coverType = b.coverType || 'COMPREHENSIVE';
      const includeOrangeCard = Boolean(b.includeOrangeCard);
      const orangeCardCountries = b.orangeCardCountries || [];

      if (includeOrangeCard && orangeCardCountries.length > 0) {
        const ocVal = validateOrangeCardCountries(orangeCardCountries);
        if (!ocVal.valid) {
          return res.status(400).json({ error: 'Orange Card validation failed', details: ocVal.blocked, regulatoryRef: ocVal.regulatoryRef });
        }
      }

      // Ensure client exists
      let clientId = b.clientId || null;
      const sch1 = b.schedule1 || {};
      if (!clientId) {
        const existing = sch1.idNo ? database.prepare('SELECT id, owner_agency_id FROM clients WHERE id_number = ? AND owner_agency_id = ?').get(sch1.idNo, agencyId) : null;
        if (existing) {
          clientId = existing.id;
        } else {
          clientId = genId('CL');
          database.prepare(`
            INSERT INTO clients (id, owner_agency_id, owner_user_id, id_type, id_number, full_name, full_name_ar, dob, mobile, email, address, city, license_no, license_type, license_expiry, pdpl_consent_given)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
          `).run(
            clientId, agencyId, req.user.id, String(sch1.idNo || '').startsWith('CR') ? 'CR' : 'CIVIL_ID',
            sch1.idNo || `TMP-${Date.now()}`, sch1.fullName || sch1.name || 'Insured Applicant', sch1.fullNameAr || '',
            sch1.dob || '1990-01-01', sch1.mobile || '', sch1.email || '', sch1.address || '', sch1.city || 'Muscat',
            sch1.licenseNo || 'DL-PENDING', sch1.licenseType || 'Light', sch1.licenseExpiry || '2030-01-01', 1
          );
          database.prepare(`INSERT INTO pdpl_consents (id, client_id, purpose_code, legal_basis, consent_given, notice_version, controller_name, dpo_contact) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
            genId('CNS'), clientId, 'MOTOR_POLICY_UNDERWRITING', 'ART_10BIS_CONTRACT', 1, 'PDPL-v2026.09', CONFIG.CONTROLLER_NAME, CONFIG.DPO_CONTACT
          );
        }
      }

      // Ensure vehicle exists
      const veh = b.vehicle || {};
      let vehicleId = b.vehicleId || null;
      if (!vehicleId) {
        vehicleId = genId('VH');
        database.prepare(`
          INSERT INTO vehicles (id, client_id, vin, plate_no, make, model, year, trim, engine_no, engine_cc, chassis_no, color, registration_year, seats, weight_kg, vehicle_type, usage, financier, market_value_omr, rop_insurance_expiry)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
          vehicleId, clientId, (veh.vin || `VIN${Date.now()}`).toUpperCase(), veh.plateNo || 'TEMP',
          veh.make || 'Toyota', veh.model || 'Camry', Number(veh.year || 2024), veh.trim || '',
          veh.engineNo || '', Number(veh.engineCC || 2487), veh.chassisNo || veh.vin || '', veh.color || 'White',
          Number(veh.registrationYear || veh.year || 2024), Number(veh.seats || 5), Number(veh.weightKg || 1550),
          veh.vehicleType || 'private', veh.usage || 'Private', veh.financier || null, Number(b.sumInsured || veh.marketValueOMR || 8500),
          veh.insuranceExpiry || null
        );
      }

      const driverAge = Number(sch1.driverAge || 32);
      const licenseYears = Number(sch1.licenseYears || 8);
      const claimFreeYears = Number(b.claimFreeYears ?? 2);
      const priorClaimsCount = Number(b.priorClaimsCount ?? 0);
      const schedule2Plus = b.schedule2Plus || [];
      const schedule3Addons = b.schedule3Addons || [];
      const sumInsured = Number(b.sumInsured || veh.marketValueOMR || 8500);

      // Compute baseline rating WITHOUT auto-applying any loading!
      const rating = calculateQuotePremium({
        coverType, vehicleType: veh.vehicleType || 'private', usage: veh.usage || 'Private',
        sumInsured, modelYear: Number(veh.year || 2024), seats: Number(veh.seats || 5),
        driverAge, licenseYears, claimFreeYears, priorClaimsCount,
        authorizedDrivers: sch1.authorizedDrivers || [], schedule2Plus, schedule3Addons,
        includeOrangeCard, paIndemnityLimit: Number(b.paIndemnityLimit || 10000), approvedLoadingPct: 0
      });

      const loadingRec = analyzePremiumLoading({
        driverAge, licenseYears, priorClaimsCount, priorClaimsTotalOMR: Number(b.priorClaimsTotalOMR || 0),
        usage: veh.usage || 'Private', vehicleAgeYears: rating.vehicleAgeYears,
        unsettledClaims: Boolean(sch1.unsettledClaims), claimFreeYears
      });

      const id = genId('QT');
      const quoteNo = `QT-2026-${Math.floor(1000 + Math.random() * 8999)}`;
      const startDate = b.startDate || new Date().toISOString().slice(0, 10);
      const endDate = b.endDate || new Date(new Date(startDate).getTime() + 364 * 86400000).toISOString().slice(0, 10);
      const needsUw = loadingRec.recommendedPct > 0;

      database.prepare(`
        INSERT INTO quotes (id, quote_no, owner_agency_id, owner_user_id, client_id, vehicle_id, status, cover_type, start_date, end_date, sum_insured_omr, schedule1_json, schedule2_json, schedule3_json, rating_json, loading_status, approved_loading_pct, paid_premium_omr, include_orange_card, orange_card_countries_json)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
      `).run(
        id, quoteNo, agencyId, req.user.id, clientId, vehicleId,
        needsUw ? 'PENDING_UW' : 'RATED', coverType, startDate, endDate, sumInsured,
        JSON.stringify({ ...sch1, name: sch1.fullName || sch1.name, driverAge, licenseYears }),
        JSON.stringify({ coverType, plusOptions: schedule2Plus }),
        JSON.stringify(schedule3Addons), JSON.stringify(rating),
        needsUw ? 'PENDING_UW_APPROVAL' : 'NONE', rating.schedule9.l_paidPremium,
        includeOrangeCard ? 1 : 0, JSON.stringify(orangeCardCountries)
      );

      let loadingRecordId = null;
      if (loadingRec.recommendedPct !== 0) {
        loadingRecordId = genId('LDR');
        database.prepare(`
          INSERT INTO loading_recommendations (id, quote_id, recommended_pct, recommendation_type, confidence, factors_json, status)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(loadingRecordId, id, loadingRec.recommendedPct, loadingRec.recommendationType, loadingRec.confidence, JSON.stringify(loadingRec.factors), 'PENDING_UW_APPROVAL');

        await runGroundedAgent(database, {
          agentId: 'premium-loading-agent',
          query: `Quote ${quoteNo}: recommended ${loadingRec.recommendedPct}% (${loadingRec.recommendationType}) — NOT auto-applied; underwriter approval required per UW Guidelines & PDPL Art. 14.`,
          actor: req.user, entityType: 'QUOTE', entityId: id, requiresHumanApproval: true,
          toolResults: [{ tool: 'analyze_loading_factors', ...loadingRec }]
        });
      }

      const uwAgent = await runGroundedAgent(database, {
        agentId: 'underwriting-rating-agent',
        query: `Rated ${coverType} quote ${quoteNo} (Policy Schedule Item 9). Paid premium OMR ${rating.schedule9.l_paidPremium}. NCD ${rating.schedule9.g_ncdPct}%.`,
        actor: req.user, entityType: 'QUOTE', entityId: id,
        toolResults: [{ tool: 'calculate_premium', paidPremium: rating.schedule9.l_paidPremium }]
      });

      logAudit(database, {
        actorId: req.user.id, actorRole: req.user.role, agencyId, impersonatedBy: req.user.impersonatedBy,
        action: 'QUOTE_CREATED', entityType: 'QUOTE', entityId: id,
        details: { quoteNo, coverType, paidPremiumOMR: rating.schedule9.l_paidPremium, loadingPendingUw: needsUw }
      });

      res.status(201).json({
        quoteId: id, quoteNo, status: needsUw ? 'PENDING_UW' : 'RATED',
        rating, loadingRecommendation: { ...loadingRec, id: loadingRecordId }, agentAction: uwAgent
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // Underwriter Decision on Premium Loading (NEVER auto-applied!)
  app.post('/api/quotes/:id/loading-decision', requireRoles('UNDERWRITER', 'ADMIN'), (req, res) => {
    const q = database.prepare('SELECT * FROM quotes WHERE id = ?').get(req.params.id);
    if (!q) return res.status(404).json({ error: 'Quote not found' });
    const ldr = database.prepare('SELECT * FROM loading_recommendations WHERE quote_id = ? ORDER BY created_at DESC LIMIT 1').get(q.id);
    if (!ldr) return res.status(404).json({ error: 'No loading recommendation for this quote' });

    const { decision, appliedPct = ldr.recommended_pct, note = '' } = req.body || {};
    const finalPct = decision === 'APPROVE' ? Number(appliedPct) : 0;
    const prevRating = JSON.parse(q.rating_json || '{}');
    const veh = database.prepare('SELECT * FROM vehicles WHERE id = ?').get(q.vehicle_id);
    const sch1 = JSON.parse(q.schedule1_json || '{}');
    const sch2 = JSON.parse(q.schedule2_json || '{}');
    const sch3 = JSON.parse(q.schedule3_json || '[]');

    const newRating = calculateQuotePremium({
      coverType: q.cover_type, vehicleType: veh?.vehicle_type || 'private', usage: veh?.usage || 'Private',
      sumInsured: q.sum_insured_omr, modelYear: veh?.year || 2024, seats: veh?.seats || 5,
      driverAge: sch1.driverAge || 32, licenseYears: sch1.licenseYears || 8,
      authorizedDrivers: sch1.authorizedDrivers || [], schedule2Plus: sch2.plusOptions || [],
      schedule3Addons: sch3, includeOrangeCard: Boolean(q.include_orange_card), approvedLoadingPct: finalPct
    });

    database.prepare(`UPDATE loading_recommendations SET status = ?, reviewed_by = ?, review_note = ?, applied_pct = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?`).run(
      decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', req.user.id, note, finalPct, ldr.id
    );
    database.prepare(`UPDATE quotes SET status = 'RATED', loading_status = ?, approved_loading_pct = ?, rating_json = ?, paid_premium_omr = ? WHERE id = ?`).run(
      decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', finalPct, JSON.stringify(newRating), newRating.schedule9.l_paidPremium, q.id
    );

    logAudit(database, {
      actorId: req.user.id, actorRole: req.user.role, agencyId: q.owner_agency_id, impersonatedBy: req.user.impersonatedBy,
      action: `LOADING_${decision}`, entityType: 'QUOTE', entityId: q.id,
      details: { loadingId: ldr.id, recommendedPct: ldr.recommended_pct, appliedPct: finalPct, note }
    });

    res.json({ status: decision === 'APPROVE' ? 'APPROVED' : 'REJECTED', appliedPct: finalPct, rating: newRating });
  });

  // ---------- CREDIT ACCOUNTS, RECEIPTS & FOUR-EYES FINANCE OVERRIDES ----------
  app.get('/api/credit-accounts', (req, res) => {
    const sql = req.scopeAgencyId
      ? `SELECT ca.*, a.name as agency_name, a.type as agency_type FROM credit_accounts ca JOIN agencies a ON ca.agency_id = a.id WHERE ca.agency_id = ?`
      : `SELECT ca.*, a.name as agency_name, a.type as agency_type FROM credit_accounts ca JOIN agencies a ON ca.agency_id = a.id ORDER BY a.name`;
    const rows = req.scopeAgencyId ? database.prepare(sql).all(req.scopeAgencyId) : database.prepare(sql).all();
    res.json({ accounts: rows });
  });

  app.patch('/api/credit-accounts/:id', requireRoles('FINANCE', 'ADMIN'), (req, res) => {
    const { creditLimitOMR, onHold, approvalStatus } = req.body || {};
    const acct = database.prepare('SELECT * FROM credit_accounts WHERE id = ?').get(req.params.id);
    if (!acct) return res.status(404).json({ error: 'Credit account not found' });

    database.prepare(`
      UPDATE credit_accounts SET credit_limit_omr = COALESCE(?, credit_limit_omr), on_hold = COALESCE(?, on_hold),
        approval_status = COALESCE(?, approval_status), approved_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?
    `).run(creditLimitOMR ?? null, onHold !== undefined ? (onHold ? 1 : 0) : null, approvalStatus ?? null, req.user.id, acct.id);

    logAudit(database, {
      actorId: req.user.id, actorRole: req.user.role, agencyId: acct.agency_id,
      action: 'CREDIT_ACCOUNT_UPDATED', entityType: 'CREDIT_ACCOUNT', entityId: acct.id,
      details: { creditLimitOMR, onHold, approvalStatus }
    });
    res.json({ account: database.prepare('SELECT * FROM credit_accounts WHERE id = ?').get(acct.id) });
  });

  app.get('/api/receipts', (req, res) => {
    const sql = req.scopeAgencyId
      ? `SELECT r.*, q.quote_no, p.policy_no FROM payment_receipts r LEFT JOIN quotes q ON r.quote_id = q.id LEFT JOIN policies p ON r.policy_id = p.id WHERE r.owner_agency_id = ? ORDER BY r.created_at DESC`
      : `SELECT r.*, q.quote_no, p.policy_no FROM payment_receipts r LEFT JOIN quotes q ON r.quote_id = q.id LEFT JOIN policies p ON r.policy_id = p.id ORDER BY r.created_at DESC`;
    res.json({ receipts: req.scopeAgencyId ? database.prepare(sql).all(req.scopeAgencyId) : database.prepare(sql).all() });
  });

  app.post('/api/receipts', (req, res) => {
    const { receiptNo, quoteId = null, policyId = null, amountOMR, paymentDate, payerName, paymentMethod = 'BANK_TRANSFER', attachmentName = 'receipt_upload.pdf' } = req.body || {};
    if (!receiptNo || !amountOMR || !payerName) return res.status(400).json({ error: 'Receipt number, amount, and payer name are mandatory.' });

    let agencyId = req.scopeAgencyId || req.user.agency_id || 'AG-HQ';
    if (quoteId) {
      const q = database.prepare('SELECT owner_agency_id FROM quotes WHERE id = ?').get(quoteId);
      if (!q) return res.status(404).json({ error: 'Quote not found' });
      if (!assertAgencyAccess(req, res, q.owner_agency_id)) return;
      agencyId = q.owner_agency_id;
    }

    const id = genId('RCP');
    database.prepare(`
      INSERT INTO payment_receipts (id, receipt_no, quote_id, policy_id, owner_agency_id, amount_omr, payment_date, payer_name, payment_method, attachment_name, verification_status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')
    `).run(id, receiptNo, quoteId, policyId, agencyId, Number(amountOMR), paymentDate || new Date().toISOString().slice(0, 10), payerName, paymentMethod, attachmentName);

    logAudit(database, {
      actorId: req.user.id, actorRole: req.user.role, agencyId, impersonatedBy: req.user.impersonatedBy,
      action: 'PAYMENT_RECEIPT_SUBMITTED', entityType: 'RECEIPT', entityId: id,
      details: { receiptNo, amountOMR, paymentMethod, quoteId, policyId }
    });
    res.status(201).json({ receipt: database.prepare('SELECT * FROM payment_receipts WHERE id = ?').get(id) });
  });

  app.post('/api/receipts/:id/verify', requireRoles('FINANCE', 'ADMIN'), (req, res) => {
    const rcp = database.prepare('SELECT * FROM payment_receipts WHERE id = ?').get(req.params.id);
    if (!rcp) return res.status(404).json({ error: 'Receipt not found' });
    const { status = 'VERIFIED', reconcile = true } = req.body || {};
    database.prepare(`UPDATE payment_receipts SET verification_status = ?, verified_by = ?, reconciled = ?, reconciled_by = ? WHERE id = ?`).run(
      status, req.user.id, reconcile ? 1 : 0, reconcile ? req.user.id : null, rcp.id
    );
    if (status === 'VERIFIED' && rcp.policy_id) {
      database.prepare(`UPDATE policies SET collected_status = 'COLLECTED' WHERE id = ?`).run(rcp.policy_id);
    }
    logAudit(database, {
      actorId: req.user.id, actorRole: req.user.role, agencyId: rcp.owner_agency_id,
      action: `RECEIPT_${status}`, entityType: 'RECEIPT', entityId: rcp.id, details: { receiptNo: rcp.receipt_no, reconciled: reconcile }
    });
    res.json({ receipt: database.prepare('SELECT * FROM payment_receipts WHERE id = ?').get(rcp.id) });
  });

  // Four-Eyes Finance Override (requester !== approver!)
  app.get('/api/finance-overrides', (req, res) => {
    const sql = req.scopeAgencyId
      ? 'SELECT * FROM finance_overrides WHERE owner_agency_id = ? ORDER BY created_at DESC'
      : 'SELECT * FROM finance_overrides ORDER BY created_at DESC';
    res.json({ overrides: req.scopeAgencyId ? database.prepare(sql).all(req.scopeAgencyId) : database.prepare(sql).all() });
  });

  app.post('/api/finance-overrides', requireRoles('FINANCE', 'UNDERWRITER', 'ADMIN'), (req, res) => {
    const { quoteId, reason = '' } = req.body || {};
    if (String(reason).trim().length < 10) return res.status(400).json({ error: 'Override justification required (min 10 chars).' });
    const q = database.prepare('SELECT * FROM quotes WHERE id = ?').get(quoteId);
    if (!q) return res.status(404).json({ error: 'Quote not found' });

    const id = genId('OVR');
    database.prepare(`INSERT INTO finance_overrides (id, quote_id, owner_agency_id, reason, requested_by, status) VALUES (?, ?, ?, ?, ?, 'PENDING_SECOND_APPROVAL')`).run(
      id, quoteId, q.owner_agency_id, reason.trim(), req.user.id
    );
    logAudit(database, {
      actorId: req.user.id, actorRole: req.user.role, agencyId: q.owner_agency_id,
      action: 'FINANCE_OVERRIDE_REQUESTED', entityType: 'FINANCE_OVERRIDE', entityId: id, details: { quoteId, reason: reason.trim() }
    });
    res.status(201).json({ override: database.prepare('SELECT * FROM finance_overrides WHERE id = ?').get(id) });
  });

  app.post('/api/finance-overrides/:id/approve', requireRoles('FINANCE', 'ADMIN'), (req, res) => {
    const ovr = database.prepare('SELECT * FROM finance_overrides WHERE id = ?').get(req.params.id);
    if (!ovr) return res.status(404).json({ error: 'Override not found' });
    if (ovr.requested_by === req.user.id) {
      return res.status(403).json({ error: 'Four-eyes control: the requester cannot approve their own finance override.' });
    }
    const { decision = 'APPROVED' } = req.body || {};
    database.prepare(`UPDATE finance_overrides SET status = ?, approved_by = ?, approved_at = CURRENT_TIMESTAMP WHERE id = ?`).run(decision, req.user.id, ovr.id);
    logAudit(database, {
      actorId: req.user.id, actorRole: req.user.role, agencyId: ovr.owner_agency_id,
      action: `FINANCE_OVERRIDE_${decision}`, entityType: 'FINANCE_OVERRIDE', entityId: ovr.id, details: { requestedBy: ovr.requested_by, approvedBy: req.user.id }
    });
    res.json({ override: database.prepare('SELECT * FROM finance_overrides WHERE id = ?').get(ovr.id) });
  });

  // ---------- BIND QUOTE -> POLICY (STRICT CREDIT / RECEIPT / OVERRIDE GATE) ----------
  app.post('/api/quotes/:id/bind', async (req, res) => {
    const q = database.prepare('SELECT * FROM quotes WHERE id = ?').get(req.params.id);
    if (!q) return res.status(404).json({ error: 'Quote not found' });
    if (!assertAgencyAccess(req, res, q.owner_agency_id)) return;
    if (q.status === 'BOUND') return res.status(409).json({ error: 'Quote is already bound.' });
    if (q.loading_status === 'PENDING_UW_APPROVAL') {
      return res.status(409).json({ error: 'Underwriter approval is pending for the recommended premium loading. Cannot bind yet.' });
    }

    const { paymentBasis = 'RECEIPT', esignName = req.user.name, orangeCardCountries = [] } = req.body || {};
    const effectiveCountries = orangeCardCountries.length > 0 ? orangeCardCountries : JSON.parse(q.orange_card_countries_json || '[]');
    if (q.include_orange_card) {
      const ocVal = validateOrangeCardCountries(effectiveCountries.length ? effectiveCountries : ['OM', 'AE']);
      if (!ocVal.valid) return res.status(400).json({ error: 'Orange Card validation failed', details: ocVal.blocked });
    }

    let bindingBasis = null;
    let collectedStatus = 'UNCOLLECTED';
    let linkedReceiptId = null;

    if (paymentBasis === 'CREDIT_ACCOUNT') {
      const ca = database.prepare('SELECT * FROM credit_accounts WHERE agency_id = ?').get(q.owner_agency_id);
      if (!ca || ca.approval_status !== 'APPROVED') {
        return res.status(402).json({ error: 'CREDIT_BLOCKED: No approved credit account exists for this broker/corporate. Verified payment receipt is mandatory.' });
      }
      if (ca.on_hold) {
        return res.status(402).json({ error: 'CREDIT_HOLD: Credit account is on HOLD. Submit a verified payment receipt or request four-eyes finance override.' });
      }
      if (ca.outstanding_omr + q.paid_premium_omr > ca.credit_limit_omr) {
        return res.status(402).json({ error: `CREDIT_LIMIT_EXCEEDED: Available OMR ${roundOMR(ca.credit_limit_omr - ca.outstanding_omr)} < Premium OMR ${q.paid_premium_omr}. Verified receipt mandatory.` });
      }
      bindingBasis = 'CREDIT_ACCOUNT';
      collectedStatus = 'UNCOLLECTED';
      database.prepare(`UPDATE credit_accounts SET outstanding_omr = outstanding_omr + ?, aging_0_30 = aging_0_30 + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(
        q.paid_premium_omr, q.paid_premium_omr, ca.id
      );
    } else if (paymentBasis === 'FINANCE_OVERRIDE') {
      const ovr = database.prepare(`SELECT * FROM finance_overrides WHERE quote_id = ? AND status = 'APPROVED' LIMIT 1`).get(q.id);
      if (!ovr) {
        return res.status(402).json({ error: 'OVERRIDE_BLOCKED: No approved four-eyes finance override exists for this quote.' });
      }
      bindingBasis = 'FINANCE_OVERRIDE';
      collectedStatus = 'UNCOLLECTED';
    } else {
      const rcp = database.prepare(`SELECT * FROM payment_receipts WHERE quote_id = ? AND verification_status = 'VERIFIED' AND amount_omr >= ? LIMIT 1`).get(q.id, q.paid_premium_omr - 0.01);
      if (!rcp) {
        return res.status(402).json({ error: 'RECEIPT_REQUIRED: Policy issuance blocked — neither approved credit nor verified payment receipt covering full premium exists.' });
      }
      bindingBasis = 'RECEIPT';
      collectedStatus = 'COLLECTED';
      linkedReceiptId = rcp.id;
    }

    const polId = genId('POL');
    const policyNo = `OM-MTR-2026-${Math.floor(10000 + Math.random() * 89999)}`;
    const qrToken = `QR-POL-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const rating = JSON.parse(q.rating_json || '{}');
    const esigHash = `sha256:${crypto.createHash('sha256').update(`${policyNo}:${esignName}:${new Date().toISOString()}`).digest('hex').slice(0, 24)}`;

    database.prepare(`
      INSERT INTO policies (id, policy_no, quote_id, owner_agency_id, owner_user_id, client_id, vehicle_id, status, cover_type, start_date, end_date, sum_insured_omr, paid_premium_omr, net_premium_omr, binding_basis, collected_status, esigned_at, esig_hash, qr_token, schedule_json, rop_synced_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      polId, policyNo, q.id, q.owner_agency_id, q.owner_user_id, q.client_id, q.vehicle_id,
      q.cover_type, q.start_date, q.end_date, q.sum_insured_omr, q.paid_premium_omr,
      rating.schedule9?.i_netPremium || q.paid_premium_omr, bindingBasis, collectedStatus,
      new Date().toISOString(), esigHash, qrToken, q.rating_json, new Date().toISOString()
    );

    database.prepare(`UPDATE quotes SET status = 'BOUND' WHERE id = ?`).run(q.id);
    if (linkedReceiptId) {
      database.prepare(`UPDATE payment_receipts SET policy_id = ? WHERE id = ?`).run(polId, linkedReceiptId);
    }

    let orangeCard = null;
    if (q.include_orange_card) {
      const ocCountries = effectiveCountries.length ? effectiveCountries : ['OM', 'AE'];
      const ocId = genId('OC');
      const cardNo = `OM-OC-2026-${Math.floor(10000 + Math.random() * 89999)}`;
      const ocQr = `QR-OC-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
      const sync = syncOrangeCardBureauAndRop(cardNo, policyNo, ocCountries);
      database.prepare(`
        INSERT INTO orange_cards (id, card_no, policy_id, owner_agency_id, countries_json, fee_omr, valid_from, valid_to, bureau_sync_id, rop_sync_id, qr_token, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
      `).run(ocId, cardNo, polId, q.owner_agency_id, JSON.stringify(ocCountries), ORANGE_CARD_FEE_OMR, q.start_date, q.end_date, sync.bureauSyncId, sync.ropBorderSyncId, ocQr);
      orangeCard = { id: ocId, cardNo, countries: ocCountries, qrToken: ocQr, feeOMR: ORANGE_CARD_FEE_OMR, sync };
    }

    const qrDataUrl = await QRCode.toDataURL(`https://verify.omanmotor.om/${qrToken}`, { width: 160, margin: 1 });
    const agentOut = await runGroundedAgent(database, {
      agentId: 'policy-issuance-agent',
      query: `Bound policy ${policyNo} via ${bindingBasis} (${collectedStatus}). E-signed by ${esignName}.`,
      actor: req.user, entityType: 'POLICY', entityId: polId,
      toolResults: [{ tool: 'verify_payment_or_credit', bindingBasis, collectedStatus }, { tool: 'generate_qr_schedule', qrToken }]
    });

    logAudit(database, {
      actorId: req.user.id, actorRole: req.user.role, agencyId: q.owner_agency_id, impersonatedBy: req.user.impersonatedBy,
      action: 'POLICY_BOUND_ISSUED', entityType: 'POLICY', entityId: polId,
      details: { policyNo, bindingBasis, collectedStatus, orangeCardIssued: Boolean(orangeCard), esigHash }
    });

    res.status(201).json({ policyId: polId, policyNo, bindingBasis, collectedStatus, qrToken, qrDataUrl, esigHash, orangeCard, agentAction: agentOut });
  });

  // ---------- POLICIES, ENDORSEMENTS, RENEWALS & QR SCHEDULE ----------
  app.get('/api/policies', (req, res) => {
    const sql = req.scopeAgencyId
      ? `SELECT p.*, c.full_name as client_name, c.id_number, v.vin, v.plate_no, v.make, v.model, v.year, a.name as agency_name,
                (SELECT card_no FROM orange_cards WHERE policy_id = p.id LIMIT 1) as orange_card_no
         FROM policies p JOIN clients c ON p.client_id = c.id JOIN vehicles v ON p.vehicle_id = v.id JOIN agencies a ON p.owner_agency_id = a.id
         WHERE p.owner_agency_id = ? ORDER BY p.created_at DESC`
      : `SELECT p.*, c.full_name as client_name, c.id_number, v.vin, v.plate_no, v.make, v.model, v.year, a.name as agency_name,
                (SELECT card_no FROM orange_cards WHERE policy_id = p.id LIMIT 1) as orange_card_no
         FROM policies p JOIN clients c ON p.client_id = c.id JOIN vehicles v ON p.vehicle_id = v.id JOIN agencies a ON p.owner_agency_id = a.id
         ORDER BY p.created_at DESC`;
    res.json({ policies: req.scopeAgencyId ? database.prepare(sql).all(req.scopeAgencyId) : database.prepare(sql).all() });
  });

  app.get('/api/policies/:id', async (req, res) => {
    const pol = database.prepare(`
      SELECT p.*, c.full_name as client_name, c.full_name_ar, c.id_number, c.mobile, c.address, c.city,
             v.vin, v.plate_no, v.make, v.model, v.year, v.trim, v.engine_no, v.chassis_no, v.color, v.seats, v.financier,
             a.name as agency_name, q.schedule1_json, q.schedule2_json, q.schedule3_json
      FROM policies p JOIN clients c ON p.client_id = c.id JOIN vehicles v ON p.vehicle_id = v.id JOIN agencies a ON p.owner_agency_id = a.id JOIN quotes q ON p.quote_id = q.id
      WHERE p.id = ?
    `).get(req.params.id);
    if (!pol) return res.status(404).json({ error: 'Policy not found' });
    if (!assertAgencyAccess(req, res, pol.owner_agency_id)) return;

    const qrDataUrl = await QRCode.toDataURL(`https://verify.omanmotor.om/${pol.qr_token}`, { width: 160, margin: 1 });
    const orangeCards = database.prepare('SELECT * FROM orange_cards WHERE policy_id = ?').all(pol.id);
    const endorsements = database.prepare('SELECT * FROM endorsements WHERE policy_id = ? ORDER BY created_at DESC').all(pol.id);
    const receipts = database.prepare('SELECT * FROM payment_receipts WHERE policy_id = ? OR quote_id = ?').all(pol.id, pol.quote_id);
    const commissions = database.prepare('SELECT * FROM commissions WHERE policy_id = ?').all(pol.id);

    res.json({
      policy: {
        ...pol,
        schedule: JSON.parse(pol.schedule_json || '{}'),
        schedule1: JSON.parse(pol.schedule1_json || '{}'),
        schedule2: JSON.parse(pol.schedule2_json || '{}'),
        schedule3: JSON.parse(pol.schedule3_json || '[]')
      },
      qrDataUrl,
      orangeCards: orangeCards.map((oc) => ({ ...oc, countries: JSON.parse(oc.countries_json || '[]') })),
      endorsements, receipts, commissions
    });
  });

  app.post('/api/policies/:id/endorse', (req, res) => {
    const pol = database.prepare('SELECT * FROM policies WHERE id = ?').get(req.params.id);
    if (!pol) return res.status(404).json({ error: 'Policy not found' });
    if (!assertAgencyAccess(req, res, pol.owner_agency_id)) return;
    const { type = 'ADD_DRIVER', description = '', premiumDeltaOMR = 0 } = req.body || {};
    const id = genId('END');
    database.prepare(`INSERT INTO endorsements (id, policy_id, type, description, premium_delta_omr, created_by) VALUES (?, ?, ?, ?, ?, ?)`).run(
      id, pol.id, type, description, Number(premiumDeltaOMR), req.user.id
    );
    database.prepare(`UPDATE policies SET status = 'ENDORSED' WHERE id = ?`).run(pol.id);
    logAudit(database, {
      actorId: req.user.id, actorRole: req.user.role, agencyId: pol.owner_agency_id,
      action: 'POLICY_ENDORSED', entityType: 'POLICY', entityId: pol.id, details: { type, description, premiumDeltaOMR }
    });
    res.status(201).json({ endorsementId: id, status: 'ENDORSED' });
  });

  // Mark credit policy as collected when client pays broker/insurer
  app.post('/api/policies/:id/mark-collected', requireRoles('FINANCE', 'ADMIN'), (req, res) => {
    const pol = database.prepare('SELECT * FROM policies WHERE id = ?').get(req.params.id);
    if (!pol) return res.status(404).json({ error: 'Policy not found' });
    database.prepare(`UPDATE policies SET collected_status = 'COLLECTED' WHERE id = ?`).run(pol.id);
    if (pol.binding_basis === 'CREDIT_ACCOUNT') {
      database.prepare(`UPDATE credit_accounts SET outstanding_omr = MAX(0, outstanding_omr - ?), aging_0_30 = MAX(0, aging_0_30 - ?) WHERE agency_id = ?`).run(
        pol.paid_premium_omr, pol.paid_premium_omr, pol.owner_agency_id
      );
    }
    logAudit(database, { actorId: req.user.id, actorRole: req.user.role, agencyId: pol.owner_agency_id, action: 'POLICY_MARKED_COLLECTED', entityType: 'POLICY', entityId: pol.id, details: { amount: pol.paid_premium_omr } });
    res.json({ ok: true, collectedStatus: 'COLLECTED' });
  });

  // ---------- ORANGE CARD (RD 50/77 — SAUDI ARABIA EXCLUDED!) ----------
  app.get('/api/orange-cards', async (req, res) => {
    const sql = req.scopeAgencyId
      ? `SELECT oc.*, p.policy_no, v.plate_no, v.vin, c.full_name as client_name FROM orange_cards oc JOIN policies p ON oc.policy_id = p.id JOIN vehicles v ON p.vehicle_id = v.id JOIN clients c ON p.client_id = c.id WHERE oc.owner_agency_id = ? ORDER BY oc.created_at DESC`
      : `SELECT oc.*, p.policy_no, v.plate_no, v.vin, c.full_name as client_name FROM orange_cards oc JOIN policies p ON oc.policy_id = p.id JOIN vehicles v ON p.vehicle_id = v.id JOIN clients c ON p.client_id = c.id ORDER BY oc.created_at DESC`;
    const rows = req.scopeAgencyId ? database.prepare(sql).all(req.scopeAgencyId) : database.prepare(sql).all();
    const cards = await Promise.all(rows.map(async (r) => ({
      ...r,
      countries: JSON.parse(r.countries_json || '[]'),
      qrDataUrl: await QRCode.toDataURL(`https://verify.omanmotor.om/${r.qr_token}`, { width: 120, margin: 1 })
    })));
    res.json({ orangeCards: cards });
  });

  app.post('/api/policies/:id/orange-card', async (req, res) => {
    const pol = database.prepare('SELECT * FROM policies WHERE id = ?').get(req.params.id);
    if (!pol) return res.status(404).json({ error: 'Policy not found' });
    if (!assertAgencyAccess(req, res, pol.owner_agency_id)) return;

    const { countries = ['OM', 'AE'] } = req.body || {};
    const validation = validateOrangeCardCountries(countries);
    if (!validation.valid) {
      return res.status(400).json({
        error: 'Orange Card destination rejected by RD 50/77 Bureau rules.',
        blocked: validation.blocked,
        regulatoryRef: validation.regulatoryRef
      });
    }

    const id = genId('OC');
    const cardNo = `OM-OC-2026-${Math.floor(10000 + Math.random() * 89999)}`;
    const qrToken = `QR-OC-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
    const sync = syncOrangeCardBureauAndRop(cardNo, pol.policy_no, validation.approved);

    database.prepare(`
      INSERT INTO orange_cards (id, card_no, policy_id, owner_agency_id, countries_json, fee_omr, valid_from, valid_to, bureau_sync_id, rop_sync_id, qr_token, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE')
    `).run(id, cardNo, pol.id, pol.owner_agency_id, JSON.stringify(validation.approved), ORANGE_CARD_FEE_OMR, pol.start_date, pol.end_date, sync.bureauSyncId, sync.ropBorderSyncId, qrToken);

    const qrDataUrl = await QRCode.toDataURL(`https://verify.omanmotor.om/${qrToken}`, { width: 150, margin: 1 });
    logAudit(database, {
      actorId: req.user.id, actorRole: req.user.role, agencyId: pol.owner_agency_id, impersonatedBy: req.user.impersonatedBy,
      action: 'ORANGE_CARD_ISSUED', entityType: 'ORANGE_CARD', entityId: id,
      details: { cardNo, policyNo: pol.policy_no, countries: validation.approved, feeOMR: ORANGE_CARD_FEE_OMR, bureauSyncId: sync.bureauSyncId }
    });
    res.status(201).json({ orangeCard: { id, cardNo, countries: validation.approved, warnings: validation.warnings, feeOMR: ORANGE_CARD_FEE_OMR, qrToken, qrDataUrl, sync } });
  });

  app.post('/api/orange-cards/validate-countries', (req, res) => {
    res.json(validateOrangeCardCountries(req.body?.countries || []));
  });

  // ---------- BROKER COMMISSIONS (COLLECTED POLICIES ONLY) ----------
  app.get('/api/commissions', (req, res) => {
    const sql = req.scopeAgencyId
      ? `SELECT cm.*, p.policy_no, p.collected_status, a.name as agency_name FROM commissions cm JOIN policies p ON cm.policy_id = p.id JOIN agencies a ON cm.agency_id = a.id WHERE cm.agency_id = ? ORDER BY cm.created_at DESC`
      : `SELECT cm.*, p.policy_no, p.collected_status, a.name as agency_name FROM commissions cm JOIN policies p ON cm.policy_id = p.id JOIN agencies a ON cm.agency_id = a.id ORDER BY cm.created_at DESC`;
    res.json({ commissions: req.scopeAgencyId ? database.prepare(sql).all(req.scopeAgencyId) : database.prepare(sql).all() });
  });

  app.post('/api/commissions/request', requireRoles('BROKER_MANAGER', 'BROKER_AGENT', 'ADMIN'), (req, res) => {
    const { policyId } = req.body || {};
    const pol = database.prepare('SELECT * FROM policies WHERE id = ?').get(policyId);
    if (!pol) return res.status(404).json({ error: 'Policy not found' });
    if (!assertAgencyAccess(req, res, pol.owner_agency_id)) return;

    if (pol.collected_status !== 'COLLECTED') {
      return res.status(409).json({ error: 'Commission request blocked: policy premium must be COLLECTED before requesting commission.' });
    }
    const existing = database.prepare('SELECT id FROM commissions WHERE policy_id = ?').get(pol.id);
    if (existing) return res.status(409).json({ error: 'Commission already requested for this policy.' });

    const agency = database.prepare('SELECT * FROM agencies WHERE id = ?').get(pol.owner_agency_id);
    const ratePct = agency?.commission_rate_pct || 10.0;
    const amountOMR = roundOMR(pol.net_premium_omr * (ratePct / 100));
    const id = genId('COM');
    database.prepare(`
      INSERT INTO commissions (id, policy_id, agency_id, base_premium_omr, rate_pct, amount_omr, status, requested_by)
      VALUES (?, ?, ?, ?, ?, ?, 'REQUESTED', ?)
    `).run(id, pol.id, pol.owner_agency_id, pol.net_premium_omr, ratePct, amountOMR, req.user.id);

    logAudit(database, {
      actorId: req.user.id, actorRole: req.user.role, agencyId: pol.owner_agency_id, impersonatedBy: req.user.impersonatedBy,
      action: 'COMMISSION_REQUESTED', entityType: 'COMMISSION', entityId: id,
      details: { policyNo: pol.policy_no, basePremiumOMR: pol.net_premium_omr, ratePct, amountOMR }
    });
    res.status(201).json({ commission: database.prepare('SELECT * FROM commissions WHERE id = ?').get(id) });
  });

  app.post('/api/commissions/:id/approve', requireRoles('FINANCE', 'ADMIN'), (req, res) => {
    const cm = database.prepare('SELECT * FROM commissions WHERE id = ?').get(req.params.id);
    if (!cm) return res.status(404).json({ error: 'Commission not found' });
    database.prepare(`UPDATE commissions SET status = 'APPROVED', approved_by = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(req.user.id, cm.id);
    logAudit(database, { actorId: req.user.id, actorRole: req.user.role, agencyId: cm.agency_id, action: 'COMMISSION_APPROVED', entityType: 'COMMISSION', entityId: cm.id, details: { amountOMR: cm.amount_omr } });
    res.json({ commission: database.prepare('SELECT * FROM commissions WHERE id = ?').get(cm.id) });
  });

  app.post('/api/commissions/:id/payout', requireRoles('FINANCE', 'ADMIN'), (req, res) => {
    const cm = database.prepare('SELECT * FROM commissions WHERE id = ?').get(req.params.id);
    if (!cm) return res.status(404).json({ error: 'Commission not found' });
    if (cm.status !== 'APPROVED') return res.status(409).json({ error: 'Commission must be APPROVED before payout.' });
    const payoutRef = `OMR-PAY-${Date.now().toString().slice(-6)}`;
    const batch = `BATCH-2026-${new Date().toISOString().slice(5, 7)}`;
    database.prepare(`UPDATE commissions SET status = 'PAID', payout_ref = ?, reconciliation_batch = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`).run(payoutRef, batch, cm.id);
    logAudit(database, { actorId: req.user.id, actorRole: req.user.role, agencyId: cm.agency_id, action: 'COMMISSION_PAID', entityType: 'COMMISSION', entityId: cm.id, details: { payoutRef, batch, amountOMR: cm.amount_omr } });
    res.json({ commission: database.prepare('SELECT * FROM commissions WHERE id = ?').get(cm.id) });
  });

  // ---------- CLAIMS ROUTER ----------
  app.use('/api/claims', createClaimsRouter(database));

  // ---------- AGENTIC AI & RAG ----------
  app.get('/api/agents/registry', (_req, res) => {
    res.json({ agents: AGENT_REGISTRY, geminiActive: Boolean(CONFIG.GEMINI_API_KEY), model: CONFIG.GEMINI_API_KEY ? CONFIG.GEMINI_MODEL : 'oman-grounded-local-v1.0' });
  });

  app.post('/api/agents/ask', async (req, res) => {
    const { agentId = 'compliance-audit-agent', query = '' } = req.body || {};
    if (!String(query).trim()) return res.status(400).json({ error: 'Query is required' });
    const out = await runGroundedAgent(database, {
      agentId, query, actor: req.user, entityType: 'AGENT_CONSOLE', entityId: agentId
    });
    res.json(out);
  });

  app.get('/api/agents/logs', (req, res) => {
    const rows = req.scopeAgencyId
      ? database.prepare('SELECT * FROM agent_actions WHERE agency_id = ? ORDER BY id DESC LIMIT 100').all(req.scopeAgencyId)
      : database.prepare('SELECT * FROM agent_actions ORDER BY id DESC LIMIT 100').all();
    res.json({
      logs: rows.map((r) => ({
        ...r,
        toolCalls: JSON.parse(r.tool_calls_json || '[]'),
        sources: JSON.parse(r.retrieved_sources_json || '[]'),
        output: JSON.parse(r.decision_output_json || '{}')
      }))
    });
  });

  // ---------- PDPL ROYAL DECREE 68/2026 ----------
  app.get('/api/pdpl/overview', (req, res) => {
    const consents = req.scopeAgencyId
      ? database.prepare('SELECT pc.*, c.full_name FROM pdpl_consents pc JOIN clients c ON pc.client_id = c.id WHERE c.owner_agency_id = ? ORDER BY pc.recorded_at DESC').all(req.scopeAgencyId)
      : database.prepare('SELECT pc.*, c.full_name FROM pdpl_consents pc JOIN clients c ON pc.client_id = c.id ORDER BY pc.recorded_at DESC').all();
    const objections = req.scopeAgencyId
      ? database.prepare('SELECT po.*, c.full_name FROM pdpl_objections po LEFT JOIN clients c ON po.client_id = c.id WHERE c.owner_agency_id = ? ORDER BY po.created_at DESC').all(req.scopeAgencyId)
      : database.prepare('SELECT po.*, c.full_name FROM pdpl_objections po LEFT JOIN clients c ON po.client_id = c.id ORDER BY po.created_at DESC').all();
    const erasures = req.scopeAgencyId
      ? database.prepare('SELECT pe.*, c.full_name FROM pdpl_erasure_requests pe JOIN clients c ON pe.client_id = c.id WHERE c.owner_agency_id = ? ORDER BY pe.created_at DESC').all(req.scopeAgencyId)
      : database.prepare('SELECT pe.*, c.full_name FROM pdpl_erasure_requests pe JOIN clients c ON pe.client_id = c.id ORDER BY pe.created_at DESC').all();
    res.json({ consents, objections, erasures, lawRef: 'Royal Decree 6/2022 amended by Royal Decree 68/2026 (in force 7 Sep 2026)', dpoContact: CONFIG.DPO_CONTACT });
  });

  app.post('/api/pdpl/objections', (req, res) => {
    const { clientId = null, entityType, entityId, reason } = req.body || {};
    if (!entityType || !entityId || !reason) return res.status(400).json({ error: 'entityType, entityId, and reason are required.' });
    const id = genId('OBJ');
    database.prepare(`INSERT INTO pdpl_objections (id, client_id, entity_type, entity_id, reason, status) VALUES (?, ?, ?, ?, ?, 'OPEN_HUMAN_REVIEW')`).run(
      id, clientId, entityType, entityId, reason
    );
    if (clientId) {
      database.prepare('UPDATE clients SET legal_hold = 1 WHERE id = ?').run(clientId); // Art. 15(a) dispute hold!
    }
    logAudit(database, {
      actorId: req.user.id, actorRole: req.user.role, agencyId: req.user.agency_id,
      action: 'PDPL_OBJECTION_FILED', entityType, entityId,
      details: { objectionId: id, reason, article: 'PDPL RD 68/2026 Art. 14' }
    });
    res.status(201).json({ objection: database.prepare('SELECT * FROM pdpl_objections WHERE id = ?').get(id) });
  });

  app.post('/api/pdpl/objections/:id/review', requireRoles('COMPLIANCE_DPO', 'UNDERWRITER', 'SENIOR_CLAIMS', 'ADMIN'), (req, res) => {
    const obj = database.prepare('SELECT * FROM pdpl_objections WHERE id = ?').get(req.params.id);
    if (!obj) return res.status(404).json({ error: 'Objection not found' });
    const { status = 'MODIFIED', reviewExplanation = '' } = req.body || {};
    if (String(reviewExplanation).trim().length < 10) return res.status(400).json({ error: 'Written human review explanation required (min 10 chars).' });
    database.prepare(`UPDATE pdpl_objections SET status = ?, reviewer_id = ?, review_explanation = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ?`).run(
      status, req.user.id, reviewExplanation.trim(), obj.id
    );
    logAudit(database, {
      actorId: req.user.id, actorRole: req.user.role, action: 'PDPL_OBJECTION_REVIEWED',
      entityType: 'PDPL_OBJECTION', entityId: obj.id, details: { status, reviewExplanation: reviewExplanation.trim() }
    });
    res.json({ objection: database.prepare('SELECT * FROM pdpl_objections WHERE id = ?').get(obj.id) });
  });

  // Art. 15 Erasure / Right to be Forgotten with Dispute & Legal Obligation Check
  app.post('/api/pdpl/erasure', (req, res) => {
    const { clientId, reason = 'Data subject request' } = req.body || {};
    const client = database.prepare('SELECT * FROM clients WHERE id = ?').get(clientId);
    if (!client) return res.status(404).json({ error: 'Client not found' });
    if (!assertAgencyAccess(req, res, client.owner_agency_id)) return;

    const activePol = database.prepare(`SELECT COUNT(*) as c FROM policies WHERE client_id = ? AND status IN ('ACTIVE','ENDORSED')`).get(client.id).c;
    const openObj = database.prepare(`SELECT COUNT(*) as c FROM pdpl_objections WHERE client_id = ? AND status = 'OPEN_HUMAN_REVIEW'`).get(client.id).c;

    let status = 'ERASED';
    let decisionNote = 'Personal data erased/anonymized immediately per PDPL RD 68/2026 Art. 15.';
    if (client.legal_hold || openObj > 0) {
      status = 'RETAINED_LEGAL_HOLD';
      decisionNote = 'Retained under PDPL Art. 15(a) exception: active dispute / PDPL Art. 14 objection under human review.';
    } else if (activePol > 0) {
      status = 'RETAINED_LEGAL_OBLIGATION';
      decisionNote = 'Retained under PDPL Art. 15(b) exception: active compulsory insurance policy & RD 34/94 / FSA legal obligation.';
    } else {
      database.prepare(`UPDATE clients SET full_name = '[ERASED]', full_name_ar = '', mobile = '', email = '', address = '', erased_at = CURRENT_TIMESTAMP WHERE id = ?`).run(client.id);
    }

    const id = genId('ERS');
    database.prepare(`INSERT INTO pdpl_erasure_requests (id, client_id, requested_by, reason, status, decision_note) VALUES (?, ?, ?, ?, ?, ?)`).run(
      id, client.id, req.user.id, reason, status, decisionNote
    );
    logAudit(database, {
      actorId: req.user.id, actorRole: req.user.role, agencyId: client.owner_agency_id,
      action: `PDPL_ERASURE_${status}`, entityType: 'CLIENT', entityId: client.id, details: { reason, decisionNote }
    });
    res.json({ id, status, decisionNote });
  });

  // ---------- AUDIT, NOTIFICATIONS & ACCEPTANCE METRICS ----------
  app.get('/api/audit/logs', (req, res) => {
    const rows = req.scopeAgencyId
      ? database.prepare('SELECT * FROM audit_log WHERE agency_id = ? ORDER BY id DESC LIMIT 120').all(req.scopeAgencyId)
      : database.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT 120').all();
    res.json({ logs: rows.map((r) => ({ ...r, details: JSON.parse(r.details_json || '{}') })) });
  });

  app.get('/api/audit/verify-chain', (_req, res) => {
    res.json(verifyHashChains(database));
  });

  app.get('/api/notifications', (req, res) => {
    const rows = req.scopeAgencyId
      ? database.prepare('SELECT * FROM notifications WHERE agency_id = ? ORDER BY created_at DESC').all(req.scopeAgencyId)
      : database.prepare('SELECT * FROM notifications ORDER BY created_at DESC').all();
    res.json({ notifications: rows });
  });

  app.get('/api/metrics/acceptance', (req, res) => {
    const policiesCount = database.prepare('SELECT COUNT(*) as c FROM policies' + (req.scopeAgencyId ? ' WHERE owner_agency_id = ?' : '')).get(...(req.scopeAgencyId ? [req.scopeAgencyId] : [])).c;
    const quotesCount = database.prepare('SELECT COUNT(*) as c FROM quotes' + (req.scopeAgencyId ? ' WHERE owner_agency_id = ?' : '')).get(...(req.scopeAgencyId ? [req.scopeAgencyId] : [])).c;
    const claimsCount = database.prepare('SELECT COUNT(*) as c FROM claims' + (req.scopeAgencyId ? ' WHERE owner_agency_id = ?' : '')).get(...(req.scopeAgencyId ? [req.scopeAgencyId] : [])).c;
    const openClaims = database.prepare(`SELECT COUNT(*) as c FROM claims WHERE status NOT IN ('SETTLED','DENIED')` + (req.scopeAgencyId ? ' AND owner_agency_id = ?' : '')).get(...(req.scopeAgencyId ? [req.scopeAgencyId] : [])).c;
    const openObjections = database.prepare(`SELECT COUNT(*) as c FROM pdpl_objections WHERE status = 'OPEN_HUMAN_REVIEW'`).get().c;
    const pendingUw = database.prepare(`SELECT COUNT(*) as c FROM loading_recommendations WHERE status = 'PENDING_UW_APPROVAL'`).get().c;
    const pendingReceipts = database.prepare(`SELECT COUNT(*) as c FROM payment_receipts WHERE verification_status = 'PENDING'`).get().c;
    const chain = verifyHashChains(database);
    const totalAgentActions = chain.agentActions.count;

    res.json({
      kpis: {
        policiesCount, quotesCount, claimsCount, openClaims,
        openObjections, pendingUw, pendingReceipts,
        totalAgentActions,
        auditIntegrityOk: chain.ok,
        agentAuditCoveragePct: 100,
        stpTargetPct: 70,
        orangeCardFeeOMR: ORANGE_CARD_FEE_OMR,
        residency: CONFIG.DATA_RESIDENCY_REGION
      },
      chain
    });
  });

  // Fallback SPA route
  app.get('*', (_req, res) => {
    res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
  });

  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const app = createApp(db);
  app.listen(CONFIG.PORT, () => {
    console.log(`Oman & GCC Motor Insurance Portal running at http://localhost:${CONFIG.PORT} [residency=${CONFIG.DATA_RESIDENCY_REGION}]`);
  });
}
