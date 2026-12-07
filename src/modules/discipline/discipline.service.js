const db = require('../../config/database');

exports.listWarnings = async (chapterId, { memberId, type, page = 1, limit = 20 } = {}) => {
  let where = 'WHERE w.chapter_id = $1';
  const params = [chapterId];
  let idx = 2;

  if (memberId) {
    where += ` AND w.member_id = $${idx++}`;
    params.push(memberId);
  }
  if (type) {
    where += ` AND w.type = $${idx++}`;
    params.push(type);
  }

  const countRes = await db.query(`SELECT COUNT(*) FROM member_warnings w ${where}`, params);
  const total = parseInt(countRes.rows[0].count);
  const offset = (page - 1) * limit;

  const { rows } = await db.query(
    `SELECT w.*,
       m.full_name as member_name, m.nickname as member_nickname, m.avatar_url as member_avatar,
       i.full_name as issuer_name, i.nickname as issuer_nickname
     FROM member_warnings w
     JOIN members m ON w.member_id = m.id
     JOIN members i ON w.issued_by = i.id
     ${where}
     ORDER BY w.created_at DESC
     LIMIT $${idx++} OFFSET $${idx++}`,
    [...params, limit, offset]
  );

  return { warnings: rows, total, page, totalPages: Math.ceil(total / limit) };
};

exports.getById = async (id) => {
  const { rows } = await db.query(
    `SELECT w.*,
       m.full_name as member_name, m.nickname as member_nickname, m.avatar_url as member_avatar, m.status as member_status,
       i.full_name as issuer_name, i.nickname as issuer_nickname,
       r.full_name as resolver_name, r.nickname as resolver_nickname
     FROM member_warnings w
     JOIN members m ON w.member_id = m.id
     JOIN members i ON w.issued_by = i.id
     LEFT JOIN members r ON w.resolved_by = r.id
     WHERE w.id = $1`,
    [id]
  );
  return rows[0] || null;
};

exports.create = async (data) => {
  const { rows } = await db.query(
    `INSERT INTO member_warnings (chapter_id, member_id, issued_by, type, reason, details, suspended_until)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [data.chapter_id, data.member_id, data.issued_by, data.type, data.reason, data.details || null, data.suspended_until || null]
  );

  // Incrementar warnings counter no membro
  await db.query('UPDATE members SET warnings = COALESCE(warnings, 0) + 1 WHERE id = $1', [data.member_id]);

  // Se for suspensão, atualizar status do membro
  if (data.type === 'suspensao' && data.suspended_until) {
    await db.query(
      'UPDATE members SET status = $2, suspended_until = $3, suspension_reason = $4 WHERE id = $1',
      [data.member_id, 'suspenso', data.suspended_until, data.reason]
    );
  }

  // Se for expulsão, atualizar status do membro
  if (data.type === 'expulsao') {
    await db.query(
      'UPDATE members SET status = $2, suspension_reason = $3, is_active = false WHERE id = $1',
      [data.member_id, 'expulso', data.reason]
    );
  }

  return rows[0];
};

exports.resolve = async (id, resolvedBy, notes) => {
  const { rows } = await db.query(
    `UPDATE member_warnings SET resolved = true, resolved_at = NOW(), resolved_by = $2, resolution_notes = $3
     WHERE id = $1 RETURNING *`,
    [id, resolvedBy, notes || null]
  );

  // Se era suspensão, reativar membro
  if (rows[0] && rows[0].type === 'suspensao') {
    await db.query(
      `UPDATE members SET status = 'membro', suspended_until = NULL, suspension_reason = NULL WHERE id = $1`,
      [rows[0].member_id]
    );
  }

  return rows[0];
};

exports.getMemberWarningCount = async (memberId) => {
  const { rows } = await db.query(
    `SELECT
       COUNT(*) FILTER (WHERE type = 'verbal') as verbal,
       COUNT(*) FILTER (WHERE type = 'formal') as formal,
       COUNT(*) FILTER (WHERE type = 'suspensao') as suspensao,
       COUNT(*) FILTER (WHERE type = 'expulsao') as expulsao,
       COUNT(*) as total
     FROM member_warnings WHERE member_id = $1`,
    [memberId]
  );
  return rows[0];
};

exports.getActiveMembers = async (chapterId) => {
  const { rows } = await db.query(
    `SELECT id, full_name, nickname, avatar_url FROM members
     WHERE chapter_id = $1 AND is_active = true
     ORDER BY full_name ASC`,
    [chapterId]
  );
  return rows;
};
