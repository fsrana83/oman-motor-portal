import { ORANGE_CARD_COUNTRIES } from '../config.js';

// Simulated external government/industry registries (ready for mTLS swap in prod)
const MOCK_ROP_VEHICLES = {
  'JTMB1RFV5ND094128': {
    vin: 'JTMB1RFV5ND094128', plateNo: '14281-RM', make: 'Toyota', model: 'RAV4', year: 2026, trim: 'Adventure AWD',
    engineNo: 'A25A-8834210', engineCC: 2487, chassisNo: 'JTMB1RFV5ND094128', color: 'Pearl White',
    registrationYear: 2026, seats: 5, weightKg: 1640, ownerName: 'Salim Rashid Al-Hinai', ownerIdNo: '10482914',
    financier: 'Bank Muscat SAOG', insuranceExpiry: '2027-01-14', marketValueOMR: 13800, vehicleType: 'private', usage: 'Private'
  },
  'KMHCT41C2PU112945': {
    vin: 'KMHCT41C2PU112945', plateNo: '88310-YA', make: 'Hyundai', model: 'Tucson', year: 2023, trim: 'Smart 2.0',
    engineNo: 'G4NA-772109', engineCC: 1999, chassisNo: 'KMHCT41C2PU112945', color: 'Titanium Gray',
    registrationYear: 2023, seats: 5, weightKg: 1510, ownerName: 'Fatma Said Al-Balushi', ownerIdNo: '10938472',
    financier: null, insuranceExpiry: '2026-12-30', marketValueOMR: 7900, vehicleType: 'private', usage: 'Private'
  },
  '1FTFW1E84NFA45012': {
    vin: '1FTFW1E84NFA45012', plateNo: '5021-BB', make: 'Ford', model: 'F-150', year: 2022, trim: 'XLT 4x4 Commercial',
    engineNo: 'V8-392140', engineCC: 3496, chassisNo: '1FTFW1E84NFA45012', color: 'Oxford White',
    registrationYear: 2022, seats: 5, weightKg: 2350, ownerName: 'Oman Desert Logistics LLC', ownerIdNo: 'CR-1290441',
    financier: 'National Bank of Oman', insuranceExpiry: '2027-02-01', marketValueOMR: 14500, vehicleType: 'light_commercial', usage: 'Light Commercial'
  },
  'WBA3A5G59GNP26082': {
    vin: 'WBA3A5G59GNP26082', plateNo: '9104-AA', make: 'BMW', model: '320i', year: 2021, trim: 'M Sport',
    engineNo: 'B48-551920', engineCC: 1998, chassisNo: 'WBA3A5G59GNP26082', color: 'Mineral Black',
    registrationYear: 2021, seats: 5, weightKg: 1525, ownerName: 'Khalid Nasser Al-Lawati', ownerIdNo: '10293847',
    financier: null, insuranceExpiry: '2027-03-20', marketValueOMR: 11200, vehicleType: 'private', usage: 'Private'
  }
};

