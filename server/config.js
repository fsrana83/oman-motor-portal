import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const CONFIG = {
  PORT: Number(process.env.PORT || 4100),
  DB_PATH: process.env.DB_PATH || path.join(__dirname, 'data', 'portal.db'),
  SESSION_SECRET: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'),
  PII_ENC_KEY: process.env.PII_ENC_KEY || '',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-2.5-flash',
  FSA_2026_AMENDMENTS: (process.env.FSA_2026_AMENDMENTS ?? 'true') !== 'false',
  DATA_RESIDENCY_REGION: process.env.DATA_RESIDENCY_REGION || 'om-muscat-1',
  STP_CLAIM_THRESHOLD_OMR: Number(process.env.STP_CLAIM_THRESHOLD_OMR || 750),
  FOUR_EYES_SETTLEMENT_OMR: Number(process.env.FOUR_EYES_SETTLEMENT_OMR || 1500),
  GARAGE_VARIANCE_ALERT_PCT: 15,
  CTL_THRESHOLD_RATIO: 0.75, // Ch.1 Def. 21: actual repair > 75% of vehicle value at accident
  CLAIM_DECISION_SLA_DAYS: 14, // Ch.6 Cl. 22: mandatory written denial within 2 weeks
  REPAIR_SLA_DAYS: 30, // Ch.6 Cl. 17
  CASH_SETTLEMENT_SLA_DAYS: 14, // Ch.6 Cl. 18
  DPO_CONTACT: 'dpo@omanmotor.om',
  CONTROLLER_NAME: 'OneTech Assured Motor Insurance Co. SAOG (FSA Licensed)'
};

// Decision E/2015 [E/19/2016] Schedule No. 11 — Exact Excess Matrix (OMR)
export const EXCESS_MATRIX = {
  private: {
    authorized_ge25: 50,
    authorized_lt25: 75,
    unlisted_ge25: 75,
    unlisted_lt25: 100,
    license_lt3_surcharge: 0,
    license_lt5_surcharge: 0
  },
  light_commercial: {
    authorized_ge25: 75,
    authorized_lt25: 100,
    unlisted_ge25: 100,
    unlisted_lt25: 150,
    license_lt3_surcharge: 50,
    license_lt5_surcharge: 25
  },
  rent_or_school: {
    authorized_ge25: 150,
    authorized_lt25: 200,
    unlisted_ge25: 150,
    unlisted_lt25: 200,
    license_lt3_surcharge: 0,
    license_lt5_surcharge: 0
  },
  heavy_commercial: {
    authorized_ge25: 500,
    authorized_lt25: 750,
    unlisted_ge25: 1000,
    unlisted_lt25: 1500,
    license_lt3_surcharge: 250,
    license_lt5_surcharge: 250
  }
};

// Clause 13 — Statutory Liability Limits (OMR)
export const LIABILITY_LIMITS = {
  SELF_REPAIR_NO_APPROVAL: 150,
  TOWING_DEFAULT: 100,
  TP_BODILY_INJURY: 'COURT_AWARD_UNLIMITED',
  TP_MATERIAL_DAMAGE: 150000,
  INSURED_FAMILY_MEDICAL_ANNUAL: 100000,
  FIRST_AID_PACDA_AMBULANCE: 400,
  PA_BASE_INDEMNITY: 10000,
  PASSENGER_TREATMENT_PER_SEAT: 3, // Policy Schedule 9.b
  SUPERVISION_FEE_RATE: 0.006, // 0.6% Policy Schedule 9.j
  EMERGENCY_FUND_FEE_RATE: 0.01 // 1.0% Policy Schedule 9.k
};

// Appendix (1) — Schedule (1) Total Loss Depreciation — Private Vehicles (Balance remaining / Total dep)
export const TOTAL_LOSS_DEP_PRIVATE = [
  { year: 1, totalDep: 15, balanceEnd: 85 },
  { year: 2, totalDep: 28, balanceEnd: 72 },
  { year: 3, totalDep: 38, balanceEnd: 62 },
  { year: 4, totalDep: 48, balanceEnd: 52 },
  { year: 5, totalDep: 53, balanceEnd: 47 },
  { year: 6, totalDep: 58, balanceEnd: 42 },
  { year: 7, totalDep: 62, balanceEnd: 38 },
  { year: 8, totalDep: 66, balanceEnd: 34 },
  { year: 9, totalDep: 69, balanceEnd: 31 },
  { year: 10, totalDep: 72, balanceEnd: 28 },
  { year: 11, totalDep: 75, balanceEnd: 25 },
  { year: 12, totalDep: 77, balanceEnd: 23 },
  { year: 13, totalDep: 80, balanceEnd: 20 },
  { year: 14, totalDep: 80, balanceEnd: 20 }
];

