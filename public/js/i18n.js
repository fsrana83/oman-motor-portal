export const I18N = {
  en: {
    brandTitle: 'Oman Motor Portal',
    brandSub: 'FSA · Orange Card · AI',
    loginTitle: 'OneTech Assured Motor Portal',
    loginSub: 'Sultanate of Oman · FSA Decision E/2015 · RD 34/94 · RD 50/77 · PDPL RD 68/2026',
    signInTitle: 'Sign In with MFA',
    demoHint: 'Demo password for all seeded personas:',
    emailLabel: 'Email',
    passwordLabel: 'Password',
    mfaLabel: 'MFA One-Time Code (6 digits)',
    signInBtn: 'Sign In Securely',
    personasTitle: 'Quick Persona Switcher',
    personasSub: 'Click any role to populate & sign in (tests RBAC, Broker Scoping, 4-Eyes Finance, SIU, & DPO):',
    navCore: 'Operations',
    navCommercial: 'Channels & Finance',
    navGov: 'AI & Compliance',
    navOverview: 'Command Overview',
    navQuote: 'New Quote & Issue',
    navPolicies: 'Policies & Orange Card',
    navClaims: 'Claims, FNOL & Damage',
    navBrokers: 'Broker & Agent Portal',
    navFinance: 'Credit & Receipt Control',
    navAgents: 'AI Agents & RAG',
    navPdpl: 'PDPL & Audit Trail',
    switchRole: 'Switch Role',
    logout: 'Sign Out',
    searchCmd: 'Command palette…',
    langSwitchBtn: 'العربية (RTL)',
    titles: {
      overview: 'Command Overview',
      quote: 'Quote, Enrichment & Policy Issuance',
      policies: 'Policies, Schedules & GCC Orange Card',
      claims: 'Claims, FNOL & Dynamic SVG Damage Marker',
      brokers: 'Broker & Agent Portal (Row-Level Scoped)',
      finance: 'Credit Basis & Payment Receipt Control',
      agents: 'Agentic AI Orchestrator & Grounded RAG',
      pdpl: 'PDPL (RD 68/2026) & Immutable Audit Trail'
    }
  },
  ar: {
    brandTitle: 'بوابة عُمان لتأمين المركبات',
    brandSub: 'هيئة الخدمات المالية · البطاقة البرتقالية',
    loginTitle: 'بوابة ون تك أشورد لتأمين المركبات',
    loginSub: 'سلطنة عُمان · قرار خ/2015 · م.س 34/94 · م.س 50/77 · حماية البيانات م.س 68/2026',
    signInTitle: 'تسجيل الدخول بالتحقق الثنائي',
    demoHint: 'كلمة المرور التجريبية لجميع الأدوار:',
    emailLabel: 'البريد الإلكتروني',
    passwordLabel: 'كلمة المرور',
    mfaLabel: 'رمز التحقق الثنائي (6 أرقام)',
    signInBtn: 'دخول آمن',
    personasTitle: 'التبديل السريع بين الأدوار',
    personasSub: 'اختر أي دور لتجربة الصلاحيات وعزل الوسطاء والاعتماد الرباعي وحماية البيانات:',
    navCore: 'العمليات الأساسية',
    navCommercial: 'الوسطاء والمالية',
    navGov: 'الذكاء الاصطناعي والامتثال',
    navOverview: 'لوحة القيادة التنفيذية',
    navQuote: 'تسعير وإصدار وثيقة',
    navPolicies: 'الوثائق والبطاقة البرتقالية',
    navClaims: 'المطالبات وتحديد الأضرار',
    navBrokers: 'بوابة الوسطاء والوكلاء',
    navFinance: 'الائتمان وإيصالات الدفع',
    navAgents: 'الوكلاء الذكيون وقاعدة المعرفة',
    navPdpl: 'حماية البيانات وسجل التدقيق',
    switchRole: 'تبديل الدور',
    logout: 'تسجيل الخروج',
    searchCmd: 'لوحة الأوامر السريعة…',
    langSwitchBtn: 'English (LTR)',
    titles: {
      overview: 'لوحة القيادة التنفيذية',
      quote: 'التسعير وإثراء البيانات وإصدار الوثيقة',
      policies: 'الوثائق والجداول والبطاقة البرتقالية',
      claims: 'المطالبات والبلاغ الأولي ومخطط الأضرار التفاعلي',
      brokers: 'بوابة الوسطاء والوكلاء (عزل كامل للعملاء)',
      finance: 'إصدار بالائتمان والتحقق من إيصالات الدفع',
      agents: 'منظومة الوكلاء الذكيين والاستدلال الموثق',
      pdpl: 'حماية البيانات الشخصية (م.س 68/2026) والتدقيق'
    }
  }
};

export function applyLanguage(lang) {
  const isAr = lang === 'ar';
  document.documentElement.lang = lang;
  document.documentElement.dir = isAr ? 'rtl' : 'ltr';
  const dict = I18N[lang] || I18N.en;
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.dataset.i18n;
    if (dict[key]) el.textContent = dict[key];
  });
  const toggleBtn = document.getElementById('btn-lang-toggle');
  if (toggleBtn) toggleBtn.textContent = dict.langSwitchBtn;
  const loginToggle = document.getElementById('login-lang-toggle');
  if (loginToggle) loginToggle.textContent = dict.langSwitchBtn;
}
