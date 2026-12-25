# 03 — Agentic AI & Company-Data RAG Architecture

## 1. Grounding Strategy (RAG + Fine-Tuning Roadmap)
- **Live RAG Store (`server/services/ragEngine.js`):** Hybrid **BM25 + normalized TF-IDF cosine vector similarity** index over **24+ versioned authoritative documents**:
  - Unified Motor Vehicle Insurance Policy (`Decision E/2015 [E/19/2016]`, v2016.02 — Definitions, Schedules 1–3, Clause 11 Excess, Clause 13 Limits, Ch. 2–6, Appendices 1–3)
  - FSA Decision `E/1/2026` (v2026.01 — two-stage cash settlement)
  - Royal Decree `34/94` (consolidated v2021.08)
  - Royal Decree `50/77` & Orange Card Bureau rules (v2026.01 — incl. OMR 1 fee & SA exclusion)
  - Royal Decree `68/2026` PDPL Amendments (v2026.09 — Art. 1, 2, 10, 10bis, 14, 15, 25, 27)
  - Internal Underwriting Guidelines (v2026.4), Claims Estimation Manual (v2026.3), Approved Garage & Parts Catalog (v2026.4), Rating Tables (v2026.4), Fraud Indicators Report (v2026.2), Customer Interaction SOP (v2026.1)
- **Citation Enforcement:** Every agent output includes `citations: [{ docId, title, version, clause, score, excerpt }]`. Outputs lacking valid grounding are flagged `UNGROUNDED_BLOCKED`.
- **LLM Orchestration:** **LangGraph-style deterministic state graph** (`retrieve → validate_policy → call_tools → guardrail_check → log_immutable`). Supports **Google Gemini (`gemini-2.5-flash` via REST tool-calling)** when `GEMINI_API_KEY` is supplied, automatically falling back to the deterministic local grounded engine with zero API failure.
- **Fine-Tuning Roadmap:** Phase 2 supervised fine-tuning (SFT) on anonymized Oman claims narratives, Arabic/English Mulkiya OCR pairs, and garage labor-hour tables — strictly excluding raw Civil IDs per PDPL Art. 14/15.

## 2. Agent Inventory & Autonomy Matrix

| # | Agent ID | Role & Tools | Autonomy | Hard Guardrails |
|---|---|---|---|---|
| 1 | `intake-agent` | VIN, Civil ID/CR, License, Mulkiya extraction & parallel lookup (`lookup_vin`, `lookup_identity`, `lookup_license`) | **L2** | Manual override allowed on every field; confidence & source badges mandatory |
| 2 | `underwriting-rating-agent` | Premium calculation (Schedule 9 a–l), NCD, authorized-driver discount, coverage recommendation | **L1/L2** | **Cannot auto-apply loading**; UW approval required for any loading > 0% |
| 3 | `policy-issuance-agent` | Generates Policy Schedule, QR token, Orange Card payload, endorsements | **L2** | **Blocked** unless verified receipt, approved credit account, or 4-eyes finance override exists |
| 4 | `fnol-agent` | Captures FNOL narrative, ROP report ref, initial routing | **L2** | **No claim denial permitted**; routes to adjuster/fraud/senior queue |
| 5 | `damage-marking-agent` | Pre-marks SVG vehicle zones (`front/rear/left/right/top`) with severity & confidence | **L2** | **Mandatory human confirmation** before locking repair estimate |
| 6 | `coverage-excess-agent` | Evaluates policy status, authorized driver rule, Clause 11 excess, Schedule 5 depreciation, CTL >75%, exclusions | **L2** | Never voids claim for non-listed driver; always cites clause & emits explanation |
| 7 | `fraud-triage-agent` | Scores early-claim, repeated-VIN, high-variance, nighttime/high-value indicators | **L1** | **Advisory only**; human fraud investigator makes every decision |
| 8 | `settlement-agent` | STP settlement for clean low-value claims (≤ OMR 750) or reserve/settlement draft | **L2/L3** | **4-eyes approval** above OMR 1,500; **zero autonomous denials**; 14-day written reason SLA |
| 9 | `premium-loading-agent` | Analyzes frequency, severity, driver age/license age, usage, prior insurer data | **L1/L2** | Transparent factor breakdown; **never auto-applied**; PDPL objection link embedded |
| 10 | `compliance-audit-agent` | Continuous monitoring of audit hash-chain, SLA breaches, PDPL retention & Art. 14 objections | **L3** | Read/alert/escalate monitor; enforces statutory precedence |

## 3. Immutable Audit & Explainability Schema
Every agent invocation inserts a row into `agent_actions` **and** chains into `audit_log`:
- `action_id`, `agent_id`, `autonomy_level`, `model_version` (`gemini-2.5-flash` or `oman-grounded-local-v1.0`)
- `prompt_summary` (PII-redacted), `tool_calls_json`, `retrieved_sources_json`, `decision_output_json`
- `confidence`, `guardrail_status`, `requires_human_approval`, `human_override_by`, `human_override_reason`
- `prev_hash`, `entry_hash` (`SHA-256(prev_hash + canonical_payload)`)

## 4. PDPL Art. 14 Explainability & Right-to-Object Loop
1. Whenever `premium-loading-agent`, `fraud-triage-agent`, or `settlement-agent` generates an adverse or material automated output, the UI exposes **"Why this decision?"** (exact drivers + clause citations) and **"Object / Request Human Review (PDPL Art. 14)"**.
2. Submitting an objection writes to `pdpl_objections`, pauses automated application, places a Legal Hold against Art. 15 erasure, and routes to a `COMPLIANCE_DPO` or `UNDERWRITER` reviewer.
3. Human review outcome (`UPHELD` | `MODIFIED` | `OVERTURNED`) requires a written explanation and records an immutable audit event.
