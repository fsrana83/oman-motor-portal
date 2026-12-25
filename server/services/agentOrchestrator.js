import crypto from 'node:crypto';
import { CONFIG, DAMAGE_VIEWS } from '../config.js';
import { retrieveGroundedSources } from './ragEngine.js';
import { logAgentAction, redactPII } from './audit.js';

export const AGENT_REGISTRY = [
  {
    id: 'intake-agent',
    name: 'Intake & Enrichment Agent',
    nameAr: 'وكيل الإدخال وإثراء البيانات',
    autonomy: 'L2',
    description: 'VIN, Civil ID/CR, driving license, and Mulkiya extraction via parallel internal + ROP lookups with manual fallback.',
    guardrails: ['Manual override always allowed', 'Confidence & source badge per field', 'No auto-reject on lookup mismatch'],
    tools: ['lookup_vin', 'lookup_identity', 'lookup_license']
  },
  {
    id: 'underwriting-rating-agent',
    name: 'Underwriting & Rating Agent',
    nameAr: 'وكيل الاكتتاب والتسعير',
    autonomy: 'L1/L2',
    description: 'Computes Schedule Item 9 premium (a–l), NCD, authorized-driver discount, and recommends covers.',
    guardrails: ['Cannot auto-apply premium loading', 'UW approval mandatory for loading > 0%', 'Cites Rating Table & E/2015'],
    tools: ['calculate_premium', 'rag_search']
  },
  {
    id: 'policy-issuance-agent',
    name: 'Policy Issuance Agent',
    nameAr: 'وكيل إصدار الوثائق والبطاقة البرتقالية',
    autonomy: 'L2',
    description: 'Generates Policy Schedule, QR token, Orange Card payload, and endorsements.',
    guardrails: ['Blocked without approved credit OR verified receipt OR 4-eyes override', 'Blocks SA on Orange Card'],
    tools: ['verify_payment_or_credit', 'generate_qr_schedule', 'issue_orange_card']
  },
  {
    id: 'fnol-agent',
    name: 'FNOL Intake Agent',
    nameAr: 'وكيل الإبلاغ الأولي عن الحادث',
    autonomy: 'L2',
    description: 'Captures accident details, structures narrative, tracks 7-item completion checklist, and routes claim.',
    guardrails: ['NO autonomous claim denial', 'Always opens human-reviewable claim file'],
    tools: ['validate_policy_active', 'create_checklist', 'rag_search']
  },
  {
    id: 'damage-marking-agent',
    name: 'Damage Marking Agent',
    nameAr: 'وكيل تحديد الأضرار التفاعلي',
    autonomy: 'L2',
    description: 'Pre-marks SVG vehicle damage zones across front/rear/left/right/top views with severity & confidence.',
    guardrails: ['Mandatory human confirmation before locking estimate', 'Highlights Schedule 5 safety parts'],
    tools: ['premark_svg_zones', 'check_safety_parts']
  },
  {
    id: 'coverage-excess-agent',
    name: 'Coverage & Excess Agent',
    nameAr: 'وكيل التحقق من التغطية والتحمل',
    autonomy: 'L2',
    description: 'Evaluates policy status, authorized driver rule, Clause 11 excess, depreciation, CTL >75%, and exclusions.',
    guardrails: ['Non-listed driver NEVER voids claim', 'Written clause citation mandatory'],
    tools: ['calculate_excess', 'check_ctl_threshold', 'rag_search']
  },
  {
    id: 'fraud-triage-agent',
    name: 'Fraud Triage Agent',
    nameAr: 'وكيل فرز مؤشرات الاحتيال',
    autonomy: 'L1',
    description: 'Scores early-claim, repeated-VIN, variance, and documentation indicators for SIU triage.',
    guardrails: ['Advisory only (L1)', 'Human investigator owns all decisions', 'Zero autonomous denial'],
    tools: ['score_fraud_indicators', 'rag_search']
  },
  {
    id: 'settlement-agent',
    name: 'Settlement & STP Agent',
    nameAr: 'وكيل التسوية والمعالجة المباشرة',
    autonomy: 'L2/L3',
    description: 'Executes STP for clean low-value claims (≤ OMR 750) or routes higher claims for dual approval.',
    guardrails: ['4-eyes approval above OMR 1,500', 'NO autonomous denial', '14-day written rejection SLA enforced'],
    tools: ['estimate_repair', 'check_stp_eligibility', 'calculate_fsa_70_30_split']
  },
  {
    id: 'premium-loading-agent',
    name: 'Premium Loading Agent',
    nameAr: 'وكيل توصيات تحميل الأقساط',
    autonomy: 'L1/L2',
    description: 'Analyzes frequency, severity, driver profile, and usage to explain recommended loading or discount.',
    guardrails: ['NEVER auto-applied', 'Underwriter approval mandatory', 'PDPL Art. 14 objection link embedded'],
    tools: ['analyze_loading_factors', 'rag_search']
  },
  {
    id: 'compliance-audit-agent',
    name: 'Compliance & Audit Agent',
    nameAr: 'وكيل الامتثال والتدقيق المستمر',
    autonomy: 'L3',
    description: 'Continuously verifies audit hash-chain, SLA breaches, Orange Card compliance, and PDPL Art. 14/15 controls.',
    guardrails: ['Immutable read/alert monitor', 'Regulatory wording always prevails over agent logic'],
    tools: ['verify_hash_chain', 'scan_sla_breaches', 'pdpl_check']
  }
];