// Appendix (1) — Schedule (2) Total Loss Depreciation — Commercial Vehicles
export const TOTAL_LOSS_DEP_COMMERCIAL = [
  { year: 1, totalDep: 15, balanceEnd: 85 },
  { year: 2, totalDep: 28, balanceEnd: 72 },
  { year: 3, totalDep: 38, balanceEnd: 62 },
  { year: 4, totalDep: 48, balanceEnd: 52 },
  { year: 5, totalDep: 55, balanceEnd: 45 },
  { year: 6, totalDep: 62, balanceEnd: 38 },
  { year: 7, totalDep: 68, balanceEnd: 32 },
  { year: 8, totalDep: 73, balanceEnd: 27 },
  { year: 9, totalDep: 77, balanceEnd: 23 },
  { year: 10, totalDep: 80, balanceEnd: 20 }
];

// Appendix (1) — Schedule (3) Partial Loss Spare Parts Depreciation (%)
export const PARTIAL_LOSS_DEP = [
  { year: 1, pct: 0 },
  { year: 2, pct: 10 },
  { year: 3, pct: 15 },
  { year: 4, pct: 20 },
  { year: 5, pct: 25 },
  { year: 6, pct: 30 },
  { year: 7, pct: 35 },
  { year: 8, pct: 40 },
  { year: 9, pct: 45 },
  { year: 10, pct: 50 }
];

// Appendix (1) — Schedule (4) Short-period Refund Deduction Rates (%)
export const SHORT_PERIOD_RATES = [
  { maxDays: 10, deductionPct: 10 },
  { maxDays: 30, deductionPct: 20 },
  { maxDays: 60, deductionPct: 30 },
  { maxDays: 90, deductionPct: 40 },
  { maxDays: 120, deductionPct: 50 },
  { maxDays: 150, deductionPct: 60 },
  { maxDays: 180, deductionPct: 70 },
  { maxDays: 210, deductionPct: 75 },
  { maxDays: 240, deductionPct: 80 },
  { maxDays: 270, deductionPct: 85 },
  { maxDays: 366, deductionPct: 100 }
];

// Appendix (1) — Schedule (5) 13 Safety Parts with ZERO Depreciation
export const ZERO_DEP_SAFETY_PARTS = [
  { id: 'brake_master_cylinders', en: 'Brake master cylinders', ar: 'أسطوانات الفرامل الرئيسية' },
  { id: 'brake_wheel_cylinders', en: 'Brake wheel cylinders', ar: 'أسطوانات فرامل العجلات' },
  { id: 'brake_calipers', en: 'Brake calipers', ar: 'فكوك الفرامل' },
  { id: 'brake_cables', en: 'Brake cables (conduit type)', ar: 'كابلات الفرامل' },
  { id: 'brake_hoses', en: 'Brake hoses', ar: 'خراطيم الفرامل' },
  { id: 'brake_diaphragms', en: 'Brake diaphragms', ar: 'أغشية الفرامل' },
  { id: 'steering_boxes', en: 'Steering boxes', ar: 'علب التوجيه' },
  { id: 'steering_racks', en: 'Steering racks', ar: 'مسننات التوجيه' },
  { id: 'steering_ball_joints', en: 'Steering ball joints and swivels', ar: 'وصلات ومفاصل التوجيه' },
  { id: 'seat_belts', en: 'Seat belts', ar: 'أحزمة الأمان' },
  { id: 'glass', en: 'Glass', ar: 'الزجاج' },
  { id: 'tires', en: 'Tires', ar: 'الإطارات' },
  { id: 'airbags', en: 'Airbags', ar: 'الوسائد الهوائية' }
];

// Appendix (3) — No Claim Discount Scale
export const NCD_SCALE = [
  { claimFreeYears: 0, pct: 0 },
  { claimFreeYears: 1, pct: 5 },
  { claimFreeYears: 2, pct: 10 },
  { claimFreeYears: 3, pct: 15 },
  { claimFreeYears: 4, pct: 20 },
  { claimFreeYears: 5, pct: 25 },
  { claimFreeYears: 6, pct: 30 },
  { claimFreeYears: 7, pct: 35 },
  { claimFreeYears: 8, pct: 40 }
];

