const db = require('../../config/database');
const { uploadFile } = require('../../config/storage');
const { compressImage } = require('../../middleware/upload');

exports.list = async (chapterId, { page = 1, limit = 12, type, upcoming }) => {
  let where = 'WHERE e.chapter_id = $1';
  const params = [chapterId];
  let idx = 2;

  if (type) { where += ` AND e.type = $${idx++}`; params.push(type); }
  if (upcoming === 'true') { where += ` AND e.event_date >= NOW()`; }

  const countRes = await db.query(`SELECT COUNT(*) FROM events e ${where}`, params);
  const total = parseInt(countRes.rows[0].count);
  const offset = (page - 1) * limit;

  const { rows } = await db.query(
    `SELECT e.*, m.full_name as organizer_name, m.nickname as organizer_nickname,
       (SELECT COUNT(*) FROM event_attendance WHERE event_id = e.id AND status = 'confirmado') as confirmed_count,
       (SELECT COUNT(*) FROM event_attendance WHERE event_id = e.id AND checked_in = true) as checkedin_count
     FROM events e
     JOIN members m ON e.created_by = m.id
     ${where}
     ORDER BY e.event_date ${upcoming === 'true' ? 'ASC' : 'DESC'}
     LIMIT $${idx++} OFFSET $${idx++}`,
    [...params, limit, offset]
  );

  return { events: rows, total, page, totalPages: Math.ceil(total / limit) };
};

exports.getById = async (id) => {
  const { rows } = await db.query(
    `SELECT e.*, m.full_name as organizer_name, m.nickname as organizer_nickname
     FROM events e
     JOIN members m ON e.created_by = m.id
     WHERE e.id = $1`,
    [id]
  );
  return rows[0] || null;
};

exports.getAttendees = async (eventId) => {
  const { rows } = await db.query(
    `SELECT ea.*, m.full_name, m.nickname, m.avatar_url, r.name as role_name
     FROM event_attendance ea
     JOIN members m ON ea.member_id = m.id
     LEFT JOIN roles r ON m.role_id = r.id
     WHERE ea.event_id = $1
     ORDER BY ea.status DESC, m.full_name ASC`,
    [eventId]
  );
  return rows;
};

exports.create = async (data, coverFile) => {
  let coverUrl = null;
  if (coverFile) {
    const buffer = await compressImage(coverFile.buffer);
    coverUrl = await uploadFile(buffer, coverFile.originalname, 'events/photos', coverFile.mimetype);
  }

  const { rows } = await db.query(
    `INSERT INTO events (chapter_id, created_by, title, description, type, event_date, end_date, location, route_description, cover_url)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
    [data.chapter_id, data.created_by, data.title, data.description, data.type,
     data.event_date, data.end_date || null, data.location || null,
     data.route_description || null, coverUrl]
  );
  return rows[0];
};

exports.update = async (id, data, coverFile) => {
  let coverUrl = data.current_cover_url;
  if (coverFile) {
    const buffer = await compressImage(coverFile.buffer);
    coverUrl = await uploadFile(buffer, coverFile.originalname, 'events/photos', coverFile.mimetype);
  }

  const { rows } = await db.query(
    `UPDATE events SET title=$2, description=$3, type=$4, event_date=$5, end_date=$6,
      location=$7, route_description=$8, cover_url=$9
     WHERE id = $1 RETURNING *`,
    [id, data.title, data.description, data.type, data.event_date,
     data.end_date || null, data.location || null, data.route_description || null, coverUrl]
  );
  return rows[0];
};

exports.toggleAttendance = async (eventId, memberId, status) => {
  const existing = await db.query(
    'SELECT id, status FROM event_attendance WHERE event_id = $1 AND member_id = $2',
    [eventId, memberId]
  );

  if (existing.rows.length > 0) {
    if (existing.rows[0].status === status) {
      await db.query('DELETE FROM event_attendance WHERE event_id = $1 AND member_id = $2', [eventId, memberId]);
      return null;
    }
    await db.query('UPDATE event_attendance SET status = $3 WHERE event_id = $1 AND member_id = $2', [eventId, memberId, status]);
    return status;
  }

  await db.query('INSERT INTO event_attendance (event_id, member_id, status) VALUES ($1,$2,$3)', [eventId, memberId, status]);
  return status;
};

exports.checkin = async (eventId, memberId) => {
  await db.query(
    `UPDATE event_attendance SET checked_in = true, checked_in_at = NOW()
     WHERE event_id = $1 AND member_id = $2`,
    [eventId, memberId]
  );
};

exports.remove = async (id) => {
  await db.query('DELETE FROM event_attendance WHERE event_id = $1', [id]);
  await db.query('DELETE FROM events WHERE id = $1', [id]);
};
