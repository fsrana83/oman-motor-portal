# 02 — Portal Solution Architecture, Data Model, API Contracts & UX Map

## 1. High-Level Architecture

```mermaid
flowchart LR
    subgraph Clients["Client Layer (Bilingual EN/AR RTL, WCAG 2.1 AA)"]
        UI_OPS["Insurer Operations Portal"]
        UI_BRK["Broker & Agent Portal (Scoped)"]
        UI_CLM["Customer PDPL Objection / QR Verify"]
    end

    subgraph API["API Gateway & Security Layer (Express / Node 22)"]
        AUTH["Auth, RBAC, MFA Sim & Impersonation Guard"]
        SCOPE["Row-Level Broker Isolation Middleware"]
        I18N["Locale & Validation (Zod)"]
    end

    subgraph Core["Internal Domain Services"]
        SVC_ENRICH["VIN / ID / License Parallel Enrichment"]
        SVC_QUOTE["Unified Policy Rating Engine (E/2015)"]
        SVC_POLICY["Policy Issuance, E-Sign & QR PDF"]
        SVC_OC["Orange Card Service (RD 50/77)"]
        SVC_CREDIT["Credit Limit & Receipt Control (4-Eyes)"]
        SVC_BROKER["Broker Hierarchy & Commission Engine"]
        SVC_CLAIM["FNOL, Damage, Reserves & SLA Engine"]
        SVC_PDPL["PDPL RD 68/2026 Consent, Objection & Erasure"]
        SVC_AUDIT["Immutable SHA-256 Hash-Chained Audit Log"]
    end

    subgraph AI["Agentic AI Orchestrator (LangGraph-style State Graph)"]
        ORCH["Orchestrator (Gemini Tool Calling + Grounded Fallback)"]
        RAG["Company-Data Vector / BM25 RAG Index (24+ Cited Chunks)"]
        AGENTS["10 Guardrailed Agents (L1/L2/L3)"]
    end

    subgraph Data["Oman Resident Persistence (SQLite WAL / PostgreSQL prod)"]
        DB[("portal.db — Oman Data Park Target")]
    end

    subgraph Ext["External Integration Adapters"]
        ROP["ROP Vehicle & License API"]
        OCB["Omani Unified Bureau (Orange Card)"]
        VIN["Global VIN Decoder API"]
        VAL["Vehicle Valuation (RD 34/94 Art 9bis)"]
        PAY["OMR Payment Gateway / Thawani"]
        ESIG["E-Signature & PKI"]
        FRAUD["Fraud Bureau"]
        MSG["SMS / Email / WhatsApp"]
        SALV["Salvage & Reinsurance"]
    end

    Clients --> AUTH --> SCOPE --> I18N --> Core
    Core --> ORCH --> RAG
    ORCH --> AGENTS
    Core --> DB
    Core --> SVC_AUDIT --> DB
    Core --> Ext
```

## 2. Core Data Model (ERD)

```mermaid
erDiagram
    AGENCIES ||--o{ USERS : employs
    AGENCIES ||--o| CREDIT_ACCOUNTS : holds
    USERS ||--o{ CLIENTS : owns
    CLIENTS ||--o{ VEHICLES : registers
    CLIENTS ||--o{ QUOTES : requests
    QUOTES ||--o| POLICIES : binds
    POLICIES ||--o| ORANGE_CARDS : extends
    POLICIES ||--o{ PAYMENT_RECEIPTS : settles
    POLICIES ||--o{ ENDORSEMENTS : modifies
    POLICIES ||--o{ COMMISSIONS : accrues
    POLICIES ||--o{ CLAIMS : covers
    CLAIMS ||--o{ DAMAGE_ZONES : records
    CLAIMS ||--o{ CLAIM_DOCUMENTS : completes
    CLAIMS ||--o{ RESERVE_ESTIMATES : projects
    CLAIMS ||--o{ SETTLEMENTS : pays
    POLICIES ||--o{ LOADING_RECOMMENDATIONS : scores
    USERS ||--o{ PDPL_OBJECTIONS : reviews
    AGENT_ACTIONS }o--|| AUDIT_LOG : chains
```

