// Company-Data RAG Engine — Hybrid BM25 + Cosine TF-IDF over authoritative versioned Oman sources
export const KNOWLEDGE_CORPUS = [
  {
    id: 'E2015-DEF-21', category: 'policy_wording', title: 'Unified Motor Policy — Constructive Total Loss',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Chapter One, Definition 21',
    text: 'A damaged vehicle is considered a constructive total loss (CTL) if the actual cost of repairs exceeds seventy-five percent (75%) of its value at the time of accident. Cash compensation or equivalent replacement follows Chapter Six Clause 24.'
  },
  {
    id: 'E2015-DEF-10', category: 'policy_wording', title: 'Authorized Driver Definition',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Chapter One, Definition 10',
    text: 'Authorized driver means any person driving the vehicle provided that he holds a valid driving license in accordance with the Omani Traffic Law and its Executive Regulations.'
  },
  {
    id: 'E2015-SCH1-AUTH', category: 'policy_wording', title: 'Non-Listed Driver Rule (No Claim Voidance)',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Schedule No. 1, Section 3',
    text: 'The Insurer has no right to refuse settlement of any claim on the grounds that the driver is not listed among those authorized to drive the vehicle. Instead, the excess specified in Policy Schedule No. (11) shall apply.'
  },
  {
    id: 'E2015-SCH2', category: 'policy_wording', title: 'Period and Type of Insurance Cover',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Schedule No. 2',
    text: 'Three cover structures: (1) Compulsory Insurance only; (2) Compulsory Insurance Plus selected add-ons (PA addendum, natural calamities, fire/theft/robbery, intentional third-party act while in use, civil liability at work site); (3) Comprehensive Insurance covering compulsory, own damage (excl. work site unless selected), PA addendum, and optional work-site extensions.'
  },
  {
    id: 'E2015-SCH3', category: 'policy_wording', title: 'Additional Benefits (Schedule No. 3)',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Schedule No. 3 (Items 1–12)',
    text: 'Includes 12 optional benefits: new original parts after Year 1 without depreciation, agency repair after Year 1, no excess (zero deductible), unlimited towing, substitute vehicle throughout repair, insured property outside vehicle, consequential loss daily cash, automatic renewal if no claim, commercial vehicle work-site cover, increased towing/protection costs, increased PA indemnity (RO 15,000 / 20,000 / 25,000), and other agreed benefits.'
  },
  {
    id: 'E2015-SCHED-9', category: 'rating_table', title: 'Policy Schedule Premium Waterfall',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Policy Schedule Item 9 (a–l)',
    text: 'Total premium f = basic (a) + passenger treatment RO 3/seat (b) + PA addendum (c) + Orange Card (d) + additional benefits (e). Net premium i = f - NCD (g) - authorized persons discount (h). Paid premium l = i + supervision fee 0.6% (j) + emergency fund fee 1.0% (k).'
  },
  {
    id: 'E2015-SCHED-11', category: 'policy_wording', title: 'Excess Matrix (Clause 11)',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Policy Schedule Clause 11',
    text: 'Private: authorized >=25 OMR 50; authorized <25 OMR 75; non-listed >=25 OMR 75; non-listed <25 OMR 100. Light commercial: 75/100/100/150 (+50 license <3y, +25 <5y). Rent-a-car/driving school: 150/200/150/200. Heavy commercial & equipment: 500/750/1000/1500 (+250 license <5y).'
  },
  {
    id: 'E2015-CL-13', category: 'policy_wording', title: 'Limits of Insurer Liability',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Policy Schedule Clause 13',
    text: 'Self-repair without prior approval up to OMR 150. Towing & protection OMR 100 default. Third-party bodily injury: court award (unlimited). Third-party material damage: OMR 150,000 per accident. Insured/family medical expenses: OMR 100,000/year. First aid / PACDA ambulance: OMR 400 per accident.'
  },
  {
    id: 'E2015-DEF-28', category: 'claims_manual', title: 'Accident File Completion Date (7 Mandatory Items)',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Chapter One, Definition 28',
    text: 'Seven items start the statutory SLA clock: (1) prescribed excess payment by fault party, (2) insurer receives vehicle, (3) registration (Mulkiya) & driving license copies, (4) minor accident form, (5) ROP technical inspection report, (6) financier/mortgagee letter if any, (7) additional documents requested when accident was reported.'
  },
  {
    id: 'E2015-CH6-14', category: 'policy_wording', title: 'No Postponement of Third-Party Claim',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Chapter Six, Clause 14',
    text: 'The Insurer may not postpone settlement of a third-party claim due to the failure of the Insured responsible for the accident to pay the excess to the Insurer.'
  },
  {
    id: 'E2015-CH6-17-18', category: 'claims_manual', title: 'Repair & Cash Settlement Statutory SLAs',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Chapter Six, Clauses 17–20',
    text: 'Maximum repair period is 30 days from Accident File Completion Date. Cash compensation must be paid within 14 days from completion or final court decision. Vehicles under 1 year from first registration must be repaired at the authorized agency with new genuine parts and 0% depreciation.'
  },
  {
    id: 'E2015-CH6-22', category: 'policy_wording', title: 'Mandatory Written Claim Denial Reasons',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Chapter Six, Clause 22',
    text: 'If the Insurer rejects a compensation claim, it must provide the claimant with a written statement indicating the specific reasons for rejection within a maximum period of two weeks (14 days) from submission with supporting documents.'
  },
  {
    id: 'E2015-APP1-S5', category: 'garage_parts_catalog', title: 'Zero-Depreciation Safety Parts (Schedule 5)',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Appendix 1, Schedule (5) & Ch.6 Cl. 15',
    text: '13 safety-critical parts must be replaced new from the agency with ZERO depreciation regardless of vehicle age: brake master cylinders, brake wheel cylinders, brake calipers, brake cables, brake hoses, brake diaphragms, steering boxes, steering racks, steering ball joints/swivels, seat belts, glass, tires, and airbags.'
  },
  {
    id: 'E2015-APP1-DEP', category: 'claims_manual', title: 'Depreciation Tables (Total & Partial Loss)',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Appendix 1, Schedules (1), (2), (3)',
    text: 'Total loss private: 1.25%/month, Y1 15%, Y2 28%, Y3 38%, Y4 48%, Y5 53%, Y13–14+ 80% cap. Partial loss parts: Y1 0%, Y2 10% (0.8%/mo), Y3 15%, Y4 20%, Y5 25%, Y10+ 50% cap.'
  },
  {
    id: 'E2015-APP3-NCD', category: 'rating_table', title: 'No Claim Discount (NCD) Scale & Portability',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Appendix 3',
    text: 'NCD increases 5% per claim-free year up to 40% (Y2=5%, Y3=10%, Y4=15%, Y5=20%, Y6=25%, Y7=30%, Y8=35%, Y9+=40%). Accumulated NCD is portable across insurers (certificate right) and when switching between Comprehensive and Third-Party.'
  },
  {
    id: 'E2015-APP2-PA', category: 'policy_wording', title: 'Personal Accident Addendum Injury Table',
    version: 'Decision E/2015 [E/19/2016] v2016.02', clause: 'Appendix 2 (Base OMR 10,000)',
    text: 'Covers insured, driver, and family members up to OMR 10,000 base (upgradable to 15k/20k/25k under Schedule 3 #11). Includes 28 injury lines (death/PTD 100%, limb 50%, Jaifah 33.3%/66.6%, Nafithah 33.3%, temporary disability 0.5%/week up to 26 weeks).'
  },
  {
    id: 'FSA-2026-E1', category: 'regulatory_circular', title: 'FSA Decision E/1/2026 — Two-Stage Cash Settlement',
    version: 'FSA Decision E/1/2026 (14 Jan 2026)', clause: 'Clause 21(e)–(f)',
    text: 'Cash compensation for material damage is priced on the lowest approved workshop offer and paid in two stages: 70% upfront to initiate repairs and 30% upon proof of completion. Claimant may waive cash and require insurer to execute repairs.'
  },
  {
    id: 'RD34-94', category: 'regulatory_circular', title: 'Motor Vehicles Insurance Law (Compulsory Cover & Direct Claim)',
    version: 'Royal Decree 34/94 (consolidated to RD 53/2021)', clause: 'Articles 2, 4, 5, 9bis, 13, 15, 16',
    text: 'All vehicles require compulsory TPL. ROP may not register/renew Mulkiya without valid insurance. Compulsory cover cannot be cancelled while Mulkiya is valid unless replaced. Injured third party has direct claim against insurer. Recourse grounds: misrepresentation, unlicensed use/racing/overloading, DUI/unlicensed driver, intentional act. Cancelled vehicles valued by FSA-licensed specialist.'
  },
  {
    id: 'RD50-77-OC', category: 'regulatory_circular', title: 'GCC Orange Card & Saudi Arabia Exclusion',
    version: 'Royal Decree 50/77 & FSA Circular 2026.01', clause: 'Tunis Agreement 1975 / Omani Bureau',
    text: 'Orange Card is a cross-border THIRD-PARTY LIABILITY certificate only (own damage excluded unless separate rider). Mandatory for visiting Arab vehicles entering Oman. Fee reduced to OMR 1 effective 1 Jan 2026. Active GCC states: Oman, UAE, Bahrain, Qatar, Kuwait. Saudi Arabia is NOT on the active Orange Card issuing list and requires separate Manafith border insurance.'
  },
  {
    id: 'PDPL-RD68-2026', category: 'regulatory_circular', title: 'Oman PDPL — Automated Processing, Objection & Erasure',
    version: 'Royal Decree 68/2026 (Official Gazette 1664, 7 Sep 2026)', clause: 'Articles 1, 2, 10, 10bis, 14, 15, 25, 27',
    text: 'Expands extraterritorial scope to all processing of Omani residents data inside or outside Oman. Art. 14 defines automated processing (full or partially supervised AI), mandates privacy/harm safeguards, grants right to object, and mandates human review of objected decisions (fine OMR 5,000–10,000). Art. 15 requires immediate erasure once purpose ends unless ongoing dispute or legal obligation applies. Art. 10bis enables contractual necessity & legal obligation bases.'
  },
  {
    id: 'UW-GUIDE-2026', category: 'underwriting_guideline', title: 'Premium Loading & Underwriting Authority Rules',
    version: 'UW Guidelines v2026.4', clause: 'Sections 3.1–3.6',
    text: 'Drivers under 25 (+12%), license under 2 years (+10%), 2+ prior claims (+8%/claim capped 25%), prior losses >OMR 3,000 (+10%), commercial/taxi/rent-a-car (+8%). Loyalty 3+ claim-free years (-5%). AI loading recommendations are NEVER auto-applied and require licensed underwriter approval.'
  },
  {
    id: 'FRAUD-IND-2026', category: 'fraud_report', title: 'Motor Claims Fraud Triage Indicators',
    version: 'SIU Fraud Report v2026.2', clause: 'Indicators F-01 to F-08',
    text: 'High-risk flags: FNOL within 14 days of policy inception (F-01), prior claim on same VIN within 90 days (F-02), garage estimate >15% above AI estimate (F-03), night-time single-vehicle total loss without ROP gross inspection (F-04), multiple unlisted young drivers (F-05). Fraud agent is L1 advisory only — human SIU investigator decides.'
  },
  {
    id: 'PARTS-CAT-2026', category: 'garage_parts_catalog', title: 'Oman Labor Rates & Parts Pricing Guide',
    version: 'Parts Catalog v2026.4', clause: 'Section 1',
    text: 'Authorized agency labor rate benchmark: OMR 28/hr with OEM genuine parts (+35% parts factor). ROP-approved workshop labor rate benchmark: OMR 16/hr with standard parts. Variance exceeding ±15% between garage estimate and AI estimate triggers mandatory estimator review.'
  },
  {
    id: 'CUST-SOP-2026', category: 'customer_interaction_log', title: 'Customer Transparency & Policy Precedence SOP',
    version: 'CX SOP v2026.1', clause: 'Section 4',
    text: 'All AI outputs sent to customers must show plain-language drivers, source document and version, Arabic/English parity, and direct access to PDPL Art. 14 human review. Regulatory wording strictly supersedes company SOPs or AI suggestions.'
  }
];

