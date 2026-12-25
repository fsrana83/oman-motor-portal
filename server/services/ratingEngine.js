import {
  CONFIG,
  EXCESS_MATRIX,
  LIABILITY_LIMITS,
  TOTAL_LOSS_DEP_PRIVATE,
  TOTAL_LOSS_DEP_COMMERCIAL,
  PARTIAL_LOSS_DEP,
  SHORT_PERIOD_RATES,
  ZERO_DEP_SAFETY_PARTS,
  NCD_SCALE,
  SCHEDULE_3_ADDONS,
  SCHEDULE_2_PLUS_OPTIONS,
  ORANGE_CARD_FEE_OMR,
  DAMAGE_SEVERITY
} from '../config.js';

export function roundOMR(val) {
  return Math.round((Number(val) + Number.EPSILON) * 1000) / 1000;
}

export function getNcdPercent(claimFreeYears = 0) {
  const y = Math.max(0, Math.floor(Number(claimFreeYears) || 0));
  const row = NCD_SCALE.find((r) => r.claimFreeYears === Math.min(y, 8));
  return row ? row.pct : 0;
}

export function getVehicleAgeYears(modelYear, refDate = new Date()) {
  const y = Number(modelYear) || refDate.getFullYear();
  return Math.max(1, refDate.getFullYear() - y + 1);
}

export function getPartialLossDepPercent(ageYears, schedule3Codes = [], partName = '') {
  // Ch.6 Cl. 20: under 1 year => 0% depreciation
  if (ageYears <= 1) return { pct: 0, reason: 'Vehicle age ≤ 1 year (Ch.6 Cl. 20: 0% depreciation, agency repair)' };
  // Schedule 3 #1 or #2: no depreciation on new original parts after year 1
  if (schedule3Codes.includes('S3_01') || schedule3Codes.includes('S3_02')) {
    return { pct: 0, reason: 'Schedule 3 Add-on (#1/#2): Zero depreciation on new original parts' };
  }
  // Ch.6 Cl. 15 & Appendix 1 Schedule 5: 13 safety parts zero depreciation
  const normalized = String(partName || '').toLowerCase();
  const safetyMatch = ZERO_DEP_SAFETY_PARTS.find((p) =>
    normalized.includes(p.id.replaceAll('_', ' ')) ||
    (p.id === 'glass' && (normalized.includes('windshield') || normalized.includes('glass'))) ||
    (p.id === 'tires' && (normalized.includes('wheel') || normalized.includes('tire') || normalized.includes('tyre'))) ||
    (p.id === 'airbags' && normalized.includes('airbag')) ||
    (p.id === 'seat_belts' && normalized.includes('belt'))
  );
  if (safetyMatch) {
    return { pct: 0, reason: `Schedule 5 Safety Part (${safetyMatch.en}): Mandatory 0% depreciation` };
  }
  const capped = Math.min(Math.max(1, Math.floor(ageYears)), 10);
  const row = PARTIAL_LOSS_DEP.find((r) => r.year === capped);
  return { pct: row ? row.pct : 0, reason: `Appendix 1 Schedule (3) — Year ${capped}` };
}

export function getTotalLossDep(ageYears, isCommercial = false) {
  const table = isCommercial ? TOTAL_LOSS_DEP_COMMERCIAL : TOTAL_LOSS_DEP_PRIVATE;
  const maxY = isCommercial ? 10 : 14;
  const y = Math.min(Math.max(1, Math.floor(ageYears)), maxY);
  return table.find((r) => r.year === y) || table[table.length - 1];
}

export function getShortPeriodRefund(paidPremium, activeDays) {
  const days = Math.max(1, Math.floor(Number(activeDays) || 1));
  const row = SHORT_PERIOD_RATES.find((r) => days <= r.maxDays) || { deductionPct: 100 };
  const retained = roundOMR(paidPremium * (row.deductionPct / 100));
  return { activeDays: days, deductionPct: row.deductionPct, retained, refund: roundOMR(Math.max(0, paidPremium - retained)) };
}