const MOCK_ROP_IDENTITIES = {
  '10482914': {
    idNo: '10482914', firstName: 'Salim', secondName: 'Rashid', thirdName: 'Mohammed', tribe: 'Al-Hinai',
    fullNameAr: 'سالم راشد محمد الهنائي', dob: '1988-05-14', gender: 'M', mobile: '+96891234567', email: 'salim.hinai@ommail.om',
    address: 'Al Mouj Street, Villa 42', city: 'Muscat', poBox: '112', postalCode: '130',
    licenseNo: 'DL-409128', licenseType: 'Light', licenseIssueDate: '2011-03-10', licenseExpiry: '2031-03-09',
    eligibility: 'ELIGIBLE_ACTIVE', points: 0, authorizedDrivers: [
      { name: 'Maryam Ahmed Al-Hinai', age: 34, gender: 'F', relationship: 'Spouse', idNo: '10482999', licenseNo: 'DL-409988' }
    ]
  },
  '10938472': {
    idNo: '10938472', firstName: 'Fatma', secondName: 'Said', thirdName: 'Ali', tribe: 'Al-Balushi',
    fullNameAr: 'فاطمة سعيد علي البلوشي', dob: '1995-11-02', gender: 'F', mobile: '+96899887766', email: 'fatma.b@ommail.om',
    address: 'Qurum Heights, Bldg 18', city: 'Muscat', poBox: '450', postalCode: '115',
    licenseNo: 'DL-512004', licenseType: 'Light', licenseIssueDate: '2017-06-15', licenseExpiry: '2029-06-14',
    eligibility: 'ELIGIBLE_ACTIVE', points: 1, authorizedDrivers: []
  },
  '10293847': {
    idNo: '10293847', firstName: 'Khalid', secondName: 'Nasser', thirdName: 'Sulaiman', tribe: 'Al-Lawati',
    fullNameAr: 'خالد ناصر سليمان اللواتي', dob: '2003-02-20', gender: 'M', mobile: '+96895544332', email: 'khalid.l@ommail.om',
    address: 'Shatti Al Qurum, Apt 11', city: 'Muscat', poBox: '211', postalCode: '103',
    licenseNo: 'DL-884210', licenseType: 'Light', licenseIssueDate: '2024-09-01', licenseExpiry: '2028-08-31',
    eligibility: 'ELIGIBLE_ACTIVE', points: 2, authorizedDrivers: []
  },
  'CR-1290441': {
    idNo: 'CR-1290441', tradeName: 'Oman Desert Logistics LLC', firstName: 'Oman Desert', secondName: 'Logistics', thirdName: 'LLC', tribe: '',
    fullNameAr: 'شركة صحراء عمان للوجستيات ش.م.م', dob: '2015-01-01', gender: 'C', mobile: '+96824501122', email: 'fleet@odesert.om',
    address: 'Ghala Industrial Estate, Plot 78', city: 'Muscat', poBox: '980', postalCode: '133',
    licenseNo: 'DL-COM-9012', licenseType: 'Heavy', licenseIssueDate: '2016-01-01', licenseExpiry: '2030-12-31',
    eligibility: 'ELIGIBLE_CORPORATE', points: 0, authorizedDrivers: [
      { name: 'Hamad Salem Al-Kindi', age: 39, gender: 'M', relationship: 'Employee Driver', idNo: '10551234', licenseNo: 'DL-301190' },
      { name: 'Tariq Yousuf Al-Farsi', age: 23, gender: 'M', relationship: 'Employee Driver', idNo: '10998811', licenseNo: 'DL-905112' }
    ]
  }
};

function decodeVinFallback(vin) {
  const wmi = vin.slice(0, 3).toUpperCase();
  const makeMap = { JTM: 'Toyota', KMH: 'Hyundai', '1FT': 'Ford', WBA: 'BMW', JN1: 'Nissan', '5YJ': 'Tesla', SAL: 'Land Rover', WDD: 'Mercedes-Benz' };
  const yearChar = vin[9]?.toUpperCase();
  const yearMap = { L: 2020, M: 2021, N: 2022, P: 2023, R: 2024, S: 2025, T: 2026 };
  const year = yearMap[yearChar] || 2024;
  return {
    vin, make: makeMap[wmi] || 'Toyota', model: wmi === 'JN1' ? 'Patrol' : wmi === 'SAL' ? 'Defender' : 'Camry',
    year, trim: 'Standard GLX', engineCC: 2494, seats: 5, weightKg: 1580,
    marketValueOMR: Math.max(3200, 12500 - (2026 - year) * 1100),
    color: 'Silver Metallic', vehicleType: 'private', usage: 'Private'
  };
}

