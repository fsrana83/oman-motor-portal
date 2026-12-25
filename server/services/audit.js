import crypto from 'node:crypto';
import { CONFIG } from '../config.js';

function canonicalize(obj) {
  if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
  if (Array.isArray(obj)) return '[' + obj.map(canonicalize).join(',') + ']';
  const keys = Object.keys(obj).sort();
  return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalize(obj[k])).join(',') + '}';
}

export function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

// PDPL Art. 14 / Art. 2 PII redaction helper for external LLM calls and logs
export function redactPII(text) {
  if (typeof text !== 'string') return text;
  return text
    .replace(/\b\d{7,10}\b/g, '[ID_REDACTED]')
    .replace(/(\+?968\s?\d{4}\s?\d{4})/g, '[PHONE_REDACTED]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL_REDACTED]');
}

// Optional AES-256-GCM field encryption for National ID / CR at rest
export function encryptField(plain) {
  if (!plain || !CONFIG.PII_ENC_KEY || CONFIG.PII_ENC_KEY.length < 64) return plain;
  const key = Buffer.from(CONFIG.PII_ENC_KEY.slice(0, 64), 'hex');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(String(plain), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

export function logAudit(db, {
  actorId = 'system',
  actorRole = 'SYSTEM',
  agencyId = null,
  impersonatedBy = null,
  action,
  entityType,
  entityId,
  details = {},
  dataResidency = CONFIG.DATA_RESIDENCY_REGION
}) {
  const last = db.prepare('SELECT entry_hash FROM audit_log ORDER BY id DESC LIMIT 1').get();
  const prevHash = last ? last.entry_hash : '0'.repeat(64);
  const timestamp = new Date().toISOString();
  const detailsJson = JSON.stringify(details);
  const payload = canonicalize({
    prevHash, timestamp, actorId, actorRole, agencyId, impersonatedBy, action, entityType, entityId, detailsJson, dataResidency
  });
  const entryHash = sha256(payload);

  const info = db.prepare(`
    INSERT INTO audit_log
      (timestamp, actor_id, actor_role, agency_id, impersonated_by, action, entity_type, entity_id, details_json, data_residency, prev_hash, entry_hash)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(timestamp, actorId, actorRole, agencyId, impersonatedBy, action, entityType, entityId, detailsJson, dataResidency, prevHash, entryHash);

  return { id: Number(info.lastInsertRowid), entryHash, prevHash, timestamp };
}

export function logAgentAction(db, {
  actionId,
  agentId,
  autonomyLevel,
  modelVersion,
  actorId,
  actorRole,
  agencyId = null,
  entityType,
  entityId,
  promptSummary,
  toolCalls = [],
  retrievedSources = [],
  decisionOutput = {},
  confidence = 0,
  guardrailStatus = 'PASSED',
  requiresHumanApproval = false
}) {
  const last = db.prepare('SELECT entry_hash FROM agent_actions ORDER BY id DESC LIMIT 1').get();
  const prevHash = last ? last.entry_hash : '0'.repeat(64);
  const timestamp = new Date().toISOString();
  const redactedPrompt = redactPII(promptSummary || '');
  const toolCallsJson = JSON.stringify(toolCalls);
  const sourcesJson = JSON.stringify(retrievedSources);
  const outputJson = JSON.stringify(decisionOutput);
  const payload = canonicalize({
    prevHash, timestamp, actionId, agentId, autonomyLevel, modelVersion, actorId, entityType, entityId, redactedPrompt, toolCallsJson, sourcesJson, outputJson, confidence, guardrailStatus, requiresHumanApproval: !!requiresHumanApproval
  });
  const entryHash = sha256(payload);

  db.prepare(`
    INSERT INTO agent_actions
      (action_id, timestamp, agent_id, autonomy_level, model_version, actor_id, agency_id, entity_type, entity_id, prompt_summary, tool_calls_json, retrieved_sources_json, decision_output_json, confidence, guardrail_status, requires_human_approval, prev_hash, entry_hash)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(actionId, timestamp, agentId, autonomyLevel, modelVersion, actorId, agencyId, entityType, entityId, redactedPrompt, toolCallsJson, sourcesJson, outputJson, confidence, guardrailStatus, requiresHumanApproval ? 1 : 0, prevHash, entryHash);

  // Mirror into master audit_log
  logAudit(db, {
    actorId,
    actorRole,
    agencyId,
    action: `AGENT_EXEC:${agentId}`,
    entityType,
    entityId,
    details: { actionId, agentId, autonomyLevel, modelVersion, guardrailStatus, requiresHumanApproval, sourceCount: retrievedSources.length }
  });

  return { actionId, entryHash, prevHash, timestamp };
}

export function verifyHashChains(db) {
  const auditRows = db.prepare('SELECT * FROM audit_log ORDER BY id ASC').all();
  let expectedPrev = '0'.repeat(64);
  let auditBrokenAt = null;
  for (const r of auditRows) {
    if (r.prev_hash !== expectedPrev) { auditBrokenAt = r.id; break; }
    const recomputed = sha256(canonicalize({
      prevHash: r.prev_hash,
      timestamp: r.timestamp,
      actorId: r.actor_id,
      actorRole: r.actor_role,
      agencyId: r.agency_id,
      impersonatedBy: r.impersonated_by,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      detailsJson: r.details_json,
      dataResidency: r.data_residency
    }));
    if (recomputed !== r.entry_hash) { auditBrokenAt = r.id; break; }
    expectedPrev = r.entry_hash;
  }

  const agentRows = db.prepare('SELECT * FROM agent_actions ORDER BY id ASC').all();
  expectedPrev = '0'.repeat(64);
  let agentBrokenAt = null;
  for (const r of agentRows) {
    if (r.prev_hash !== expectedPrev) { agentBrokenAt = r.id; break; }
    const recomputed = sha256(canonicalize({
      prevHash: r.prev_hash,
      timestamp: r.timestamp,
      actionId: r.action_id,
      agentId: r.agent_id,
      autonomyLevel: r.autonomy_level,
      modelVersion: r.model_version,
      actorId: r.actor_id,
      entityType: r.entity_type,
      entityId: r.entity_id,
      promptSummary: r.prompt_summary,
      redactedPrompt: r.prompt_summary,
      toolCallsJson: r.tool_calls_json,
      sourcesJson: r.retrieved_sources_json,
      outputJson: r.decision_output_json,
      confidence: r.confidence,
      guardrailStatus: r.guardrail_status,
      requiresHumanApproval: Boolean(r.requires_human_approval)
    }));
    // Match exact canonical payload used in logAgentAction
    const recomputedExact = sha256(canonicalize({
      prevHash: r.prev_hash,
      timestamp: r.timestamp,
      actionId: r.action_id,
      agentId: r.agent_id,
      autonomyLevel: r.autonomy_level,
      modelVersion: r.model_version,
      actorId: r.actor_id,
      entityType: r.entity_type,
      entityId: r.entity_id,
      redactedPrompt: r.prompt_summary,
      toolCallsJson: r.tool_calls_json,
      sourcesJson: r.retrieved_sources_json,
      outputJson: r.decision_output_json,
      confidence: r.confidence,
      guardrailStatus: r.guardrail_status,
      requiresHumanApproval: Boolean(r.requires_human_approval)
    }));
    if (recomputedExact !== r.entry_hash && recomputed !== r.entry_hash) { agentBrokenAt = r.id; break; }
    expectedPrev = r.entry_hash;
  }

  return {
    ok: auditBrokenAt === null && agentBrokenAt === null,
    auditLog: { count: auditRows.length, valid: auditBrokenAt === null, brokenAtId: auditBrokenAt },
    agentActions: { count: agentRows.length, valid: agentBrokenAt === null, brokenAtId: agentBrokenAt }
  };
}