### Key Tables (`server/db/schema.js`)
- **`agencies`**, **`users`**, **`sessions`**, **`impersonation_logs`** — Agency hierarchy, RBAC, MFA verification state, row-level `agency_id` scoping, and audited impersonation.
- **`clients`** — Insured master with `owner_agency_id`, `owner_user_id`, Civil ID / CR No., license type/expiry, PDPL consent & legal hold flags.
- **`vehicles`** — VIN, chassis, engine, plate, make/model/year/trim, market value, ROP expiry, financier.
- **`quotes`** — Full Schedule 1, 2, 3 JSON, rating breakdown (`a..l`), loading recommendation ref, credit/receipt gate status.
- **`policies`** — Active/endorsed/renewed policies, QR token, e-signature hash, `binding_basis` (`RECEIPT` | `CREDIT_ACCOUNT` | `FINANCE_OVERRIDE`), `collected_status`.
- **`orange_cards`** — Certificate serial, destination countries (validated ≠ `SA`), Bureau sync ID, ROP sync ID, QR code.
- **`credit_accounts`**, **`credit_transactions`**, **`payment_receipts`**, **`finance_overrides`** — Credit limit, balance, aging buckets (0–30, 31–60, 61–90, 90+ days), hold flag, receipt verification & four-eyes override workflow.
- **`commissions`** — Linked to `policy_id` + `agency_id`; unlocked **only** when policy is `collected_status = 'COLLECTED'`, approval workflow (`REQUESTED → APPROVED → PAID`), reconciliation batch ID.
- **`claims`**, **`damage_zones`**, **`claim_documents`**, **`settlements`** — FNOL metadata, SVG vehicle damage zones (`view`, `zone_id`, `severity`, `photo_ref`, `ai_premarked`, `confidence`, `human_confirmed`), 7-item Accident File Completion Date tracker, Constructive Total Loss flag (`>75%`), STP/Manual/Fraud/Senior routing, **mandatory human approval + written denial reason (14-day SLA)**.
- **`loading_recommendations`** — AI premium loading/discount factor breakdown (`status`: `PENDING_UW_APPROVAL` → `APPROVED` | `REJECTED` | `OBJECTED`). Never auto-applied.
- **`pdpl_consents`**, **`pdpl_objections`**, **`pdpl_erasure_requests`** — Art. 10 consent proof, Art. 14 objection + human review queue, Art. 15 retention/erasure with legal-hold check.
- **`agent_actions`**, **`audit_log`** — Immutable append-only logs with **SHA-256 hash chain** (`prev_hash` → `entry_hash`).
- **`knowledge_chunks`** — Grounded RAG corpus (policy clauses, schedules, circulars, underwriting guidelines, parts catalog, fraud patterns).

## 3. REST API Contracts (Summary)

| Group | Method & Path | Access / Control |
|---|---|---|
| Auth | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `POST /api/auth/impersonate`, `POST /api/auth/stop-impersonate` | RBAC + MFA sim + Audit |
| Enrichment | `GET /api/lookup/vin/:vin`, `GET /api/lookup/identity/:idNo`, `GET /api/lookup/license/:licenseNo` | Parallel internal + ROP + VIN/Valuation |
| Quotes & Rating | `GET/POST /api/quotes`, `GET /api/quotes/:id`, `POST /api/quotes/:id/rate`, `POST /api/quotes/:id/loading-recommend`, `POST /api/quotes/:id/loading-decision` | UW approval required for loading |
| Binding & Policies | `POST /api/quotes/:id/bind`, `GET /api/policies`, `GET /api/policies/:id`, `POST /api/policies/:id/endorse`, `POST /api/policies/:id/renew`, `GET /api/policies/:id/schedule`, `GET /api/verify/:qrToken` | Blocked unless Credit Approved OR Verified Receipt OR 4-Eyes Override |
| Orange Card | `POST /api/policies/:id/orange-card`, `GET /api/orange-cards`, `POST /api/orange-cards/:id/validate`, `POST /api/orange-cards/:id/renew` | Blocks `SA`; Bureau + ROP sync |
| Credit & Receipts | `GET/POST /api/credit-accounts`, `PATCH /api/credit-accounts/:id`, `GET/POST /api/receipts`, `POST /api/receipts/:id/verify`, `POST /api/finance-overrides`, `POST /api/finance-overrides/:id/approve` | Dual-control (4-eyes: requester ≠ approver) |
| Broker & Commissions | `GET/POST /api/clients`, `GET /api/brokers/agencies`, `GET /api/commissions`, `POST /api/commissions/request`, `POST /api/commissions/:id/approve`, `POST /api/commissions/:id/payout` | Row-level `agency_id` scoping; collected policies only |
| Claims & Damage | `GET/POST /api/claims`, `GET /api/claims/:id`, `POST /api/claims/:id/damage`, `POST /api/claims/:id/damage/ai-premark`, `PATCH /api/claims/:id/documents/:docType`, `POST /api/claims/:id/estimate`, `POST /api/claims/:id/validate-coverage`, `POST /api/claims/:id/decision`, `POST /api/claims/:id/settlement` | No autonomous denial; 14-day written reason; 4-eyes above threshold |
| Agentic AI | `GET /api/agents/registry`, `POST /api/agents/ask`, `POST /api/agents/run/:agentId`, `GET /api/agents/logs` | Grounded RAG citations + immutable logs |
| PDPL & Audit | `GET /api/pdpl/consents`, `POST /api/pdpl/objections`, `POST /api/pdpl/objections/:id/review`, `POST /api/pdpl/erasure`, `GET /api/audit/logs`, `GET /api/audit/verify-chain` | RD 68/2026 Art. 10, 14, 15 |
| Metrics | `GET /api/metrics/acceptance` | Live STP %, audit %, SLA telemetry |