// Parallel VIN Lookup: Internal DB + ROP Vehicle API + VIN Decoder + Valuation Service
export async function lookupVinParallel(db, rawVin, scopeAgencyId = null) {
  const vin = String(rawVin || '').trim().toUpperCase();
  const startedAt = Date.now();

  const [internalRes, ropRes, decoderRes, valRes] = await Promise.all([
    Promise.resolve().then(() => {
      const sql = scopeAgencyId
        ? 'SELECT v.*, c.owner_agency_id, c.full_name as owner_name FROM vehicles v LEFT JOIN clients c ON v.client_id = c.id WHERE UPPER(v.vin) = ? AND c.owner_agency_id = ?'
        : 'SELECT v.*, c.owner_agency_id, c.full_name as owner_name FROM vehicles v LEFT JOIN clients c ON v.client_id = c.id WHERE UPPER(v.vin) = ?';
      const row = scopeAgencyId ? db.prepare(sql).get(vin, scopeAgencyId) : db.prepare(sql).get(vin);
      return { source: 'INTERNAL_DB', latencyMs: 4, found: !!row, data: row || null };
    }),
    new Promise((resolve) => setTimeout(() => {
      const row = MOCK_ROP_VEHICLES[vin] || null;
      resolve({ source: 'ROP_VEHICLE_API (sim)', latencyMs: 45, found: !!row, data: row });
    }, 35)),
    new Promise((resolve) => setTimeout(() => {
      const row = decodeVinFallback(vin);
      resolve({ source: 'GLOBAL_VIN_DECODER (sim)', latencyMs: 30, found: vin.length >= 11, data: row });
    }, 25)),
    new Promise((resolve) => setTimeout(() => {
      const rop = MOCK_ROP_VEHICLES[vin];
      const dec = decodeVinFallback(vin);
      resolve({ source: 'VALUATION_SVC_RD34_9BIS (sim)', latencyMs: 40, found: true, data: { marketValueOMR: rop?.marketValueOMR || dec.marketValueOMR, valuationConfidence: rop ? 0.96 : 0.82 } });
    }, 30))
  ]);

  const i = internalRes.data;
  const r = ropRes.data;
  const d = decoderRes.data;
  const v = valRes.data;

  const fields = {};
  const conflicts = [];

  const pick = (key, intVal, ropVal, decVal, confBase = 0.96) => {
    if (intVal !== undefined && intVal !== null && ropVal !== undefined && ropVal !== null && String(intVal) !== String(ropVal)) {
      conflicts.push({ field: key, internalValue: intVal, ropValue: ropVal, resolution: 'ROP authoritative — manual override audited' });
    }
    if (ropVal !== undefined && ropVal !== null) {
      fields[key] = { value: ropVal, source: 'ROP_API', confidence: 0.98 };
    } else if (intVal !== undefined && intVal !== null) {
      fields[key] = { value: intVal, source: 'INTERNAL_DB', confidence: confBase };
    } else {
      fields[key] = { value: decVal ?? null, source: 'VIN_DECODER', confidence: 0.84 };
    }
  };

  pick('vin', i?.vin, r?.vin, vin, 1.0);
  pick('plateNo', i?.plate_no, r?.plateNo, 'NEW-REG');
  pick('make', i?.make, r?.make, d?.make);
  pick('model', i?.model, r?.model, d?.model);
  pick('year', i?.year, r?.year, d?.year);
  pick('trim', i?.trim, r?.trim, d?.trim);
  pick('engineNo', i?.engine_no, r?.engineNo, `ENG-${vin.slice(-6)}`);
  pick('engineCC', i?.engine_cc, r?.engineCC, d?.engineCC);
  pick('chassisNo', i?.chassis_no, r?.chassisNo, vin);
  pick('color', i?.color, r?.color, d?.color);
  pick('registrationYear', i?.registration_year, r?.registrationYear, d?.year);
  pick('seats', i?.seats, r?.seats, d?.seats);
  pick('weightKg', i?.weight_kg, r?.weightKg, d?.weightKg);
  pick('ownerName', i?.owner_name, r?.ownerName, null);
  pick('ownerIdNo', null, r?.ownerIdNo, null);
  pick('financier', i?.financier, r?.financier, null);
  pick('insuranceExpiry', i?.rop_insurance_expiry, r?.insuranceExpiry, null);
  pick('vehicleType', i?.vehicle_type, r?.vehicleType, d?.vehicleType);
  pick('usage', i?.usage, r?.usage, d?.usage);
  fields.marketValueOMR = {
    value: r?.marketValueOMR || i?.market_value_omr || v?.marketValueOMR,
    source: r ? 'VALUATION_SVC_ROP' : 'VALUATION_SVC',
    confidence: v?.valuationConfidence || 0.82
  };

  return {
    vin,
    elapsedMs: Date.now() - startedAt,
    sources: [
      { name: internalRes.source, found: internalRes.found, latencyMs: internalRes.latencyMs },
      { name: ropRes.source, found: ropRes.found, latencyMs: ropRes.latencyMs },
      { name: decoderRes.source, found: decoderRes.found, latencyMs: decoderRes.latencyMs },
      { name: valRes.source, found: valRes.found, latencyMs: valRes.latencyMs }
    ],
    fields,
    conflicts,
    prefill: Object.fromEntries(Object.entries(fields).map(([k, val]) => [k, val.value]))
  };
}