// Clause 11 Exact Excess Matrix
export function calculateExcess({
  vehicleCategory = 'private',
  driverAge = 30,
  isDriverListed = true,
  licenseYears = 5,
  hasZeroExcessAddon = false,
  isNoFaultRecourse = false
}) {
  if (isNoFaultRecourse) {
    return {
      excessOMR: 0,
      baseExcessOMR: 0,
      surchargeOMR: 0,
      clause: 'Chapter Six Clause 8 (No-fault direct claim recourse: excess waived & NCD preserved)',
      voidsClaim: false
    };
  }
  if (hasZeroExcessAddon) {
    return {
      excessOMR: 0,
      baseExcessOMR: 0,
      surchargeOMR: 0,
      clause: 'Schedule No. 3 Add-on #3 (No payment of excess)',
      voidsClaim: false
    };
  }
  const catKey = EXCESS_MATRIX[vehicleCategory] ? vehicleCategory : 'private';
  const row = EXCESS_MATRIX[catKey];
  const ageGe25 = Number(driverAge) >= 25;
  let cellKey;
  if (isDriverListed && ageGe25) cellKey = 'authorized_ge25';
  else if (isDriverListed && !ageGe25) cellKey = 'authorized_lt25';
  else if (!isDriverListed && ageGe25) cellKey = 'unlisted_ge25';
  else cellKey = 'unlisted_lt25';

  const baseExcessOMR = row[cellKey];
  let surchargeOMR = 0;
  let surchargeNote = null;
  if (Number(licenseYears) < 3 && row.license_lt3_surcharge > 0) {
    surchargeOMR = row.license_lt3_surcharge;
    surchargeNote = `License age < 3 years (+OMR ${surchargeOMR})`;
  } else if (Number(licenseYears) < 5 && row.license_lt5_surcharge > 0) {
    surchargeOMR = row.license_lt5_surcharge;
    surchargeNote = `License age < 5 years (+OMR ${surchargeOMR})`;
  }

  return {
    excessOMR: baseExcessOMR + surchargeOMR,
    baseExcessOMR,
    surchargeOMR,
    category: catKey,
    driverTier: cellKey,
    surchargeNote,
    voidsClaim: false, // Schedule 1 Rule: non-listed driver NEVER voids claim!
    clause: !isDriverListed
      ? 'Schedule No. 1 & Policy Schedule No. 11 (Non-listed driver does NOT void claim; Schedule 11 excess applies)'
      : 'Policy Schedule No. 11'
  };
}

