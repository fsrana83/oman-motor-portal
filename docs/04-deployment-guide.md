# 04 — Deployment, Operations & Oman Data Residency Guide

## 1. Local Quick Start

```bash
cd /home/antigravity/oman-motor-portal
npm install
npm test        # Runs automated acceptance & benchmark suite
npm start       # Starts portal at http://localhost:4100
```

## 2. Environment Variables
| Variable | Default | Description |
|---|---|---|
| `PORT` | `4100` | HTTP server port |
| `DB_PATH` | `./server/data/portal.db` | SQLite database file path (WAL mode) |
| `SESSION_SECRET` | generated/env | HMAC secret for signing session tokens (use Secrets Manager in prod) |
| `PII_ENC_KEY` | optional 32-byte hex | Enables AES-256-GCM field-level encryption for Civil ID / CR |
| `GEMINI_API_KEY` | *(empty)* | Optional Google Gemini API key for live tool-calling orchestration; falls back to deterministic grounded RAG engine when unset |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Target Gemini model ID |
| `FSA_2026_AMENDMENTS` | `true` | Enables FSA Decision E/1/2026 two-stage cash settlement & OMR 1 Orange Card fee |
| `STP_CLAIM_THRESHOLD_OMR` | `750` | Maximum clean claim value eligible for straight-through processing |
| `FOUR_EYES_SETTLEMENT_OMR` | `1500` | Threshold requiring dual human approval (Claim Adjuster + Senior Claims) |
| `DATA_RESIDENCY_REGION` | `om-muscat-1` | Sovereign Oman residency tag logged on all audit entries |

## 3. Production Container Deployment (Oman Sovereign Cloud — e.g., Oman Data Park / MTCIT-approved)

```yaml
# docker-compose.yml (reference)
services:
  oman-motor-portal:
    image: node:22-alpine
    working_dir: /app
    command: ["node", "--no-warnings", "server/index.js"]
    ports:
      - "4100:4100"
    environment:
      NODE_ENV: production
      PORT: "4100"
      DB_PATH: /data/portal.db
      DATA_RESIDENCY_REGION: om-muscat-1
      SESSION_SECRET: "${SESSION_SECRET}"
      PII_ENC_KEY: "${PII_ENC_KEY}"
      GEMINI_API_KEY: "${GEMINI_API_KEY:-}"
    volumes:
      - portal_data:/data
    restart: unless-stopped
volumes:
  portal_data:
```

## 4. Production Hardening Checklist
1. **Database Upgrade:** Swap `node:sqlite` repository adapter for **PostgreSQL 16 + pgvector** (hosted in Muscat, encrypted at rest with KMS, Row-Level Security `RLS` enabled on `agency_id`).
2. **External Government Integrations (mTLS):** Configure client certificates for ROP Vehicle/License Inquiry, Omani Unified Bureau (Orange Card), FSA regulatory reporting, Thawani/Bank Muscat OMR payment gateway, and Oman PKI e-signature.
3. **PDPL Incident Response (MD 34/2024 & RD 68/2026):** Run automated audit hash-chain checks hourly (`/api/audit/verify-chain`); maintain 72-hour breach notification playbook to MTCIT & DPO (`dpo@omanmotor.om`).
4. **Backup & DR:** Continuous WAL archiving / daily encrypted snapshot to secondary Oman sovereign zone (`om-salalah-1`), RPO ≤ 15 min, RTO ≤ 1 hour.
5. **Observability:** Export OpenTelemetry traces, agent guardrail trigger counters, STP %, and 14-day claim decision SLA alerts to Prometheus/Grafana.