// Parallel Identity & License Lookup (Internal Customer Master + ROP Civil ID / License API)
export async function lookupIdentityParallel(db, rawId, scopeAgencyId = null, mode = 'id') {
  const key = String(rawId || '').trim().toUpperCase();
  const startedAt = Date.now();

  const [internalRes, ropRes] = await Promise.all([
    Promise.resolve().then(() => {
      const col = mode === 'license' ? 'UPPER(license_no)' : 'UPPER(id_number)';
      const sql = scopeAgencyId
        ? `SELECT * FROM clients WHERE ${col} = ? AND owner_agency_id = ?`
        : `SELECT * FROM clients WHERE ${col} = ?`;
      const row = scopeAgencyId ? db.prepare(sql).get(key, scopeAgencyId) : db.prepare(sql).get(key);
      return { source: 'INTERNAL_CUSTOMER_MASTER', found: !!row, latencyMs: 3, data: row || null };
    }),
    new Promise((resolve) => setTimeout(() => {
      let row = MOCK_ROP_IDENTITIES[key] || null;
      if (!row && mode === 'license') {
        row = Object.values(MOCK_ROP_IDENTITIES).find((p) => p.licenseNo.toUpperCase() === key) || null;
      }
      resolve({ source: mode === 'license' ? 'ROP_LICENSE_API (sim)' : 'ROP_CIVIL_ID_API (sim)', found: !!row, latencyMs: 38, data: row });
    }, 30))
  ]);

  const i = internalRes.data;
  const r = ropRes.data;
  const conflicts = [];
  if (i && r && i.mobile && r.mobile && i.mobile !== r.mobile) {
    conflicts.push({ field: 'mobile', internalValue: i.mobile, ropValue: r.mobile, resolution: 'Review mismatch before issuance' });
  }

  const fields = {};
  const setF = (k, val, source, confidence) => {
    fields[k] = { value: val ?? null, source, confidence };
  };

  if (r || i) {
    const src = r ? 'ROP_API' : 'INTERNAL_DB';
    const conf = r ? 0.98 : 0.91;
    setF('idNo', r?.idNo || i?.id_number, src, conf);
    setF('firstName', r?.firstName || i?.full_name?.split(' ')[0], src, conf);
    setF('secondName', r?.secondName || i?.full_name?.split(' ')[1] || '', src, conf);
    setF('thirdName', r?.thirdName || i?.full_name?.split(' ')[2] || '', src, conf);
    setF('tribe', r?.tribe || i?.full_name?.split(' ').slice(3).join(' ') || '', src, conf);
    setF('fullName', r ? (r.tradeName || `${r.firstName} ${r.secondName} ${r.thirdName} ${r.tribe}`.trim()) : i?.full_name, src, conf);
    setF('fullNameAr', r?.fullNameAr || i?.full_name_ar, src, conf);
    setF('dob', r?.dob || i?.dob, src, conf);
    setF('mobile', i?.mobile || r?.mobile, i?.mobile ? 'INTERNAL_DB' : 'ROP_API', i?.mobile ? 0.95 : 0.90);
    setF('email', i?.email || r?.email, i?.email ? 'INTERNAL_DB' : 'ROP_API', 0.90);
    setF('address', r?.address || i?.address, src, conf);
    setF('city', r?.city || i?.city || 'Muscat', src, conf);
    setF('poBox', r?.poBox || '112', src, 0.88);
    setF('postalCode', r?.postalCode || '100', src, 0.88);
    setF('licenseNo', r?.licenseNo || i?.license_no, src, conf);
    setF('licenseType', r?.licenseType || i?.license_type || 'Light', src, conf);
    setF('licenseIssueDate', r?.licenseIssueDate || i?.license_issue_date || '2018-01-01', src, conf);
    setF('licenseExpiry', r?.licenseExpiry || i?.license_expiry || '2030-01-01', src, conf);
    setF('eligibility', r?.eligibility || 'ELIGIBLE_ACTIVE', src, 0.99);
    setF('authorizedDrivers', r?.authorizedDrivers || [], r ? 'ROP_API' : 'INTERNAL_DB', 0.94);
    setF('internalClientId', i?.id || null, 'INTERNAL_DB', 1.0);
  }

  return {
    query: key,
    mode,
    found: Boolean(r || i),
    elapsedMs: Date.now() - startedAt,
    sources: [
      { name: internalRes.source, found: internalRes.found, latencyMs: internalRes.latencyMs },
      { name: ropRes.source, found: ropRes.found, latencyMs: ropRes.latencyMs }
    ],
    fields,
    conflicts,
    prefill: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.value]))
  };
}