// Schedule No. 3 — All 12 Additional Benefits
export const SCHEDULE_3_ADDONS = [
  { code: 'S3_01', num: 1, en: 'New original parts after Year 1 (no depreciation)', ar: 'قطع غيار أصلية جديدة بعد السنة الأولى بدون استهلاك', defaultPremium: 35, compOnly: true },
  { code: 'S3_02', num: 2, en: 'Agency repair with new original parts after Year 1', ar: 'إصلاح في الوكالة بقطع أصلية جديدة بعد السنة الأولى', defaultPremium: 55, compOnly: true },
  { code: 'S3_03', num: 3, en: 'No payment of excess (Zero Deductible)', ar: 'عدم دفع مبلغ التحمل (إعفاء من التحمل)', defaultPremium: 28, compOnly: true },
  { code: 'S3_04', num: 4, en: 'Vehicle transportation / towing (no distance limit)', ar: 'نقل المركبة والسحب بدون حد للمسافة', defaultPremium: 12, compOnly: false },
  { code: 'S3_05', num: 5, en: 'Substitute vehicle throughout repair term', ar: 'مركبة بديلة طوال فترة الإصلاح', defaultPremium: 32, compOnly: true },
  { code: 'S3_06', num: 6, en: "Insured's properties outside the vehicle", ar: 'ممتلكات المؤمن له خارج المركبة', defaultPremium: 18, compOnly: true },
  { code: 'S3_07', num: 7, en: 'Consequential loss daily cash (OMR 15/day)', ar: 'تعويض نقدي للخسارة التبعية (15 ر.ع/يوم)', defaultPremium: 25, compOnly: true },
  { code: 'S3_08', num: 8, en: 'Automatic renewal where no claim exists', ar: 'تجديد تلقائي في حال عدم وجود مطالبات', defaultPremium: 0, compOnly: false },
  { code: 'S3_09', num: 9, en: 'Commercial vehicle work-site cover (excl. equipment)', ar: 'تغطية موقع العمل للمركبات التجارية (عدا المعدات)', defaultPremium: 65, compOnly: false },
  { code: 'S3_10', num: 10, en: 'Increased transportation & protection costs (OMR 300)', ar: 'زيادة تكاليف النقل والحراسة (300 ر.ع)', defaultPremium: 15, compOnly: false },
  { code: 'S3_11', num: 11, en: 'Increased PA indemnity (RO 15k / 20k / 25k)', ar: 'زيادة مبلغ تعويض الحوادث الشخصية (15/20/25 ألف ر.ع)', defaultPremium: 20, compOnly: false },
  { code: 'S3_12', num: 12, en: 'Other agreed benefits (Roadside GCC assist)', ar: 'مزايا أخرى متفق عليها (مساعدة على الطريق)', defaultPremium: 14, compOnly: false }
];

// Schedule No. 2 — Optional Compulsory Plus Add-ons
export const SCHEDULE_2_PLUS_OPTIONS = [
  { code: 'PA_ADDENDUM', en: 'Personal Accident Addendum (RO 10,000 base)', ar: 'ملحق الحوادث الشخصية (أساسي 10,000 ر.ع)', premium: 12 },
  { code: 'NATURAL_CALAMITIES', en: 'Natural calamities to vehicle body (flood/wadi/cyclone)', ar: 'الكوارث الطبيعية لهيكل المركبة (أودية/أعاصير)', premium: 24 },
  { code: 'FIRE_THEFT_ROBBERY', en: 'Fire, theft, or robbery only to vehicle body', ar: 'الحريق والسرقة والسطو لهيكل المركبة فقط', premium: 28 },
  { code: 'INTENTIONAL_TP_ACT', en: 'Intentional act by third party (only when in use)', ar: 'الفعل العمدي من الغير (أثناء الاستخدام فقط)', premium: 18 },
  { code: 'WORKSITE_CIVIL_LIAB', en: 'Civil liability during operation / at work site', ar: 'المسؤولية المدنية أثناء التشغيل أو موقع العمل', premium: 40 }
];

// Royal Decree 50/77 — Orange Card Participating Countries (CRITICAL: SAUDI ARABIA EXCLUDED!)
export const ORANGE_CARD_COUNTRIES = {
  active_gcc: [
    { code: 'OM', en: 'Oman', ar: 'سلطنة عُمان' },
    { code: 'AE', en: 'United Arab Emirates', ar: 'الإمارات العربية المتحدة' },
    { code: 'BH', en: 'Bahrain', ar: 'مملكة البحرين' },
    { code: 'QA', en: 'Qatar', ar: 'دولة قطر' },
    { code: 'KW', en: 'Kuwait', ar: 'دولة الكويت' }
  ],
  active_arab: [
    { code: 'JO', en: 'Jordan', ar: 'الأردن' },
    { code: 'EG', en: 'Egypt', ar: 'مصر' },
    { code: 'LB', en: 'Lebanon', ar: 'لبنان' },
    { code: 'TN', en: 'Tunisia', ar: 'تونس' },
    { code: 'DZ', en: 'Algeria', ar: 'الجزائر' },
    { code: 'IQ', en: 'Iraq', ar: 'العراق' },
    { code: 'LY', en: 'Libya', ar: 'ليبيا' },
    { code: 'SY', en: 'Syria', ar: 'سوريا' }
  ],
  conditional_note: [
    { code: 'YE', en: 'Yemen (listed by Omani Bureau — confirm active issuing)', ar: 'اليمن (مدرجة لدى المكتب العماني - يتطلب تأكيد)' },
    { code: 'PS', en: 'Palestine (signatory — issuing not active)', ar: 'فلسطين (موقعة - الإصدار غير مفعّل)' },
    { code: 'MA', en: 'Morocco (signatory — issuing not active)', ar: 'المغرب (موقعة - الإصدار غير مفعّل)' }
  ],
  excluded: [
    { code: 'SA', en: 'Saudi Arabia — NOT an Orange Card member. Use Manafith border TPL.', ar: 'المملكة العربية السعودية — غير مشمولة بالبطاقة البرتقالية. استخدم تأمين منافذ الحدودي.' }
  ]
};

