const { query } = require('../config/database');

async function logAction(memberId, action, entityType, entityId, details = {}, ipAddress = null) {
  try {
    await query(
      `INSERT INTO audit_log (member_id, action, entity_type, entity_id, details, ip_address)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [memberId, action, entityType, entityId, JSON.stringify(details), ipAddress]
    );
  } catch (error) {
    console.error('[AUDIT] Erro ao registrar log:', error.message);
  }
}

module.exports = { logAction };