// Unified Policy Schedule Item 9 Exact Premium Waterfall (a..l)
export function calculateQuotePremium(input) {
  const {
    coverType = 'COMPREHENSIVE', // COMPULSORY | COMPULSORY_PLUS | COMPREHENSIVE
    vehicleType = 'private', // private | light_commercial | rent_or_school | heavy_commercial | taxi | bus | equipment
    usage = 'Private',
    sumInsured = 8500,
    modelYear = 2024,
    seats = 5,
    driverAge = 32,
    licenseYears = 8,
    claimFreeYears = 2,
    authorizedDrivers = [],
    priorClaimsCount = 0,
    schedule2Plus = [],
    schedule3Addons = [],
    includeOrangeCard = false,
    paIndemnityLimit = 10000,
    approvedLoadingPct = 0 // MUST be human-approved by underwriter!
  } = input;

  const ageYears = getVehicleAgeYears(modelYear);
  const seatsNum = Math.max(1, Number(seats) || 5);
  const sum = Math.max(500, Number(sumInsured) || 8500);

  // Base rate by usage & cover type (OMR)
  const usageFactor = {
    Private: 1.0,
    'Light Commercial': 1.35,
    'Heavy Commercial': 2.1,
    'Rent a Car': 1.85,
    Taxi: 1.55,
    'Driving School': 1.65,
    Equipment: 2.25,
    Transport: 1.75
  }[usage] || 1.0;

  let basicPremium = 0;
  if (coverType === 'COMPULSORY' || coverType === 'COMPULSORY_PLUS') {
    basicPremium = roundOMR((vehicleType === 'heavy_commercial' ? 140 : 48) * usageFactor);
  } else {
    // Comprehensive rate: % of sum insured with floor
    const baseRate = ageYears <= 1 ? 0.024 : ageYears <= 3 ? 0.026 : ageYears <= 5 ? 0.029 : 0.034;
    basicPremium = roundOMR(Math.max(115, sum * baseRate * usageFactor));
  }

  // Item 9.b: Treatment expenses per passenger = RO 3
  const passengerTreatmentPremium = roundOMR(seatsNum * LIABILITY_LIMITS.PASSENGER_TREATMENT_PER_SEAT);

  // Item 9.c: PA addendum
  let paAddendumPremium = 0;
  if (coverType === 'COMPREHENSIVE' || schedule2Plus.includes('PA_ADDENDUM')) {
    paAddendumPremium = paIndemnityLimit === 25000 ? 28 : paIndemnityLimit === 20000 ? 22 : paIndemnityLimit === 15000 ? 17 : 12;
  }

  // Schedule 2 Plus options (when COMPULSORY_PLUS)
  let plusAddonsPremium = 0;
  if (coverType === 'COMPULSORY_PLUS') {
    for (const code of schedule2Plus) {
      if (code === 'PA_ADDENDUM') continue;
      const opt = SCHEDULE_2_PLUS_OPTIONS.find((o) => o.code === code);
      if (opt) plusAddonsPremium += opt.premium;
    }
  }

  // Item 9.d: Orange Card fee (FSA Jan 2026: OMR 1)
  const orangeCardPremium = includeOrangeCard ? ORANGE_CARD_FEE_OMR : 0;

  // Item 9.e: Schedule 3 Additional Benefits
  let schedule3Premium = 0;
  const addonLines = [];
  for (const code of schedule3Addons) {
    const def = SCHEDULE_3_ADDONS.find((a) => a.code === code);
    if (!def) continue;
    if (def.compOnly && coverType !== 'COMPREHENSIVE') continue;
    schedule3Premium += def.defaultPremium;
    addonLines.push({ code: def.code, num: def.num, en: def.en, ar: def.ar, premium: def.defaultPremium });
  }
  const additionalBenefitsPremium = roundOMR(schedule3Premium + plusAddonsPremium);

  // Item 9.f: Total Insurance Premium (a + b + c + d + e)
  const totalPremium = roundOMR(basicPremium + passengerTreatmentPremium + paAddendumPremium + orangeCardPremium + additionalBenefitsPremium);

  // Item 9.g: No Claim Discount (Appendix 3) — applied on basic premium
  const ncdPct = priorClaimsCount > 0 ? 0 : getNcdPercent(claimFreeYears);
  const ncdAmount = roundOMR(basicPremium * (ncdPct / 100));

  // Item 9.h: Authorized persons discount (5% when named drivers listed & clean)
  const hasNamedDrivers = Array.isArray(authorizedDrivers) && authorizedDrivers.length > 0;
  const authorizedPersonsDiscount = hasNamedDrivers && Number(driverAge) >= 25 ? roundOMR(basicPremium * 0.05) : 0;

  // Optional human-approved loading (never auto-applied!)
  const loadingPct = Number(approvedLoadingPct) || 0;
  const loadingAmount = roundOMR(basicPremium * (loadingPct / 100));

  // Item 9.i: Net Insurance Premium (f - g - h + approved loading)
  const netPremium = roundOMR(Math.max(25, totalPremium - ncdAmount - authorizedPersonsDiscount + loadingAmount));

  // Item 9.j: Supervision Fees (0.6% of net)
  const supervisionFee = roundOMR(netPremium * LIABILITY_LIMITS.SUPERVISION_FEE_RATE);

  // Item 9.k: Emergency Fund Fee (1.0% of net)
  const emergencyFundFee = roundOMR(netPremium * LIABILITY_LIMITS.EMERGENCY_FUND_FEE_RATE);

  // Item 9.l: Paid Premium = i + j + k
  const paidPremium = roundOMR(netPremium + supervisionFee + emergencyFundFee);

  const excessPreview = calculateExcess({
    vehicleCategory: ['light_commercial', 'rent_or_school', 'heavy_commercial'].includes(vehicleType) ? vehicleType : 'private',
    driverAge,
    isDriverListed: true,
    licenseYears,
    hasZeroExcessAddon: schedule3Addons.includes('S3_03')
  });

  return {
    currency: 'OMR',
    coverType,
    vehicleType,
    usage,
    vehicleAgeYears: ageYears,
    sumInsured: sum,
    schedule9: {
      a_basicPremium: basicPremium,
      b_passengerTreatment: passengerTreatmentPremium,
      c_paAddendum: paAddendumPremium,
      d_orangeCard: orangeCardPremium,
      e_additionalBenefits: additionalBenefitsPremium,
      f_totalPremium: totalPremium,
      g_ncdPct: ncdPct,
      g_ncdAmount: ncdAmount,
      h_authorizedPersonsDiscount: authorizedPersonsDiscount,
      approvedLoadingPct: loadingPct,
      approvedLoadingAmount: loadingAmount,
      i_netPremium: netPremium,
      j_supervisionFee: supervisionFee,
      k_emergencyFundFee: emergencyFundFee,
      l_paidPremium: paidPremium
    },
    addonLines,
    excessPreview,
    limits: LIABILITY_LIMITS,
    regulatoryRef: 'CMA/FSA Decision No. E/2015 [E/19/2016], Policy Schedule Item 9 & Clauses 11, 13; Appendix 3'
  };
}

