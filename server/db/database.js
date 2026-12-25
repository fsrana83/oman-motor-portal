import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { CONFIG, ACCIDENT_FILE_DOC_TYPES } from '../config.js';
import { logAudit } from '../services/audit.js';
import { calculateQuotePremium, analyzePremiumLoading } from '../services/ratingEngine.js';

export function hashPassword(plain) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(plain, stored) {
  const [salt, keyHex] = String(stored || '').split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(plain, salt, 64);
  const key = Buffer.from(keyHex, 'hex');
  if (derived.length !== key.length) return false;
  return crypto.timingSafeEqual(derived, key);
}

export function initDatabase(dbPath = CONFIG.DB_PATH) {
  if (dbPath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  }
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS agencies (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      name_ar TEXT,
      type TEXT NOT NULL, -- INSURER_HQ | BROKER | AGENT | CORPORATE
      license_no TEXT,
      parent_agency_id TEXT,
      commission_rate_pct REAL DEFAULT 12.0,
      status TEXT DEFAULT 'ACTIVE',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      name TEXT NOT NULL,
      name_ar TEXT,
      role TEXT NOT NULL,
      agency_id TEXT REFERENCES agencies(id),
      mfa_enabled INTEGER DEFAULT 1,
      status TEXT DEFAULT 'ACTIVE',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id),
      impersonated_by TEXT,
      impersonation_reason TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS clients (
      id TEXT PRIMARY KEY,
      owner_agency_id TEXT NOT NULL REFERENCES agencies(id),
      owner_user_id TEXT NOT NULL REFERENCES users(id),
      id_type TEXT DEFAULT 'CIVIL_ID', -- CIVIL_ID | CR
      id_number TEXT NOT NULL,
      full_name TEXT NOT NULL,
      full_name_ar TEXT,
      dob TEXT,
      mobile TEXT,
      email TEXT,
      address TEXT,
      city TEXT DEFAULT 'Muscat',
      license_no TEXT,
      license_type TEXT DEFAULT 'Light',
      license_issue_date TEXT,
      license_expiry TEXT,
      pdpl_consent_given INTEGER DEFAULT 0,
      pdpl_marketing_consent INTEGER DEFAULT 0,
      legal_hold INTEGER DEFAULT 0,
      erased_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS vehicles (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      vin TEXT NOT NULL,
      plate_no TEXT,
      make TEXT,
      model TEXT,
      year INTEGER,
      trim TEXT,
      engine_no TEXT,
      engine_cc INTEGER,
      chassis_no TEXT,
      color TEXT,
      registration_year INTEGER,
      seats INTEGER DEFAULT 5,
      weight_kg INTEGER DEFAULT 1550,
      vehicle_type TEXT DEFAULT 'private',
      usage TEXT DEFAULT 'Private',
      financier TEXT,
      market_value_omr REAL,
      rop_insurance_expiry TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS credit_accounts (
      id TEXT PRIMARY KEY,
      agency_id TEXT UNIQUE NOT NULL REFERENCES agencies(id),
      credit_limit_omr REAL NOT NULL,
      outstanding_omr REAL DEFAULT 0,
      aging_0_30 REAL DEFAULT 0,
      aging_31_60 REAL DEFAULT 0,
      aging_61_90 REAL DEFAULT 0,
      aging_90_plus REAL DEFAULT 0,
      approval_status TEXT DEFAULT 'APPROVED', -- PENDING | APPROVED | SUSPENDED
      on_hold INTEGER DEFAULT 0,
      approved_by TEXT,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS quotes (
      id TEXT PRIMARY KEY,
      quote_no TEXT UNIQUE NOT NULL,
      owner_agency_id TEXT NOT NULL REFERENCES agencies(id),
      owner_user_id TEXT NOT NULL REFERENCES users(id),
      client_id TEXT REFERENCES clients(id),
      vehicle_id TEXT REFERENCES vehicles(id),
      status TEXT DEFAULT 'DRAFT', -- DRAFT | RATED | PENDING_UW | BOUND | EXPIRED
      cover_type TEXT NOT NULL, -- COMPULSORY | COMPULSORY_PLUS | COMPREHENSIVE
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      sum_insured_omr REAL NOT NULL,
      schedule1_json TEXT NOT NULL,
      schedule2_json TEXT NOT NULL,
      schedule3_json TEXT NOT NULL,
      rating_json TEXT NOT NULL,
      loading_status TEXT DEFAULT 'NONE', -- NONE | PENDING_UW_APPROVAL | APPROVED | REJECTED
      approved_loading_pct REAL DEFAULT 0,
      paid_premium_omr REAL NOT NULL,
      include_orange_card INTEGER DEFAULT 0,
      orange_card_countries_json TEXT DEFAULT '[]',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS loading_recommendations (
      id TEXT PRIMARY KEY,
      quote_id TEXT NOT NULL REFERENCES quotes(id),
      recommended_pct REAL NOT NULL,
      recommendation_type TEXT NOT NULL,
      confidence REAL NOT NULL,
      factors_json TEXT NOT NULL,
      status TEXT DEFAULT 'PENDING_UW_APPROVAL', -- PENDING_UW_APPROVAL | APPROVED | REJECTED
      reviewed_by TEXT,
      review_note TEXT,
      applied_pct REAL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS policies (
      id TEXT PRIMARY KEY,
      policy_no TEXT UNIQUE NOT NULL,
      quote_id TEXT NOT NULL REFERENCES quotes(id),
      owner_agency_id TEXT NOT NULL REFERENCES agencies(id),
      owner_user_id TEXT NOT NULL REFERENCES users(id),
      client_id TEXT NOT NULL REFERENCES clients(id),
      vehicle_id TEXT NOT NULL REFERENCES vehicles(id),
      status TEXT DEFAULT 'ACTIVE', -- ACTIVE | ENDORSED | RENEWED | CANCELLED
      cover_type TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      sum_insured_omr REAL NOT NULL,
      paid_premium_omr REAL NOT NULL,
      net_premium_omr REAL NOT NULL,
      binding_basis TEXT NOT NULL, -- RECEIPT | CREDIT_ACCOUNT | FINANCE_OVERRIDE
      collected_status TEXT DEFAULT 'UNCOLLECTED', -- COLLECTED | UNCOLLECTED
      esigned_at TEXT,
      esig_hash TEXT,
      qr_token TEXT UNIQUE NOT NULL,
      schedule_json TEXT NOT NULL,
      rop_synced_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS endorsements (
      id TEXT PRIMARY KEY,
      policy_id TEXT NOT NULL REFERENCES policies(id),
      type TEXT NOT NULL,
      description TEXT NOT NULL,
      premium_delta_omr REAL DEFAULT 0,
      created_by TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS orange_cards (
      id TEXT PRIMARY KEY,
      card_no TEXT UNIQUE NOT NULL,
      policy_id TEXT NOT NULL REFERENCES policies(id),
      owner_agency_id TEXT NOT NULL REFERENCES agencies(id),
      countries_json TEXT NOT NULL,
      fee_omr REAL NOT NULL,
      valid_from TEXT NOT NULL,
      valid_to TEXT NOT NULL,
      bureau_sync_id TEXT,
      rop_sync_id TEXT,
      qr_token TEXT UNIQUE NOT NULL,
      status TEXT DEFAULT 'ACTIVE',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS payment_receipts (
      id TEXT PRIMARY KEY,
      receipt_no TEXT UNIQUE NOT NULL,
      quote_id TEXT REFERENCES quotes(id),
      policy_id TEXT REFERENCES policies(id),
      owner_agency_id TEXT NOT NULL REFERENCES agencies(id),
      amount_omr REAL NOT NULL,
      payment_date TEXT NOT NULL,
      payer_name TEXT NOT NULL,
      payment_method TEXT NOT NULL, -- BANK_TRANSFER | CARD_OMR | POS | CHEQUE | CASH
      attachment_name TEXT,
      verification_status TEXT DEFAULT 'PENDING', -- PENDING | VERIFIED | REJECTED
      verified_by TEXT,
      reconciled INTEGER DEFAULT 0,
      reconciled_by TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS finance_overrides (
      id TEXT PRIMARY KEY,
      quote_id TEXT NOT NULL REFERENCES quotes(id),
      owner_agency_id TEXT NOT NULL REFERENCES agencies(id),
      reason TEXT NOT NULL,
      requested_by TEXT NOT NULL,
      approved_by TEXT,
      status TEXT DEFAULT 'PENDING_SECOND_APPROVAL', -- PENDING_SECOND_APPROVAL | APPROVED | REJECTED
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      approved_at TEXT
    );

    CREATE TABLE IF NOT EXISTS commissions (
      id TEXT PRIMARY KEY,
      policy_id TEXT NOT NULL REFERENCES policies(id),
      agency_id TEXT NOT NULL REFERENCES agencies(id),
      base_premium_omr REAL NOT NULL,
      rate_pct REAL NOT NULL,
      amount_omr REAL NOT NULL,
      status TEXT DEFAULT 'REQUESTED', -- REQUESTED | APPROVED | PAID | REJECTED
      requested_by TEXT NOT NULL,
      approved_by TEXT,
      payout_ref TEXT,
      reconciliation_batch TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS claims (
      id TEXT PRIMARY KEY,
      claim_no TEXT UNIQUE NOT NULL,
      policy_id TEXT NOT NULL REFERENCES policies(id),
      owner_agency_id TEXT NOT NULL REFERENCES agencies(id),
      client_id TEXT NOT NULL REFERENCES clients(id),
      accident_date TEXT NOT NULL,
      accident_location TEXT,
      accident_narrative TEXT,
      driver_name TEXT,
      driver_age INTEGER,
      driver_license_no TEXT,
      driver_license_years INTEGER DEFAULT 5,
      is_driver_listed INTEGER DEFAULT 1,
      is_fault_party INTEGER DEFAULT 1,
      fault_share_pct INTEGER DEFAULT 100,
      rop_report_no TEXT,
      is_night_time INTEGER DEFAULT 0,
      excess_omr REAL DEFAULT 50,
      excess_note TEXT,
      vehicle_value_at_accident REAL,
      ai_estimate_low_omr REAL DEFAULT 0,
      ai_estimate_mid_omr REAL DEFAULT 0,
      ai_estimate_high_omr REAL DEFAULT 0,
      garage_estimate_omr REAL,
      variance_pct REAL,
      variance_flagged INTEGER DEFAULT 0,
      reserve_omr REAL DEFAULT 0,
      is_ctl INTEGER DEFAULT 0,
      ctl_ratio REAL DEFAULT 0,
      fraud_score INTEGER DEFAULT 0,
      fraud_tier TEXT DEFAULT 'LOW_CLEAN',
      fraud_flags_json TEXT DEFAULT '[]',
      routing_track TEXT DEFAULT 'STANDARD_REVIEW', -- STP | MANUAL_REVIEW | FRAUD_SIU | SENIOR_REVIEW
      status TEXT DEFAULT 'OPEN', -- OPEN | IN_ESTIMATION | PENDING_APPROVAL | APPROVED | SETTLED | DENIED
      denial_reason TEXT,
      decision_due_date TEXT,
      decision_by TEXT,
      second_approver TEXT,
      settlement_amount_omr REAL,
      settlement_mode TEXT,
      file_completed_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS damage_zones (
      id TEXT PRIMARY KEY,
      claim_id TEXT NOT NULL REFERENCES claims(id),
      view TEXT NOT NULL, -- front | rear | left | right | top
      zone_id TEXT NOT NULL,
      severity INTEGER NOT NULL, -- 1..5
      color TEXT NOT NULL,
      photo_ref TEXT,
      notes TEXT,
      ai_premarked INTEGER DEFAULT 0,
      confidence REAL,
      human_confirmed INTEGER DEFAULT 0,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(claim_id, view, zone_id)
    );

    CREATE TABLE IF NOT EXISTS claim_documents (
      id TEXT PRIMARY KEY,
      claim_id TEXT NOT NULL REFERENCES claims(id),
      doc_type TEXT NOT NULL,
      label_en TEXT NOT NULL,
      label_ar TEXT,
      required INTEGER DEFAULT 1,
      status TEXT DEFAULT 'PENDING', -- PENDING | SUBMITTED | VERIFIED | WAIVED
      file_ref TEXT,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(claim_id, doc_type)
    );

    CREATE TABLE IF NOT EXISTS pdpl_consents (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      purpose_code TEXT NOT NULL,
      legal_basis TEXT NOT NULL, -- ART_10_CONSENT | ART_10BIS_CONTRACT | ART_10BIS_LEGAL_OBLIGATION
      consent_given INTEGER NOT NULL,
      notice_version TEXT NOT NULL,
      controller_name TEXT NOT NULL,
      dpo_contact TEXT NOT NULL,
      recorded_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS pdpl_objections (
      id TEXT PRIMARY KEY,
      client_id TEXT REFERENCES clients(id),
      entity_type TEXT NOT NULL, -- LOADING_RECOMMENDATION | CLAIM | FRAUD_SCORE
      entity_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT DEFAULT 'OPEN_HUMAN_REVIEW', -- OPEN_HUMAN_REVIEW | UPHELD | MODIFIED | OVERTURNED
      reviewer_id TEXT,
      review_explanation TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS pdpl_erasure_requests (
      id TEXT PRIMARY KEY,
      client_id TEXT NOT NULL REFERENCES clients(id),
      requested_by TEXT NOT NULL,
      reason TEXT,
      status TEXT NOT NULL, -- ERASED | RETAINED_LEGAL_HOLD | RETAINED_LEGAL_OBLIGATION
      decision_note TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      agency_id TEXT,
      user_role TEXT,
      channel TEXT DEFAULT 'PORTAL', -- PORTAL | SMS | EMAIL | WHATSAPP
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      read INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS agent_actions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action_id TEXT UNIQUE NOT NULL,
      timestamp TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      autonomy_level TEXT NOT NULL,
      model_version TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      agency_id TEXT,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      prompt_summary TEXT,
      tool_calls_json TEXT,
      retrieved_sources_json TEXT,
      decision_output_json TEXT,
      confidence REAL,
      guardrail_status TEXT,
      requires_human_approval INTEGER DEFAULT 0,
      human_override_by TEXT,
      human_override_reason TEXT,
      prev_hash TEXT NOT NULL,
      entry_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp TEXT NOT NULL,
      actor_id TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      agency_id TEXT,
      impersonated_by TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details_json TEXT,
      data_residency TEXT,
      prev_hash TEXT NOT NULL,
      entry_hash TEXT NOT NULL
    );
  `);

  // Seed if empty
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  if (userCount === 0) seedDatabase(db);

  return db;
}

function seedDatabase(db) {
  const pw = hashPassword('Oman@2026');

  // Agencies (hierarchy for Broker & Corporate scoping)
  const insertAgency = db.prepare(`INSERT INTO agencies (id, name, name_ar, type, license_no, parent_agency_id, commission_rate_pct) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  insertAgency.run('AG-HQ', 'OneTech Assured Insurer HQ', 'ون تك أشورد للتأمين - المقر الرئيسي', 'INSURER_HQ', 'FSA-INS-011', null, 0);
  insertAgency.run('AG-MUSCAT', 'Al Muscat Brokers LLC', 'وسطاء مسقط للتأمين', 'BROKER', 'FSA-BRK-204', 'AG-HQ', 12.5);
  insertAgency.run('AG-SALALAH', 'Salalah Horizon Agents', 'وكلاء أفق صلالة للتأمين', 'AGENT', 'FSA-AGT-318', 'AG-HQ', 10.0);
  insertAgency.run('AG-FLEET', 'Oman Desert Logistics (Corp)', 'صحراء عمان للوجستيات (شركات)', 'CORPORATE', 'CR-1290441', 'AG-HQ', 0);

  // Users for all 9 roles
  const insertUser = db.prepare(`INSERT INTO users (id, email, password_hash, name, name_ar, role, agency_id) VALUES (?, ?, ?, ?, ?, ?, ?)`);
  insertUser.run('U-ADMIN', 'admin@omanmotor.om', pw, 'Nasser Al-Harthy', 'ناصر الحارثي', 'ADMIN', 'AG-HQ');
  insertUser.run('U-UW', 'underwriter@omanmotor.om', pw, 'Aisha Al-Kindi', 'عائشة الكندي', 'UNDERWRITER', 'AG-HQ');
  insertUser.run('U-CLM', 'claims@omanmotor.om', pw, 'Yousuf Al-Farsi', 'يوسف الفارسي', 'CLAIMS_ADJUSTER', 'AG-HQ');
  insertUser.run('U-SCLM', 'senior.claims@omanmotor.om', pw, 'Hamed Al-Busaidi', 'حمد البوسعيدي', 'SENIOR_CLAIMS', 'AG-HQ');
  insertUser.run('U-SIU', 'fraud@omanmotor.om', pw, 'Muna Al-Riyami', 'منى الريامي', 'FRAUD_INVESTIGATOR', 'AG-HQ');
  insertUser.run('U-FIN', 'finance@omanmotor.om', pw, 'Majid Al-Zadjali', 'ماجد الزدجالي', 'FINANCE', 'AG-HQ');
  insertUser.run('U-DPO', 'dpo@omanmotor.om', pw, 'Salma Al-Shanfari', 'سلمى الشنفري', 'COMPLIANCE_DPO', 'AG-HQ');
  insertUser.run('U-BRK1', 'broker.muscat@omanmotor.om', pw, 'Tariq Al-Lawati', 'طارق اللواتي', 'BROKER_MANAGER', 'AG-MUSCAT');
  insertUser.run('U-BRK2', 'agent.salalah@omanmotor.om', pw, 'Khalid Al-Kathiri', 'خالد الكثيري', 'BROKER_AGENT', 'AG-SALALAH');

  // Credit accounts
  const insertCred = db.prepare(`INSERT INTO credit_accounts (id, agency_id, credit_limit_omr, outstanding_omr, aging_0_30, aging_31_60, approval_status, on_hold, approved_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  insertCred.run('CRD-MUSCAT', 'AG-MUSCAT', 25000, 4200, 3200, 1000, 'APPROVED', 0, 'U-FIN');
  insertCred.run('CRD-SALALAH', 'AG-SALALAH', 8000, 7950, 1200, 6750, 'APPROVED', 1, 'U-FIN'); // On credit hold to demonstrate receipt mandatory!
  insertCred.run('CRD-FLEET', 'AG-FLEET', 50000, 11400, 11400, 0, 'APPROVED', 0, 'U-FIN');

  // Clients (strictly segregated across agencies!)
  const insertClient = db.prepare(`
    INSERT INTO clients (id, owner_agency_id, owner_user_id, id_type, id_number, full_name, full_name_ar, dob, mobile, email, address, city, license_no, license_type, license_issue_date, license_expiry, pdpl_consent_given)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertClient.run('CL-101', 'AG-MUSCAT', 'U-BRK1', 'CIVIL_ID', '10482914', 'Salim Rashid Mohammed Al-Hinai', 'سالم راشد محمد الهنائي', '1988-05-14', '+96891234567', 'salim.hinai@ommail.om', 'Al Mouj Street, Villa 42', 'Muscat', 'DL-409128', 'Light', '2011-03-10', '2031-03-09', 1);
  insertClient.run('CL-102', 'AG-SALALAH', 'U-BRK2', 'CIVIL_ID', '10938472', 'Fatma Said Ali Al-Balushi', 'فاطمة سعيد علي البلوشي', '1995-11-02', '+96899887766', 'fatma.b@ommail.om', 'Al Haffa Corniche, Bldg 18', 'Salalah', 'DL-512004', 'Light', '2017-06-15', '2029-06-14', 1);
  insertClient.run('CL-103', 'AG-HQ', 'U-ADMIN', 'CIVIL_ID', '10293847', 'Khalid Nasser Sulaiman Al-Lawati', 'خالد ناصر سليمان اللواتي', '2003-02-20', '+96895544332', 'khalid.l@ommail.om', 'Shatti Al Qurum, Apt 11', 'Muscat', 'DL-884210', 'Light', '2024-09-01', '2028-08-31', 1);
  insertClient.run('CL-104', 'AG-FLEET', 'U-ADMIN', 'CR', 'CR-1290441', 'Oman Desert Logistics LLC', 'شركة صحراء عمان للوجستيات ش.م.م', '2015-01-01', '+96824501122', 'fleet@odesert.om', 'Ghala Industrial Estate, Plot 78', 'Muscat', 'DL-COM-9012', 'Heavy', '2016-01-01', '2030-12-31', 1);

  // Vehicles
  const insertVeh = db.prepare(`
    INSERT INTO vehicles (id, client_id, vin, plate_no, make, model, year, trim, engine_no, engine_cc, chassis_no, color, registration_year, seats, weight_kg, vehicle_type, usage, financier, market_value_omr, rop_insurance_expiry)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertVeh.run('VH-101', 'CL-101', 'JTMB1RFV5ND094128', '14281-RM', 'Toyota', 'RAV4', 2026, 'Adventure AWD', 'A25A-8834210', 2487, 'JTMB1RFV5ND094128', 'Pearl White', 2026, 5, 1640, 'private', 'Private', 'Bank Muscat SAOG', 13800, '2027-01-14');
  insertVeh.run('VH-102', 'CL-102', 'KMHCT41C2PU112945', '88310-YA', 'Hyundai', 'Tucson', 2023, 'Smart 2.0', 'G4NA-772109', 1999, 'KMHCT41C2PU112945', 'Titanium Gray', 2023, 5, 1510, 'private', 'Private', null, 7900, '2026-12-30');
  insertVeh.run('VH-103', 'CL-103', 'WBA3A5G59GNP26082', '9104-AA', 'BMW', '320i', 2021, 'M Sport', 'B48-551920', 1998, 'WBA3A5G59GNP26082', 'Mineral Black', 2021, 5, 1525, 'private', 'Private', null, 11200, '2027-03-20');
  insertVeh.run('VH-104', 'CL-104', '1FTFW1E84NFA45012', '5021-BB', 'Ford', 'F-150', 2022, 'XLT 4x4', 'V8-392140', 3496, '1FTFW1E84NFA45012', 'Oxford White', 2022, 5, 2350, 'light_commercial', 'Light Commercial', 'National Bank of Oman', 14500, '2027-02-01');

  // Seed Quote + Policy 1 (Muscat Broker — COLLECTED, eligible for commission!)
  const r1 = calculateQuotePremium({
    coverType: 'COMPREHENSIVE', vehicleType: 'private', usage: 'Private', sumInsured: 13800, modelYear: 2026,
    seats: 5, driverAge: 38, licenseYears: 15, claimFreeYears: 4,
    authorizedDrivers: [{ name: 'Maryam Ahmed Al-Hinai', age: 34 }],
    schedule3Addons: ['S3_02', 'S3_05', 'S3_08'], includeOrangeCard: true
  });
  db.prepare(`
    INSERT INTO quotes (id, quote_no, owner_agency_id, owner_user_id, client_id, vehicle_id, status, cover_type, start_date, end_date, sum_insured_omr, schedule1_json, schedule2_json, schedule3_json, rating_json, paid_premium_omr, include_orange_card, orange_card_countries_json)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'QT-101', 'QT-2026-0001', 'AG-MUSCAT', 'U-BRK1', 'CL-101', 'VH-101', 'BOUND', 'COMPREHENSIVE',
    '2026-09-01', '2027-08-31', 13800,
    JSON.stringify({ name: 'Salim Rashid Mohammed Al-Hinai', idNo: '10482914', authorizedDrivers: [{ name: 'Maryam Ahmed Al-Hinai', age: 34, gender: 'F', relationship: 'Spouse', idNo: '10482999' }] }),
    JSON.stringify({ coverType: 'COMPREHENSIVE', plusOptions: [] }),
    JSON.stringify(['S3_02', 'S3_05', 'S3_08']),
    JSON.stringify(r1), r1.schedule9.l_paidPremium, 1, JSON.stringify(['OM', 'AE', 'QA'])
  );

  db.prepare(`
    INSERT INTO policies (id, policy_no, quote_id, owner_agency_id, owner_user_id, client_id, vehicle_id, status, cover_type, start_date, end_date, sum_insured_omr, paid_premium_omr, net_premium_omr, binding_basis, collected_status, esigned_at, esig_hash, qr_token, schedule_json, rop_synced_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'POL-101', 'OM-MTR-2026-10001', 'QT-101', 'AG-MUSCAT', 'U-BRK1', 'CL-101', 'VH-101', 'ACTIVE', 'COMPREHENSIVE',
    '2026-09-01', '2027-08-31', 13800, r1.schedule9.l_paidPremium, r1.schedule9.i_netPremium, 'RECEIPT', 'COLLECTED',
    '2026-09-01T08:15:00Z', 'sha256:esig-demo-10001', 'QR-POL-10001', JSON.stringify(r1), '2026-09-01T08:15:03Z'
  );

  db.prepare(`
    INSERT INTO payment_receipts (id, receipt_no, quote_id, policy_id, owner_agency_id, amount_omr, payment_date, payer_name, payment_method, attachment_name, verification_status, verified_by, reconciled, reconciled_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('RCP-101', 'OMR-RCP-2026-501', 'QT-101', 'POL-101', 'AG-MUSCAT', r1.schedule9.l_paidPremium, '2026-09-01', 'Salim Rashid Al-Hinai', 'BANK_TRANSFER', 'bank_muscat_slip_501.pdf', 'VERIFIED', 'U-FIN', 1, 'U-FIN');

  db.prepare(`
    INSERT INTO orange_cards (id, card_no, policy_id, owner_agency_id, countries_json, fee_omr, valid_from, valid_to, bureau_sync_id, rop_sync_id, qr_token, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run('OC-101', 'OM-OC-2026-88401', 'POL-101', 'AG-MUSCAT', JSON.stringify(['OM', 'AE', 'QA']), 1.0, '2026-09-01', '2027-08-31', 'OM-OCB-8840100', 'ROP-OC-88401', 'QR-OC-88401', 'ACTIVE');

  // Seed Quote + Policy 2 (Salalah Agent — for strict cross-broker isolation testing!)
  const r2 = calculateQuotePremium({
    coverType: 'COMPREHENSIVE', vehicleType: 'private', usage: 'Private', sumInsured: 7900, modelYear: 2023,
    seats: 5, driverAge: 31, licenseYears: 9, claimFreeYears: 2, schedule3Addons: ['S3_04']
  });
  db.prepare(`
    INSERT INTO quotes (id, quote_no, owner_agency_id, owner_user_id, client_id, vehicle_id, status, cover_type, start_date, end_date, sum_insured_omr, schedule1_json, schedule2_json, schedule3_json, rating_json, paid_premium_omr)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'QT-102', 'QT-2026-0002', 'AG-SALALAH', 'U-BRK2', 'CL-102', 'VH-102', 'BOUND', 'COMPREHENSIVE',
    '2026-10-15', '2027-10-14', 7900,
    JSON.stringify({ name: 'Fatma Said Ali Al-Balushi', idNo: '10938472', authorizedDrivers: [] }),
    JSON.stringify({ coverType: 'COMPREHENSIVE', plusOptions: [] }),
    JSON.stringify(['S3_04']), JSON.stringify(r2), r2.schedule9.l_paidPremium
  );
  db.prepare(`
    INSERT INTO policies (id, policy_no, quote_id, owner_agency_id, owner_user_id, client_id, vehicle_id, status, cover_type, start_date, end_date, sum_insured_omr, paid_premium_omr, net_premium_omr, binding_basis, collected_status, esigned_at, esig_hash, qr_token, schedule_json, rop_synced_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'POL-102', 'OM-MTR-2026-10002', 'QT-102', 'AG-SALALAH', 'U-BRK2', 'CL-102', 'VH-102', 'ACTIVE', 'COMPREHENSIVE',
    '2026-10-15', '2027-10-14', 7900, r2.schedule9.l_paidPremium, r2.schedule9.i_netPremium, 'CREDIT_ACCOUNT', 'UNCOLLECTED',
    '2026-10-15T10:00:00Z', 'sha256:esig-demo-10002', 'QR-POL-10002', JSON.stringify(r2), '2026-10-15T10:00:02Z'
  );

  // Seed Quote 3 (Pending UW Approval on Premium Loading — young driver!)
  const r3 = calculateQuotePremium({
    coverType: 'COMPREHENSIVE', vehicleType: 'private', usage: 'Private', sumInsured: 11200, modelYear: 2021,
    seats: 5, driverAge: 23, licenseYears: 2, claimFreeYears: 0, priorClaimsCount: 1, schedule3Addons: ['S3_01']
  });
  const loadRec = analyzePremiumLoading({ driverAge: 23, licenseYears: 2, priorClaimsCount: 1, priorClaimsTotalOMR: 1200, usage: 'Private', vehicleAgeYears: 5, claimFreeYears: 0 });
  db.prepare(`
    INSERT INTO quotes (id, quote_no, owner_agency_id, owner_user_id, client_id, vehicle_id, status, cover_type, start_date, end_date, sum_insured_omr, schedule1_json, schedule2_json, schedule3_json, rating_json, loading_status, paid_premium_omr)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'QT-103', 'QT-2026-0003', 'AG-HQ', 'U-ADMIN', 'CL-103', 'VH-103', 'PENDING_UW', 'COMPREHENSIVE',
    '2026-12-23', '2027-12-22', 11200,
    JSON.stringify({ name: 'Khalid Nasser Sulaiman Al-Lawati', idNo: '10293847', driverAge: 23, licenseYears: 2, authorizedDrivers: [] }),
    JSON.stringify({ coverType: 'COMPREHENSIVE', plusOptions: [] }),
    JSON.stringify(['S3_01']), JSON.stringify(r3), 'PENDING_UW_APPROVAL', r3.schedule9.l_paidPremium
  );
  db.prepare(`
    INSERT INTO loading_recommendations (id, quote_id, recommended_pct, recommendation_type, confidence, factors_json, status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run('LDR-103', 'QT-103', loadRec.recommendedPct, loadRec.recommendationType, loadRec.confidence, JSON.stringify(loadRec.factors), 'PENDING_UW_APPROVAL');

  // Seed a sample Claim with SVG Damage Zones & 7-item completion checklist
  const dueDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);
  db.prepare(`
    INSERT INTO claims (id, claim_no, policy_id, owner_agency_id, client_id, accident_date, accident_location, accident_narrative, driver_name, driver_age, driver_license_no, driver_license_years, is_driver_listed, is_fault_party, fault_share_pct, rop_report_no, excess_omr, excess_note, vehicle_value_at_accident, ai_estimate_low_omr, ai_estimate_mid_omr, ai_estimate_high_omr, garage_estimate_omr, variance_pct, variance_flagged, reserve_omr, routing_track, status, decision_due_date)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    'CLM-101', 'CLM-2026-00042', 'POL-101', 'AG-MUSCAT', 'CL-101', '2026-12-18', 'Sultan Qaboos Highway, Al Qurum',
    'Minor front-end collision at slow traffic junction. Bumper, grille, and left headlight impacted.',
    'Salim Rashid Al-Hinai', 38, 'DL-409128', 15, 1, 1, 100, 'ROP-2026-99104', 50,
    'Policy Schedule No. 11 (Authorized driver ≥ 25, Private)', 13800, 1062, 1207, 1376, 1520, 25.9, 1, 1448,
    'MANUAL_REVIEW', 'IN_ESTIMATION', dueDate
  );

  const insDz = db.prepare(`INSERT INTO damage_zones (id, claim_id, view, zone_id, severity, color, photo_ref, ai_premarked, confidence, human_confirmed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
  insDz.run('DZ-1', 'CLM-101', 'front', 'front_bumper', 2, '#F97316', 'photo_bumper_01.jpg', 1, 0.92, 1);
  insDz.run('DZ-2', 'CLM-101', 'front', 'grille', 3, '#EF4444', 'photo_grille_02.jpg', 1, 0.85, 1);
  insDz.run('DZ-3', 'CLM-101', 'front', 'left_headlight', 4, '#DC2626', 'photo_hl_03.jpg', 1, 0.81, 0);

  const insDoc = db.prepare(`INSERT INTO claim_documents (id, claim_id, doc_type, label_en, label_ar, required, status, file_ref) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
  for (const d of ACCIDENT_FILE_DOC_TYPES) {
    const submitted = ['MULKIYA_AND_LICENSE', 'MINOR_ACCIDENT_FORM', 'EXCESS_PAYMENT'].includes(d.code);
    insDoc.run(`DOC-101-${d.code}`, 'CLM-101', d.code, d.en, d.ar, 1, submitted ? 'SUBMITTED' : 'PENDING', submitted ? `${d.code.toLowerCase()}_101.pdf` : null);
  }

  // Seed PDPL Consents & 1 Objection
  db.prepare(`INSERT INTO pdpl_consents (id, client_id, purpose_code, legal_basis, consent_given, notice_version, controller_name, dpo_contact) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`).run(
    'CNS-1', 'CL-101', 'MOTOR_POLICY_UNDERWRITING', 'ART_10BIS_CONTRACT', 1, 'PDPL-v2026.09', CONFIG.CONTROLLER_NAME, CONFIG.DPO_CONTACT
  );
  db.prepare(`INSERT INTO pdpl_objections (id, client_id, entity_type, entity_id, reason, status) VALUES (?, ?, ?, ?, ?, ?)`).run(
    'OBJ-101', 'CL-103', 'LOADING_RECOMMENDATION', 'LDR-103', 'Requesting human underwriter review of +22% loading recommendation citing clean driving record since license issuance (PDPL Art. 14).', 'OPEN_HUMAN_REVIEW'
  );

  // Notifications
  db.prepare(`INSERT INTO notifications (id, agency_id, user_role, channel, title, body) VALUES (?, ?, ?, ?, ?, ?)`).run(
    'NTF-1', 'AG-MUSCAT', 'BROKER_MANAGER', 'PORTAL', 'Commission Eligible', 'Policy OM-MTR-2026-10001 is collected — ready to request 12.5% commission.'
  );
  db.prepare(`INSERT INTO notifications (id, agency_id, user_role, channel, title, body) VALUES (?, ?, ?, ?, ?, ?)`).run(
    'NTF-2', 'AG-SALALAH', 'BROKER_AGENT', 'PORTAL', 'Credit Hold Active', 'Salalah Horizon credit account reached 99% limit (OMR 7,950 / 8,000). Verified payment receipt mandatory before binding.'
  );
  db.prepare(`INSERT INTO notifications (id, agency_id, user_role, channel, title, body) VALUES (?, ?, ?, ?, ?, ?)`).run(
    'NTF-3', 'AG-HQ', 'COMPLIANCE_DPO', 'PORTAL', 'PDPL Art. 14 Objection Pending', 'Customer objected to automated loading recommendation LDR-103. Human review required.'
  );

  logAudit(db, {
    actorId: 'system', actorRole: 'SYSTEM', action: 'DB_SEED_INITIALIZED',
    entityType: 'SYSTEM', entityId: 'PORTAL_V1',
    details: { regulatoryBaseline: 'CMA/FSA E/2015 [E/19/2016], RD 34/94, RD 50/77, RD 68/2026', residency: CONFIG.DATA_RESIDENCY_REGION }
  });
}
