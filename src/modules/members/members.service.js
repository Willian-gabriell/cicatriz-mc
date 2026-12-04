const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const db = require('../../config/database');
const { uploadFile, deleteFile } = require('../../config/storage');

// Local avatar storage fallback when R2 is not configured
const AVATARS_DIR = path.join(__dirname, '../../../public/uploads/avatars');

function ensureAvatarsDir() {
  if (!fs.existsSync(AVATARS_DIR)) {
    fs.mkdirSync(AVATARS_DIR, { recursive: true });
  }
}

async function saveAvatarLocal(buffer, originalname, mimetype) {
  ensureAvatarsDir();
  const ext = path.extname(originalname) || '.jpg';
  const filename = crypto.randomUUID() + ext;
  const filepath = path.join(AVATARS_DIR, filename);
  fs.writeFileSync(filepath, buffer);
  const url = '/uploads/avatars/' + filename;
  console.log('[AVATAR] Salvo localmente:', url, 'tamanho:', buffer.length, 'bytes');
  // Verificar se o arquivo existe
  console.log('[AVATAR] Arquivo existe?', fs.existsSync(filepath));
  return url;
}

async function deleteAvatarLocal(avatarUrl) {
  if (!avatarUrl || !avatarUrl.startsWith('/uploads/avatars/')) return;
  const filepath = path.join(__dirname, '../../../public', avatarUrl);
  try { fs.unlinkSync(filepath); } catch (e) { /* ignore */ }
}

async function uploadAvatar(buffer, originalname, mimetype) {
  try {
    const result = await uploadFile(buffer, originalname, 'avatars', mimetype);
    return typeof result === 'object' ? result.url : result;
  } catch (err) {
    console.warn('[MEMBERS] R2 nao configurado, salvando avatar localmente:', err.message);
    return saveAvatarLocal(buffer, originalname, mimetype);
  }
}

async function removeAvatar(avatarUrl) {
  if (!avatarUrl) return;
  if (avatarUrl.startsWith('/uploads/avatars/')) {
    deleteAvatarLocal(avatarUrl);
  } else {
    try { await deleteFile(avatarUrl); } catch (e) { /* ignore */ }
  }
}

exports.list = async (chapterId, { page = 1, limit = 20, status, search, role_id }) => {
  let where = 'WHERE m.chapter_id = $1';
  const params = [chapterId];
  let idx = 2;

  if (status) {
    where += ` AND m.status = $${idx++}`;
    params.push(status);
  }
  if (role_id) {
    where += ` AND m.role_id = $${idx++}`;
    params.push(role_id);
  }
  if (search) {
    where += ` AND (m.full_name ILIKE $${idx} OR m.nickname ILIKE $${idx} OR m.email ILIKE $${idx})`;
    params.push(`%${search}%`);
    idx++;
  }

  const countRes = await db.query(`SELECT COUNT(*) FROM members m ${where}`, params);
  const total = parseInt(countRes.rows[0].count);

  const offset = (page - 1) * limit;
  const { rows } = await db.query(
    `SELECT m.*, r.name as role_name, r.level as role_level
     FROM members m
     LEFT JOIN roles r ON m.role_id = r.id
     ${where}
     ORDER BY r.level ASC NULLS LAST, m.full_name ASC
     LIMIT $${idx++} OFFSET $${idx++}`,
    [...params, limit, offset]
  );

  return { members: rows, total, page, totalPages: Math.ceil(total / limit) };
};

exports.getById = async (id) => {
  const { rows } = await db.query(
    `SELECT m.*, r.name as role_name, r.level as role_level, r.permissions as role_permissions,
            c.name as chapter_name, c.type as chapter_type
     FROM members m
     LEFT JOIN roles r ON m.role_id = r.id
     LEFT JOIN chapters c ON m.chapter_id = c.id
     WHERE m.id = $1`,
    [id]
  );
  return rows[0] || null;
};

exports.getByEmail = async (email) => {
  const { rows } = await db.query('SELECT id FROM members WHERE email = $1', [email]);
  return rows[0] || null;
};