// Explainable Premium Loading Recommendation (ALWAYS requires Underwriter approval)
export function analyzePremiumLoading({
  driverAge = 32,
  licenseYears = 8,
  priorClaimsCount = 0,
  priorClaimsTotalOMR = 0,
  usage = 'Private',
  vehicleAgeYears = 2,
  unsettledClaims = false,
  claimFreeYears = 2
}) {
  const factors = [];
  let score = 0;

  if (Number(driverAge) < 25) {
    score += 12;
    factors.push({ factor: 'Young driver (< 25 years)', impactPct: 12, direction: 'LOADING', source: 'UW Guidelines v2026.4 Sec 3.1' });
  }
  if (Number(licenseYears) < 2) {
    score += 10;
    factors.push({ factor: 'New driving license (< 2 years)', impactPct: 10, direction: 'LOADING', source: 'UW Guidelines v2026.4 Sec 3.2' });
  }
  if (Number(priorClaimsCount) >= 2) {
    const load = Math.min(25, Number(priorClaimsCount) * 8);
    score += load;
    factors.push({ factor: `High claim frequency (${priorClaimsCount} prior claims)`, impactPct: load, direction: 'LOADING', source: 'Rating Table v2026.4 F-04' });
  } else if (Number(priorClaimsCount) === 1) {
    score += 5;
    factors.push({ factor: 'Single prior at-fault claim', impactPct: 5, direction: 'LOADING', source: 'Rating Table v2026.4 F-02' });
  }
  if (Number(priorClaimsTotalOMR) > 3000) {
    score += 10;
    factors.push({ factor: `Prior loss severity (OMR ${priorClaimsTotalOMR})`, impactPct: 10, direction: 'LOADING', source: 'Actuarial Severity Table v2026.3' });
  }
  if (unsettledClaims) {
    score += 7;
    factors.push({ factor: 'Unsettled prior claim disclosed (Schedule 1)', impactPct: 7, direction: 'LOADING', source: 'Schedule 1 & UW Manual v2026.4' });
  }
  if (['Rent a Car', 'Taxi', 'Heavy Commercial'].includes(usage)) {
    score += 8;
    factors.push({ factor: `Elevated usage exposure (${usage})`, impactPct: 8, direction: 'LOADING', source: 'Rating Table v2026.4 U-03' });
  }
  if (Number(claimFreeYears) >= 3 && Number(priorClaimsCount) === 0) {
    score -= 5;
    factors.push({ factor: `Consistent claim-free loyalty (${claimFreeYears} yrs)`, impactPct: -5, direction: 'DISCOUNT', source: 'Appendix 3 & Loyalty Guide v2026.1' });
  }
  if (vehicleAgeYears >= 10) {
    score += 4;
    factors.push({ factor: 'Older vehicle profile (≥10 years)', impactPct: 4, direction: 'LOADING', source: 'Parts Availability Memo v2026.2' });
  }

  const recommendedPct = Math.max(-10, Math.min(45, score));
  const confidence = factors.length === 0 ? 0.91 : Number(Math.max(0.72, 0.93 - factors.length * 0.03).toFixed(2));

  return {
    recommendedPct,
    recommendationType: recommendedPct > 0 ? 'LOADING' : recommendedPct < 0 ? 'DISCOUNT' : 'STANDARD',
    confidence,
    autoApplied: false, // ENFORCED: NEVER auto-applied!
    requiresUnderwriterApproval: true,
    pdplObjectionEligible: true,
    pdplNotice: 'Under PDPL Royal Decree 68/2026 Art. 14, this automated recommendation is NOT applied without human underwriter approval. You may object and request human review.',
    factors
  };
}