## 4. Screen Flows & Keyboard-First UX Map

- **Flow A (Quote → Policy → Orange Card):** `Alt+N` → Enter VIN (auto-advances after 17 chars & triggers parallel lookup) → Enter Civil ID / License (auto-advances & pre-fills Schedule 1) → `Tab` through Schedule 2/3 toggles (`Space`) → Review rating + AI Loading drawer → Attach Verified Receipt or select Approved Credit Account → E-sign → `Alt+Enter` Bind & issue QR Policy Schedule + Orange Card.
- **Flow B (FNOL → Dynamic SVG Damage Marking → Coverage → Settlement):** `Alt+C` → Policy lookup (`Alt+P`) → Driver license check (non-listed driver applies Schedule 11 excess, never auto-void) → SVG damage map: **Arrow keys** navigate zones, **`Space`** selects zone, **`1`–`5`** assigns severity (`1=Scratch, 2=Dent, 3=Crack, 4=Broken, 5=Missing`), **`P`** links photo, **`A`** runs AI pre-marking → Estimate vs Garage variance check → CTL `>75%` check → 7-item File Completion tracker → STP or Human Review.
- **Flow C (Broker Portal):** Scoped client list, quote issuance, receipt upload, commission request on collected policies, approval/payout tracking.

### Complete Keyboard Shortcut Map
| Shortcut | Action |
|---|---|
| `Ctrl+K` / `⌘K` | Open Command Palette (New Quote, Lookup VIN, Issue Orange Card, Open FNOL, Mark Damage, Switch Language, Switch Role) |
| `Alt+N` | New Quote (Schedule 1–3 wizard) |
| `Alt+P` | Policy Lookup drawer |
| `Alt+C` | New Claim (FNOL) |
| `Alt+S` | Save current draft |
| `Alt+Enter` | Submit / Bind / Advance primary action |
| `Esc` | Close active drawer/palette |
| `Tab` / `Shift+Tab` | Move between controls (no focus traps) |
| `Arrow Keys` | Navigate lists, tabs, and SVG damage zones |
| `Space` | Toggle checkboxes, Schedule 3 add-ons, or select SVG zone |
| `1` – `5` | Assign damage severity on focused SVG zone (`1` Scratch → `5` Missing) |
| `P` | Link photo evidence to focused SVG damage zone |
| `A` | Trigger AI Damage Pre-Marking agent |
| `Alt+L` | Toggle English (`LTR`) ↔ Arabic (`RTL`) |

## 5. Security & Oman Data Residency Controls
- **Authentication & RBAC:** Scrypt password hashing, opaque HMAC-signed session tokens (HttpOnly/SameSite-ready), MFA verification indicator, role permissions matrix, audited impersonation with visual warning banner.
- **Row-Level Scoping:** Express middleware injects `req.scopeFilter` (`agency_id` & `user_id`) into every SQL query for `BROKER_MANAGER` and `BROKER_AGENT` roles — zero cross-broker leakage (verified by automated tests returning `403`).
- **Encryption:** TLS 1.3 in transit (reverse proxy); AES-256-GCM field-level encryption helper ready for National ID/CR/PII at rest; SQLite WAL encrypted volume in production.
- **Oman Data Residency (PDPL Art. 2):** Deployment pinned to Oman sovereign cloud region (e.g., Oman Data Park Muscat). External LLM calls redact PII tokens before outbound dispatch when `GEMINI_API_KEY` is configured.
- **Immutable Auditability:** Append-only SHA-256 hash chain over both `audit_log` and `agent_action_log`, verifiable live via `/api/audit/verify-chain`.
