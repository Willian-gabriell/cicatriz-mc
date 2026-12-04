const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const db = require('../../config/database');

exports.authenticate = async (login, password) => {
  const { rows } = await db.query(
    `SELECT m.*, r.name as role_name, r.level as role_level, r.permissions as role_permissions,
            c.name as chapter_name, c.type as chapter_type
     FROM members m
     LEFT JOIN roles r ON m.role_id = r.id
     LEFT JOIN chapters c ON m.chapter_id = c.id
     WHERE LOWER(m.email) = LOWER($1) OR LOWER(m.nickname) = LOWER($1)`,
    [login]
  );

  if (rows.length === 0) return null;

  const member = rows[0];
  const valid = await bcrypt.compare(password, member.password_hash);
  if (!valid) return null;

  return member;
};

exports.updateLastLogin = async (memberId) => {
  await db.query(
    'UPDATE members SET last_login = NOW() WHERE id = $1',
    [memberId]
  );
};

exports.requestPasswordReset = async (email) => {
  const { rows } = await db.query('SELECT id FROM members WHERE email = $1', [email]);
  if (rows.length === 0) return; // Silent fail to prevent enumeration

  const token = uuidv4();
  const expires = new Date(Date.now() + 3600000); // 1 hour

  await db.query(
    `UPDATE members SET reset_token = $1, reset_token_expires = $2 WHERE id = $3`,
    [token, expires, rows[0].id]
  );

  // TODO: Send email with reset link
  console.log(`Password reset token for ${email}: ${token}`);
};

exports.validateResetToken = async (token) => {
  const { rows } = await db.query(
    `SELECT id FROM members WHERE reset_token = $1 AND reset_token_expires > NOW()`,
    [token]
  );
  return rows.length > 0;
};

exports.resetPassword = async (token, newPassword) => {
  const { rows } = await db.query(
    `SELECT id FROM members WHERE reset_token = $1 AND reset_token_expires > NOW()`,
    [token]
  );

  if (rows.length === 0) return false;

  const hash = await bcrypt.hash(newPassword, 12);
  await db.query(
    `UPDATE members SET password_hash = $1, reset_token = NULL, reset_token_expires = NULL WHERE id = $2`,
    [hash, rows[0].id]
  );

  return true;
};