// Repair Cost & Reserve Estimation (AI estimate vs garage estimate variance + CTL >75%)
export function estimateRepairAndReserve({
  damageZones = [],
  vehicleValueOMR = 8500,
  modelYear = 2024,
  garageEstimateOMR = null,
  schedule3Codes = [],
  isAgencyRepair = false
}) {
  const ageYears = getVehicleAgeYears(modelYear);
  const effectiveAgency = isAgencyRepair || ageYears <= 1 || schedule3Codes.includes('S3_02');
  const laborRateOMR = effectiveAgency ? 28 : 16; // per hour (Oman catalog)
  let totalParts = 0;
  let totalLabor = 0;
  let totalDepreciation = 0;
  const lineItems = [];

  for (const z of damageZones) {
    const sev = DAMAGE_SEVERITY[z.severity] || DAMAGE_SEVERITY[1];
    const partsGross = roundOMR(sev.baseCost * (effectiveAgency ? 1.35 : 1.0));
    const laborHours = Number((z.severity * 1.4).toFixed(1));
    const laborCost = roundOMR(laborHours * laborRateOMR);
    const dep = getPartialLossDepPercent(ageYears, schedule3Codes, z.zone_id || z.zoneId || '');
    const depDeduction = roundOMR(partsGross * (dep.pct / 100));

    totalParts += partsGross;
    totalLabor += laborCost;
    totalDepreciation += depDeduction;

    lineItems.push({
      view: z.view,
      zoneId: z.zone_id || z.zoneId,
      severity: sev.en,
      severityLevel: z.severity,
      partsGrossOMR: partsGross,
      laborHours,
      laborCostOMR: laborCost,
      depreciationPct: dep.pct,
      depreciationReason: dep.reason,
      depreciationDeductionOMR: depDeduction,
      netLineOMR: roundOMR(partsGross - depDeduction + laborCost)
    });
  }

  const grossEstimate = roundOMR(totalParts + totalLabor);
  const netInsurerEstimate = roundOMR(Math.max(0, grossEstimate - totalDepreciation));
  const lowRange = roundOMR(netInsurerEstimate * 0.88);
  const highRange = roundOMR(netInsurerEstimate * 1.14);
  const ctlRatio = vehicleValueOMR > 0 ? Number((grossEstimate / vehicleValueOMR).toFixed(3)) : 0;
  const isConstructiveTotalLoss = ctlRatio > CONFIG.CTL_THRESHOLD_RATIO;

  let varianceCheck = null;
  if (garageEstimateOMR !== null && garageEstimateOMR !== undefined && Number(garageEstimateOMR) > 0) {
    const gEst = Number(garageEstimateOMR);
    const diffOMR = roundOMR(gEst - grossEstimate);
    const variancePct = grossEstimate > 0 ? Number(((diffOMR / grossEstimate) * 100).toFixed(1)) : 0;
    varianceCheck = {
      garageEstimateOMR: gEst,
      aiMidEstimateOMR: grossEstimate,
      varianceOMR: diffOMR,
      variancePct,
      flagged: Math.abs(variancePct) > CONFIG.GARAGE_VARIANCE_ALERT_PCT,
      thresholdPct: CONFIG.GARAGE_VARIANCE_ALERT_PCT
    };
  }

  const recommendedReserve = isConstructiveTotalLoss
    ? roundOMR(vehicleValueOMR)
    : roundOMR(highRange + (garageEstimateOMR ? Math.max(0, Number(garageEstimateOMR) - highRange) * 0.5 : 0));

  return {
    currency: 'OMR',
    repairChannel: effectiveAgency ? 'AGENCY_REPAIR' : 'ROP_APPROVED_WORKSHOP',
    repairChannelRule: ageYears <= 1 ? 'Ch.6 Cl. 19: Vehicle <1 yr must be repaired at agency' : schedule3Codes.includes('S3_02') ? 'Schedule 3 #2: Agency repair add-on active' : 'Ch.6 Cl. 19: ROP approved workshop',
    vehicleAgeYears: ageYears,
    vehicleValueOMR,
    grossEstimateOMR: grossEstimate,
    totalPartsOMR: roundOMR(totalParts),
    totalLaborOMR: roundOMR(totalLabor),
    totalDepreciationOMR: roundOMR(totalDepreciation),
    netEstimateOMR: netInsurerEstimate,
    rangeLowOMR: lowRange,
    rangeHighOMR: highRange,
    recommendedReserveOMR: recommendedReserve,
    ctlRatio,
    ctlThresholdRatio: CONFIG.CTL_THRESHOLD_RATIO,
    isConstructiveTotalLoss,
    fsa2026CashSettlementSplit: CONFIG.FSA_2026_AMENDMENTS
      ? { enabled: true, stage1_70pct: roundOMR(netInsurerEstimate * 0.7), stage2_30pct: roundOMR(netInsurerEstimate * 0.3), rule: 'FSA Decision E/1/2026 Cl. 21(e)' }
      : { enabled: false },
    confidence: damageZones.length === 0 ? 0.5 : Number(Math.min(0.94, 0.74 + damageZones.length * 0.03).toFixed(2)),
    varianceCheck,
    keyDrivers: [
      `${damageZones.length} marked damage zone(s)`,
      effectiveAgency ? 'Agency labor rate OMR 28/hr + OEM parts' : 'Approved workshop labor rate OMR 16/hr',
      isConstructiveTotalLoss ? `EXCEEDS 75% CTL threshold (${(ctlRatio * 100).toFixed(1)}% of OMR ${vehicleValueOMR})` : `Below 75% CTL threshold (${(ctlRatio * 100).toFixed(1)}%)`
    ],
    lineItems
  };
}
