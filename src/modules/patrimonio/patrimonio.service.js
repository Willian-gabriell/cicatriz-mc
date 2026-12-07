const db = require('../../config/database');

exports.listAssets = async (chapterId, filters = {}) => {
  let query = `
    SELECT a.*, m.full_name as assigned_name, m.nickname as assigned_nickname
    FROM assets a
    LEFT JOIN members m ON m.id = a.assigned_to
    WHERE a.chapter_id = $1
  `;
  const params = [chapterId];
  let idx = 2;

  if (filters.category) {
    query += ` AND a.category = $${idx++}`;
    params.push(filters.category);
  }
  if (filters.status) {
    query += ` AND a.status = $${idx++}`;
    params.push(filters.status);
  }

  query += ' ORDER BY a.created_at DESC';
  const { rows } = await db.query(query, params);
  return rows;
};

exports.getAssetById = async (id) => {
  const { rows } = await db.query(
    `SELECT a.*, m.full_name as assigned_name, m.nickname as assigned_nickname
     FROM assets a
     LEFT JOIN members m ON m.id = a.assigned_to
     WHERE a.id = $1`,
    [id]
  );
  return rows[0];
};

exports.createAsset = async (data) => {
  const { rows } = await db.query(
    `INSERT INTO assets (chapter_id, name, category, description, serial_number, quantity, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [data.chapter_id, data.name, data.category, data.description || null,
     data.serial_number || null, data.quantity || 1, data.notes || null]
  );
  // Log creation
  await db.query(
    `INSERT INTO asset_history (asset_id, action, notes) VALUES ($1, 'registrado', 'Item cadastrado')`,
    [rows[0].id]
  );
  return rows[0];
};

exports.updateAsset = async (id, data) => {
  const { rows } = await db.query(
    `UPDATE assets SET name=$2, category=$3, description=$4, serial_number=$5, quantity=$6, notes=$7
     WHERE id=$1 RETURNING *`,
    [id, data.name, data.category, data.description || null,
     data.serial_number || null, data.quantity || 1, data.notes || null]
  );
  return rows[0];
};

exports.assignAsset = async (assetId, memberId) => {
  await db.query(
    `UPDATE assets SET assigned_to=$2, assigned_at=NOW(), returned_at=NULL, status='em_uso' WHERE id=$1`,
    [assetId, memberId]
  );
  await db.query(
    `INSERT INTO asset_history (asset_id, member_id, action, notes)
     VALUES ($1, $2, 'atribuido', 'Item atribuido ao membro')`,
    [assetId, memberId]
  );
};

exports.returnAsset = async (assetId, memberId) => {
  await db.query(
    `UPDATE assets SET assigned_to=NULL, returned_at=NOW(), status='disponivel' WHERE id=$1`,
    [assetId]
  );
  await db.query(
    `INSERT INTO asset_history (asset_id, member_id, action, notes)
     VALUES ($1, $2, 'devolvido', 'Item devolvido')`,
    [assetId, memberId]
  );
};

exports.markLostOrDamaged = async (assetId, memberId, status, notes) => {
  await db.query(
    `UPDATE assets SET status=$2 WHERE id=$1`,
    [assetId, status]
  );
  await db.query(
    `INSERT INTO asset_history (asset_id, member_id, action, notes)
     VALUES ($1, $2, $3, $4)`,
    [assetId, memberId, status === 'extraviado' ? 'extraviado' : 'danificado', notes || '']
  );
};

exports.deleteAsset = async (id) => {
  await db.query('DELETE FROM assets WHERE id = $1', [id]);
};

exports.getHistory = async (assetId) => {
  const { rows } = await db.query(
    `SELECT ah.*, m.full_name, m.nickname
     FROM asset_history ah
     LEFT JOIN members m ON m.id = ah.member_id
     WHERE ah.asset_id = $1
     ORDER BY ah.created_at DESC`,
    [assetId]
  );
  return rows;
};

exports.getActiveMembers = async (chapterId) => {
  const { rows } = await db.query(
    "SELECT id, full_name, nickname FROM members WHERE chapter_id = $1 AND member_status IN ('membro', 'prospect') ORDER BY full_name",
    [chapterId]
  );
  return rows;
};

exports.getStats = async (chapterId) => {
  const { rows } = await db.query(
    `SELECT
       COUNT(*) as total,
       COUNT(*) FILTER (WHERE status = 'disponivel') as disponivel,
       COUNT(*) FILTER (WHERE status = 'em_uso') as em_uso,
       COUNT(*) FILTER (WHERE status = 'extraviado') as extraviado,
       COUNT(*) FILTER (WHERE status = 'danificado') as danificado
     FROM assets WHERE chapter_id = $1`,
    [chapterId]
  );
  return rows[0];
};
