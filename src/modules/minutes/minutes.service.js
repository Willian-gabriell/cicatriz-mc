const db = require('../../config/database');

exports.list = async (chapterId, { page = 1, limit = 15 } = {}) => {
  const offset = (page - 1) * limit;

  const { rows: minutes } = await db.query(
    `SELECT mm.*, m.full_name as author_name, m.nickname as author_nickname,
       e.title as event_title,
       array_length(mm.attendees, 1) as attendee_count
     FROM meeting_minutes mm
     JOIN members m ON m.id = mm.author_id
     LEFT JOIN events e ON e.id = mm.event_id
     WHERE mm.chapter_id = $1
     ORDER BY mm.created_at DESC
     LIMIT $2 OFFSET $3`,
    [chapterId, limit, offset]
  );

  const { rows: [{ count }] } = await db.query(
    'SELECT COUNT(*) FROM meeting_minutes WHERE chapter_id = $1',
    [chapterId]
  );

  return {
    minutes,
    pagination: {
      page,
      totalPages: Math.ceil(parseInt(count) / limit),
      total: parseInt(count)
    }
  };
};

exports.getById = async (id) => {
  const { rows } = await db.query(
    `SELECT mm.*, m.full_name as author_name, m.nickname as author_nickname,
       e.title as event_title, e.start_date as event_date
     FROM meeting_minutes mm
     JOIN members m ON m.id = mm.author_id
     LEFT JOIN events e ON e.id = mm.event_id
     WHERE mm.id = $1`,
    [id]
  );
  return rows[0] || null;
};

exports.getAttendeeDetails = async (attendeeIds) => {
  if (!attendeeIds || attendeeIds.length === 0) return [];
  const { rows } = await db.query(
    `SELECT m.id, m.full_name, m.nickname, m.avatar_url, r.name as role_name
     FROM members m
     LEFT JOIN roles r ON r.id = m.role_id
     WHERE m.id = ANY($1)
     ORDER BY m.full_name`,
    [attendeeIds]
  );
  return rows;
};

exports.create = async (data) => {
  const { rows } = await db.query(
    `INSERT INTO meeting_minutes (chapter_id, event_id, author_id, title, content, attendees, attachments)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [data.chapter_id, data.event_id || null, data.author_id, data.title, data.content, data.attendees || [], data.attachments || '[]']
  );
  return rows[0];
};

exports.update = async (id, data) => {
  const { rows } = await db.query(
    `UPDATE meeting_minutes
     SET title = $2, content = $3, event_id = $4, attendees = $5, updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [id, data.title, data.content, data.event_id || null, data.attendees || []]
  );
  return rows[0];
};

exports.delete = async (id) => {
  await db.query('DELETE FROM meeting_minutes WHERE id = $1', [id]);
};

exports.getChapterEvents = async (chapterId) => {
  const { rows } = await db.query(
    `SELECT id, title, start_date as event_date FROM events
     WHERE chapter_id = $1
     ORDER BY start_date DESC
     LIMIT 50`,
    [chapterId]
  );
  return rows;
};

exports.getChapterMembers = async (chapterId) => {
  const { rows } = await db.query(
    `SELECT m.id, m.full_name, m.nickname, r.name as role_name FROM members m
     LEFT JOIN roles r ON r.id = m.role_id
     WHERE m.chapter_id = $1 AND m.is_active = true AND m.status = 'membro'
     ORDER BY m.full_name`,
    [chapterId]
  );
  return rows;
};
