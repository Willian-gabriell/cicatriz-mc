const db = require('../../config/database');
const { uploadFile } = require('../../config/storage');
const { compressImage } = require('../../middleware/upload');

exports.list = async (chapterId, { page = 1, limit = 12, type, upcoming }) => {
  let where = 'WHERE e.chapter_id = $1';
  const params = [chapterId];
  let idx = 2;

  if (type) { where += ` AND e.type = $${idx++}`; params.push(type); }
  if (upcoming === 'true') { where += ` AND e.start_date >= NOW()`; }

  const countRes = await db.query(`SELECT COUNT(*) FROM events e ${where}`, params);
  const total = parseInt(countRes.rows[0].count);
  const offset = (page - 1) * limit;

  const { rows } = await db.query(
    `SELECT e.*, m.full_name as organizer_name, m.nickname as organizer_nickname,
       (SELECT COUNT(*) FROM event_attendance WHERE event_id = e.id AND confirmed = true) as confirmed_count,
       (SELECT COUNT(*) FROM event_attendance WHERE event_id = e.id AND checked_in = true) as checkedin_count
     FROM events e
     JOIN members m ON e.created_by = m.id
     ${where}
     ORDER BY e.start_date ${upcoming === 'true' ? 'ASC' : 'DESC'}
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
     ORDER BY ea.confirmed DESC, m.full_name ASC`,
    [eventId]
  );
  return rows;
};

exports.create = async (data, coverFile) => {
  let coverUrl = null;
  if (coverFile) {
    try {
      const buffer = await compressImage(coverFile.buffer);
      const result = await uploadFile(buffer, coverFile.originalname, 'events/covers', coverFile.mimetype);
      coverUrl = typeof result === 'object' ? result.url : result;
    } catch (err) {
      console.warn('[EVENTS] Upload de capa ignorado (R2 nao configurado):', err.message);
    }
  }

  const { rows } = await db.query(
    `INSERT INTO events (chapter_id, created_by, title, description, type, start_date, end_date,
      location_name, location_address, meeting_point, event_time, route_map_url, cover_url,
      route_start, route_end, route_waypoints)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
    [data.chapter_id, data.created_by, data.title, data.description, data.type,
     data.start_date, data.end_date || null, data.location_name || null,
     data.location_address || null, data.meeting_point || null, data.event_time || null,
     data.route_map_url || null, coverUrl,
     data.route_start || null, data.route_end || null, data.route_waypoints || null]
  );
  return rows[0];
};

exports.update = async (id, data, coverFile) => {
  let coverClause = '';
  const params = [id, data.title, data.description, data.type, data.start_date,
     data.end_date || null, data.location_name || null,
     data.location_address || null, data.meeting_point || null, data.event_time || null,
     data.route_map_url || null, data.route_start || null, data.route_end || null,
     data.route_waypoints || null];

  if (coverFile) {
    try {
      const buffer = await compressImage(coverFile.buffer);
      const result = await uploadFile(buffer, coverFile.originalname, 'events/covers', coverFile.mimetype);
      const coverUrl = typeof result === 'object' ? result.url : result;
      coverClause = `, cover_url=$${params.length + 1}`;
      params.push(coverUrl);
    } catch (err) {
      console.warn('[EVENTS] Upload de capa ignorado (R2 nao configurado):', err.message);
    }
  }

  const { rows } = await db.query(
    `UPDATE events SET title=$2, description=$3, type=$4, start_date=$5, end_date=$6,
      location_name=$7, location_address=$8, meeting_point=$9, event_time=$10, route_map_url=$11,
      route_start=$12, route_end=$13, route_waypoints=$14${coverClause}
     WHERE id = $1 RETURNING *`,
    params
  );
  return rows[0];
};

exports.toggleAttendance = async (eventId, memberId) => {
  const existing = await db.query(
    'SELECT id, confirmed FROM event_attendance WHERE event_id = $1 AND member_id = $2',
    [eventId, memberId]
  );

  if (existing.rows.length > 0) {
    // Toggle confirmed
    const newVal = !existing.rows[0].confirmed;
    await db.query(
      'UPDATE event_attendance SET confirmed = $3, confirmed_at = CASE WHEN $3 THEN NOW() ELSE NULL END WHERE event_id = $1 AND member_id = $2',
      [eventId, memberId, newVal]
    );
    return newVal;
  }

  await db.query(
    'INSERT INTO event_attendance (event_id, member_id, confirmed, confirmed_at) VALUES ($1,$2,true,NOW())',
    [eventId, memberId]
  );
  return true;
};

exports.checkin = async (eventId, memberId) => {
  await db.query(
    `UPDATE event_attendance SET checked_in = true, checked_in_at = NOW()
     WHERE event_id = $1 AND member_id = $2`,
    [eventId, memberId]
  );
};

exports.remove = async (id) => {
  await db.query('DELETE FROM event_photos WHERE event_id = $1', [id]);
  await db.query('DELETE FROM event_attendance WHERE event_id = $1', [id]);
  await db.query('DELETE FROM events WHERE id = $1', [id]);
};

// ===== Gallery =====

exports.getPhotos = async (eventId) => {
  const { rows } = await db.query(
    `SELECT ep.*, m.full_name, m.nickname
     FROM event_photos ep
     JOIN members m ON m.id = ep.member_id
     WHERE ep.event_id = $1
     ORDER BY ep.created_at DESC`,
    [eventId]
  );
  return rows;
};

exports.addPhoto = async ({ eventId, memberId, photoUrl, storageKey, caption }) => {
  const { rows } = await db.query(
    `INSERT INTO event_photos (event_id, member_id, photo_url, storage_key, caption)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [eventId, memberId, photoUrl, storageKey, caption || null]
  );
  return rows[0];
};

exports.deletePhoto = async (photoId) => {
  const { rows } = await db.query('DELETE FROM event_photos WHERE id = $1 RETURNING storage_key', [photoId]);
  return rows[0];
};

exports.getPhotoById = async (photoId) => {
  const { rows } = await db.query('SELECT * FROM event_photos WHERE id = $1', [photoId]);
  return rows[0] || null;
};