async function callGeminiOptional(query, sources, agent) {
  if (!CONFIG.GEMINI_API_KEY) return null;
  try {
    const contextText = sources.map((s) => `[${s.docId} | ${s.version} | ${s.clause}]: ${s.excerpt}`).join('\n');
    const safeQuery = redactPII(query);
    const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${CONFIG.GEMINI_MODEL}:generateContent?key=${CONFIG.GEMINI_API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          role: 'user',
          parts: [{
            text: `You are ${agent.name} (${agent.autonomy}) for an Oman FSA-regulated motor insurer. Answer strictly using the cited sources below. Cite [docId | version | clause]. Do NOT hallucinate clauses or rates. Guardrails: ${agent.guardrails.join('; ')}.\n\nSOURCES:\n${contextText}\n\nQUESTION:\n${safeQuery}`
          }]
        }]
      })
    });
    if (!resp.ok) return null;
    const data = await resp.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    return text ? { text, modelVersion: CONFIG.GEMINI_MODEL } : null;
  } catch {
    return null;
  }
}

// LangGraph-style Orchestrator: retrieve -> policy_guard -> tool_exec -> synthesize -> audit_log
export async function runGroundedAgent(db, {
  agentId = 'compliance-audit-agent',
  query,
  actor,
  entityType = 'SYSTEM',
  entityId = 'GLOBAL',
  toolResults = [],
  requiresHumanApproval = false,
  overrideOutput = null
}) {
  const agent = AGENT_REGISTRY.find((a) => a.id === agentId) || AGENT_REGISTRY[0];
  const actionId = `AG-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

  // Node 1: Retrieve grounded company-data RAG sources
  const sources = retrieveGroundedSources(query || agent.description, 4);

  // Node 2: Check guardrails (block ungrounded policy assertions or autonomous denials)
  const lowerQ = String(query || '').toLowerCase();
  const denyAttempt = lowerQ.includes('auto deny') || lowerQ.includes('autonomous denial') || lowerQ.includes('reject claim automatically');
  const guardrailStatus = denyAttempt
    ? 'BLOCKED_AUTONOMOUS_DENIAL'
    : sources.length === 0
      ? 'LOW_GROUNDING_ESCALATE'
      : 'PASSED';

  // Node 3: Execute Gemini if configured, else deterministic grounded synthesis
  let answer = '';
  let modelVersion = 'oman-grounded-local-v1.0';
  if (denyAttempt) {
    answer = 'GUARDRAIL TRIGGERED: Autonomous claim denial is strictly prohibited under portal governance, CMA/FSA Decision E/2015 Ch.6 Cl. 22 (mandatory written reasons within 14 days), and PDPL Royal Decree 68/2026 Art. 14. Route to a licensed human claims adjuster or senior claims reviewer.';
    requiresHumanApproval = true;
  } else if (overrideOutput?.summary) {
    answer = overrideOutput.summary;
  } else {
    const gemini = await callGeminiOptional(query, sources, agent);
    if (gemini) {
      answer = gemini.text;
      modelVersion = gemini.modelVersion;
    } else if (sources.length > 0) {
      const top = sources[0];
      answer = `[Grounded Answer — ${top.docId} | ${top.version} | ${top.clause}]: ${top.excerpt}`;
      if (sources.length > 1) {
        answer += `\n\nSupporting citation: [${sources[1].docId} | ${sources[1].clause}] — ${sources[1].title}.`;
      }
    } else {
      answer = 'No sufficiently grounded regulatory clause or company policy chunk matched this query. Escalating to human underwriter / compliance officer per anti-hallucination guardrail.';
      requiresHumanApproval = true;
    }
  }

  const output = {
    ...(overrideOutput || {}),
    summary: answer,
    citations: sources,
    graphTrace: ['retrieve_rag', 'evaluate_guardrails', 'execute_tools', 'synthesize_cited', 'append_immutable_audit'],
    guardrailStatus,
    requiresHumanApproval: Boolean(requiresHumanApproval || agent.autonomy === 'L1')
  };

  const confidence = overrideOutput?.confidence ?? (sources.length > 0 ? Math.min(0.96, Number((0.68 + sources.length * 0.07).toFixed(2))) : 0.42);

  // Node 4: Immutable SHA-256 hash-chained log
  const auditEntry = logAgentAction(db, {
    actionId,
    agentId: agent.id,
    autonomyLevel: agent.autonomy,
    modelVersion,
    actorId: actor?.id || 'system',
    actorRole: actor?.role || 'SYSTEM',
    agencyId: actor?.agency_id || null,
    entityType,
    entityId,
    promptSummary: query,
    toolCalls: toolResults,
    retrievedSources: sources,
    decisionOutput: output,
    confidence,
    guardrailStatus,
    requiresHumanApproval: output.requiresHumanApproval
  });

  return {
    actionId,
    agent: { id: agent.id, name: agent.name, nameAr: agent.nameAr, autonomy: agent.autonomy },
    modelVersion,
    confidence,
    auditHash: auditEntry.entryHash,
    ...output
  };
}

// Deterministic AI Pre-Marking for SVG Damage Map (L2 — always requires human confirmation!)
export function generateAiDamagePremark(accidentNarrative = '', impactSide = 'front') {
  const n = String(accidentNarrative || '').toLowerCase();
  const suggestions = [];
  if (n.includes('rear') || impactSide === 'rear') {
    suggestions.push(
      { view: 'rear', zone_id: 'rear_bumper', severity: 3, confidence: 0.91, reason: 'Rear impact narrative match' },
      { view: 'rear', zone_id: 'trunk_tailgate', severity: 2, confidence: 0.84, reason: 'Secondary tailgate compression likely' },
      { view: 'rear', zone_id: 'left_taillight', severity: 4, confidence: 0.79, reason: 'Cluster fragility on rear corner' }
    );
  } else if (n.includes('side') || n.includes('left') || impactSide === 'left') {
    suggestions.push(
      { view: 'left', zone_id: 'fl_door', severity: 3, confidence: 0.89, reason: 'Side-swipe impact on driver door' },
      { view: 'left', zone_id: 'rl_door', severity: 2, confidence: 0.82, reason: 'Adjacent panel transfer dent' },
      { view: 'left', zone_id: 'left_mirror', severity: 4, confidence: 0.77, reason: 'Side mirror detachment risk' }
    );
  } else if (n.includes('right') || impactSide === 'right') {
    suggestions.push(
      { view: 'right', zone_id: 'fr_fender', severity: 2, confidence: 0.88, reason: 'Right front corner scrape' },
      { view: 'right', zone_id: 'fr_door', severity: 2, confidence: 0.81, reason: 'Panel dent propagation' }
    );
  } else if (n.includes('hail') || n.includes('flood') || n.includes('roof') || impactSide === 'top') {
    suggestions.push(
      { view: 'top', zone_id: 'roof_panel', severity: 2, confidence: 0.90, reason: 'Top-surface hail / falling object pattern' },
      { view: 'top', zone_id: 'hood_top', severity: 2, confidence: 0.86, reason: 'Horizontal panel dent pattern' },
      { view: 'front', zone_id: 'front_windshield', severity: 3, confidence: 0.83, reason: 'Glass crack (Schedule 5: 0% depreciation)' }
    );
  } else {
    suggestions.push(
      { view: 'front', zone_id: 'front_bumper', severity: 2, confidence: 0.92, reason: 'Primary frontal collision zone' },
      { view: 'front', zone_id: 'grille', severity: 3, confidence: 0.84, reason: 'Center fascia impact' },
      { view: 'front', zone_id: 'left_headlight', severity: 4, confidence: 0.80, reason: 'Housing fracture risk' }
    );
  }
  // Filter to valid zone IDs
  return suggestions.filter((s) => DAMAGE_VIEWS[s.view]?.includes(s.zone_id));
}

// Fraud Triage Scoring (L1 Advisory Only)
export function scoreFraudIndicators({ policyStartDate, accidentDate, sameVinRecentClaims = 0, variancePct = 0, isNightTime = false, isUnlistedDriver = false, estimatedOMR = 0 }) {
  const flags = [];
  let riskScore = 0;

  if (policyStartDate && accidentDate) {
    const diffDays = (new Date(accidentDate) - new Date(policyStartDate)) / (1000 * 60 * 60 * 24);
    if (diffDays >= 0 && diffDays <= 14) {
      riskScore += 32;
      flags.push({ code: 'F-01', label: `Early claim (${Math.round(diffDays)} days after inception)`, weight: 32 });
    }
  }
  if (sameVinRecentClaims > 0) {
    riskScore += 28;
    flags.push({ code: 'F-02', label: `Repeated claim on same VIN (${sameVinRecentClaims} within 90d)`, weight: 28 });
  }
  if (Math.abs(Number(variancePct) || 0) > CONFIG.GARAGE_VARIANCE_ALERT_PCT) {
    riskScore += 22;
    flags.push({ code: 'F-03', label: `Garage vs AI estimate variance ${variancePct}% (>15%)`, weight: 22 });
  }
  if (isNightTime && Number(estimatedOMR) > 3500) {
    riskScore += 18;
    flags.push({ code: 'F-04', label: 'High-value night-time loss', weight: 18 });
  }
  if (isUnlistedDriver) {
    riskScore += 8;
    flags.push({ code: 'F-05', label: 'Unlisted driver (NOTE: NOT a void ground — Schedule 11 excess applies)', weight: 8 });
  }

  riskScore = Math.min(100, riskScore);
  const tier = riskScore >= 50 ? 'HIGH_SIU_REVIEW' : riskScore >= 25 ? 'MEDIUM_MANUAL_REVIEW' : 'LOW_CLEAN';

  return {
    riskScore,
    tier,
    flags,
    advisoryOnly: true,
    note: 'L1 Fraud Triage Agent provides advisory signals ONLY. A human SIU investigator must review and decide. No autonomous denial permitted.'
  };
}