exports.create = async (data, avatarFile) => {
  const hash = await bcrypt.hash(data.password || 'cicatriz@temp', 12);

  let avatarUrl = null;
  if (avatarFile) {
    avatarUrl = await uploadAvatar(avatarFile.buffer, avatarFile.originalname, avatarFile.mimetype);
  }

  const { rows } = await db.query(
    `INSERT INTO members (
      chapter_id, role_id, full_name, nickname, email, phone, cpf,
      password_hash, status, avatar_url, birth_date,
      motorcycle_brand, motorcycle_model, motorcycle_year, motorcycle_plate,
      emergency_contact_name, emergency_contact_phone, blood_type, joined_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)
    RETURNING *`,
    [
      data.chapter_id, data.role_id || null, data.full_name, data.nickname || null,
      data.email, data.phone, data.cpf || null, hash,
      data.status || 'interessado', avatarUrl, data.birth_date || null,
      data.motorcycle_brand || null, data.motorcycle_model || null,
      data.motorcycle_year || null, data.motorcycle_plate || null,
      data.emergency_contact_name || null, data.emergency_contact_phone || null,
      data.blood_type || null, data.joined_at || new Date()
    ]
  );
  return rows[0];
};

exports.update = async (id, data, avatarFile) => {
  let avatarUrl = data.current_avatar_url;
  if (avatarFile) {
    // Delete old avatar if exists
    await removeAvatar(avatarUrl);
    avatarUrl = await uploadAvatar(avatarFile.buffer, avatarFile.originalname, avatarFile.mimetype);
  }

  const { rows } = await db.query(
    `UPDATE members SET
      full_name = $2, nickname = $3, email = $4, phone = $5, cpf = $6,
      role_id = $7, status = $8, avatar_url = $9, birth_date = $10,
      motorcycle_brand = $11, motorcycle_model = $12, motorcycle_year = $13, motorcycle_plate = $14,
      emergency_contact_name = $15, emergency_contact_phone = $16, blood_type = $17
     WHERE id = $1 RETURNING *`,
    [
      id, data.full_name, data.nickname || null, data.email, data.phone,
      data.cpf || null, data.role_id || null, data.status,
      avatarUrl, data.birth_date || null,
      data.motorcycle_brand || null, data.motorcycle_model || null,
      data.motorcycle_year || null, data.motorcycle_plate || null,
      data.emergency_contact_name || null, data.emergency_contact_phone || null,
      data.blood_type || null
    ]
  );
  return rows[0];
};

exports.changeStatus = async (id, status) => {
  await db.query('UPDATE members SET status = $2 WHERE id = $1', [id, status]);
};

exports.remove = async (id) => {
  const member = await exports.getById(id);
  if (member && member.avatar_url) {
    await removeAvatar(member.avatar_url);
  }
  await db.query('DELETE FROM members WHERE id = $1', [id]);
};

exports.getRoles = async () => {
  const { rows } = await db.query('SELECT * FROM roles ORDER BY level ASC');
  return rows;
};

exports.getContributions = async (memberId, limit = 12) => {
  const { rows } = await db.query(
    `SELECT * FROM contributions WHERE member_id = $1 ORDER BY reference_month DESC LIMIT $2`,
    [memberId, limit]
  );
  return rows;
};

exports.updateAvatar = async (id, avatarFile, currentAvatarUrl) => {
  await removeAvatar(currentAvatarUrl);
  const avatarUrl = await uploadAvatar(avatarFile.buffer, avatarFile.originalname, avatarFile.mimetype);
  console.log('[AVATAR] updateAvatar - memberId:', id, 'nova URL:', avatarUrl);
  const result = await db.query('UPDATE members SET avatar_url = $2 WHERE id = $1 RETURNING avatar_url', [id, avatarUrl]);
  console.log('[AVATAR] DB atualizado:', result.rows[0]);
  return avatarUrl;
};

exports.updateProfile = async (id, data, avatarFile) => {
  let avatarUrl = data.current_avatar_url;
  if (avatarFile) {
    await removeAvatar(avatarUrl);
    avatarUrl = await uploadAvatar(avatarFile.buffer, avatarFile.originalname, avatarFile.mimetype);
  }

  const { rows } = await db.query(
    `UPDATE members SET
      nickname = $2, phone = $3, avatar_url = $4,
      motorcycle_brand = $5, motorcycle_model = $6, motorcycle_year = $7, motorcycle_plate = $8,
      emergency_name = $9, emergency_phone = $10, blood_type = $11
     WHERE id = $1 RETURNING *`,
    [
      id, data.nickname || null, data.phone || null, avatarUrl,
      data.motorcycle_brand || null, data.motorcycle_model || null,
      data.motorcycle_year || null, data.motorcycle_plate || null,
      data.emergency_name || data.emergency_contact_name || null,
      data.emergency_phone || data.emergency_contact_phone || null,
      data.blood_type || null
    ]
  );
  return rows[0];
};