export const ORANGE_CARD_FEE_OMR = CONFIG.FSA_2026_AMENDMENTS ? 1.0 : 2.0;

// 7 Mandatory Accident File Completion Items (Ch.1 Def. 28)
export const ACCIDENT_FILE_DOC_TYPES = [
  { code: 'EXCESS_PAYMENT', en: 'Excess payment receipt', ar: 'إيصال سداد مبلغ التحمل', faultPartyOnly: true },
  { code: 'VEHICLE_RECEIPT', en: 'Vehicle received by insurer / workshop', ar: 'استلام المركبة من قِبل المؤمّن / الورشة', faultPartyOnly: false },
  { code: 'MULKIYA_AND_LICENSE', en: 'Vehicle registration (Mulkiya) & driving license copies', ar: 'نسخ الملكية ورخصة القيادة', faultPartyOnly: false },
  { code: 'MINOR_ACCIDENT_FORM', en: 'Minor accident form (if minor accident)', ar: 'نموذج الحادث البسيط', faultPartyOnly: false },
  { code: 'ROP_TECH_INSPECTION', en: 'ROP technical inspection report', ar: 'تقرير الفحص الفني من شرطة عُمان السلطانية', faultPartyOnly: false },
  { code: 'FINANCIER_LETTER', en: 'Letter from financier / mortgagee (if financed)', ar: 'خطاب المموّل أو البنك (إن وجد)', faultPartyOnly: false },
  { code: 'ADDITIONAL_DOCUMENTS', en: 'Additional documents requested at FNOL', ar: 'مستندات إضافية طُلبت عند الإبلاغ', faultPartyOnly: false }
];

// Dynamic SVG Vehicle Damage Zones across 5 views
export const DAMAGE_VIEWS = {
  front: ['front_bumper', 'grille', 'hood', 'front_windshield', 'left_headlight', 'right_headlight', 'front_left_fender', 'front_right_fender'],
  rear: ['rear_bumper', 'trunk_tailgate', 'rear_windshield', 'left_taillight', 'right_taillight', 'rear_left_quarter', 'rear_right_quarter', 'exhaust'],
  left: ['fl_fender', 'fl_door', 'rl_door', 'rl_quarter', 'left_mirror', 'left_side_skirt', 'fl_wheel', 'rl_wheel'],
  right: ['fr_fender', 'fr_door', 'rr_door', 'rr_quarter', 'right_mirror', 'right_side_skirt', 'fr_wheel', 'rr_wheel'],
  top: ['hood_top', 'windshield_top', 'roof_panel', 'sunroof', 'rear_glass_top', 'trunk_top', 'left_roof_rail', 'right_roof_rail']
};

export const DAMAGE_SEVERITY = {
  1: { code: 'scratch', en: 'Scratch', ar: 'خدش', color: '#EAB308', baseCost: 55 },
  2: { code: 'dent', en: 'Dent', ar: 'انبعاج', color: '#F97316', baseCost: 135 },
  3: { code: 'crack', en: 'Crack', ar: 'تصدّع / شرخ', color: '#EF4444', baseCost: 240 },
  4: { code: 'broken', en: 'Broken', ar: 'كسر', color: '#DC2626', baseCost: 420 },
  5: { code: 'missing', en: 'Missing', ar: 'مفقود', color: '#7F1D1D', baseCost: 680 }
};

export const ROLES = [
  'ADMIN',
  'UNDERWRITER',
  'CLAIMS_ADJUSTER',
  'SENIOR_CLAIMS',
  'FRAUD_INVESTIGATOR',
  'FINANCE',
  'COMPLIANCE_DPO',
  'BROKER_MANAGER',
  'BROKER_AGENT'
];