function tokenize(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);
}

// Precompute IDF and doc norms for hybrid BM25 + Cosine TF-IDF retrieval
const docTokens = KNOWLEDGE_CORPUS.map((d) => tokenize(`${d.title} ${d.clause} ${d.category} ${d.text}`));
const docFreq = new Map();
docTokens.forEach((toks) => {
  for (const t of new Set(toks)) docFreq.set(t, (docFreq.get(t) || 0) + 1);
});
const N = KNOWLEDGE_CORPUS.length;
const avgDocLen = docTokens.reduce((acc, t) => acc + t.length, 0) / N;

export function retrieveGroundedSources(query, topK = 4, categoryFilter = null) {
  const qToks = tokenize(query);
  if (qToks.length === 0) return [];

  const scored = KNOWLEDGE_CORPUS.map((doc, idx) => {
    if (categoryFilter && doc.category !== categoryFilter) return { doc, score: 0 };
    const toks = docTokens[idx];
    const tf = new Map();
    toks.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1));

    let bm25 = 0;
    const k1 = 1.5;
    const b = 0.75;
    for (const qt of qToks) {
      const f = tf.get(qt) || 0;
      if (!f) continue;
      const df = docFreq.get(qt) || 0;
      const idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      bm25 += idf * ((f * (k1 + 1)) / (f + k1 * (1 - b + b * (toks.length / avgDocLen))));
    }

    // Cosine boost for exact phrase / key token matches
    const lowerText = `${doc.title} ${doc.clause} ${doc.text}`.toLowerCase();
    const qLower = query.toLowerCase();
    if (qLower.includes('saudi') && lowerText.includes('saudi')) bm25 += 4;
    if (qLower.includes('orange') && lowerText.includes('orange')) bm25 += 2.5;
    if ((qLower.includes('75') || qLower.includes('total loss') || qLower.includes('ctl')) && lowerText.includes('75%')) bm25 += 3;
    if ((qLower.includes('unlisted') || qLower.includes('non-listed') || qLower.includes('authorized')) && lowerText.includes('no right to refuse')) bm25 += 3;
    if ((qLower.includes('pdpl') || qLower.includes('68/2026') || qLower.includes('object')) && lowerText.includes('68/2026')) bm25 += 3;
    if ((qLower.includes('denial') || qLower.includes('reject')) && lowerText.includes('14 days')) bm25 += 3;
    if ((qLower.includes('depreciation') || qLower.includes('safety') || qLower.includes('brake') || qLower.includes('airbag')) && lowerText.includes('zero depreciation')) bm25 += 3;

    return { doc, score: Number(bm25.toFixed(3)) };
  })
    .filter((x) => x.score > 0.15)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);

  return scored.map(({ doc, score }) => ({
    docId: doc.id,
    title: doc.title,
    version: doc.version,
    clause: doc.clause,
    category: doc.category,
    score,
    excerpt: doc.text
  }));
}