// Validate Orange Card Destination Countries (RD 50/77 — HARD BLOCK SAUDI ARABIA!)
export function validateOrangeCardCountries(countryCodes = []) {
  const normalized = [...new Set(countryCodes.map((c) => String(c).trim().toUpperCase()))];
  const validCodes = [
    ...ORANGE_CARD_COUNTRIES.active_gcc.map((c) => c.code),
    ...ORANGE_CARD_COUNTRIES.active_arab.map((c) => c.code)
  ];
  const conditionalCodes = ORANGE_CARD_COUNTRIES.conditional_note.map((c) => c.code);

  const blocked = [];
  const warnings = [];
  const approved = [];

  for (const code of normalized) {
    if (code === 'SA') {
      blocked.push({
        code: 'SA',
        reason: 'Saudi Arabia is NOT an active Orange Card member under the Tunis 1975 / RD 50/77 Unified Bureau issuing list. Travelers to Saudi Arabia must purchase separate Manafith border third-party liability insurance.'
      });
    } else if (validCodes.includes(code)) {
      approved.push(code);
    } else if (conditionalCodes.includes(code)) {
      approved.push(code);
      warnings.push({ code, reason: `${code} has conditional Bureau issuing status — confirm active coverage before border departure.` });
    } else {
      blocked.push({ code, reason: `${code} is not recognized in the Arab Unified Bureau Orange Card treaty list.` });
    }
  }

  return {
    valid: blocked.length === 0 && approved.length > 0,
    approved,
    blocked,
    warnings,
    regulatoryRef: 'Royal Decree 50/77 & Omani Unified Bureau for the Orange Card'
  };
}

export function syncOrangeCardBureauAndRop(cardNumber, policyNumber, countries) {
  return {
    bureauSyncId: `OM-OCB-${Date.now().toString().slice(-7)}`,
    bureauStatus: 'REGISTERED_ACTIVE',
    ropBorderSyncId: `ROP-OC-${cardNumber.slice(-6)}`,
    ropStatus: 'CLEARED_FOR_CROSS_BORDER_TPL',
    countries,
    scopeWarning: 'Third-party liability only. Own damage abroad requires separate geographical rider.',
    syncedAt: new Date().toISOString()
  };
}
