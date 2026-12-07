const db = require('../../config/database');

// ===== Communications =====
exports.listCommunications = async (chapterId, { page = 1, limit = 20 }) => {
  const offset = (page - 1) * limit;
  const countRes = await db.query('SELECT COUNT(*) FROM communications WHERE chapter_id = $1', [chapterId]);
  const total = parseInt(countRes.rows[0].count);

  const { rows } = await db.query(
    `SELECT c.*, m.full_name, m.nickname, m.avatar_url,
       (SELECT COUNT(*) FROM communication_reads cr WHERE cr.communication_id = c.id) as read_count
     FROM communications c
     JOIN members m ON c.author_id = m.id
     WHERE c.chapter_id = $1
     ORDER BY c.priority DESC, c.created_at DESC
     LIMIT $2 OFFSET $3`,
    [chapterId, limit, offset]
  );

  return { communications: rows, total, page, totalPages: Math.ceil(total / limit) };
};

exports.getById = async (id) => {
  const { rows } = await db.query(
    `SELECT c.*, m.full_name, m.nickname, m.avatar_url
     FROM communications c
     JOIN members m ON c.author_id = m.id
     WHERE c.id = $1`,
    [id]
  );
  return rows[0] || null;
};

exports.create = async (data) => {
  const { rows } = await db.query(
    `INSERT INTO communications (chapter_id, author_id, title, content, type, priority)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [data.chapter_id, data.author_id || data.member_id, data.title, data.content, data.type || 'comunicado', data.priority || 'normal']
  );
  return rows[0];
};

exports.markAsRead = async (communicationId, memberId) => {
  await db.query(
    `INSERT INTO communication_reads (communication_id, member_id)
     VALUES ($1, $2) ON CONFLICT DO NOTHING`,
    [communicationId, memberId]
  );
};

exports.hasRead = async (communicationId, memberId) => {
  const { rows } = await db.query(
    'SELECT id FROM communication_reads WHERE communication_id = $1 AND member_id = $2',
    [communicationId, memberId]
  );
  return rows.length > 0;
};

exports.getReadStatus = async (communicationId, chapterId) => {
  const { rows } = await db.query(
    `SELECT m.id, m.full_name, m.nickname, m.avatar_url,
       cr.read_at,
       CASE WHEN cr.id IS NOT NULL THEN true ELSE false END as has_read
     FROM members m
     LEFT JOIN communication_reads cr ON cr.member_id = m.id AND cr.communication_id = $1
     WHERE m.chapter_id = $2 AND m.is_active = true AND m.status = 'membro'
     ORDER BY cr.read_at DESC NULLS LAST, m.full_name`,
    [communicationId, chapterId]
  );
  const readList = rows.filter(r => r.has_read);
  const unreadList = rows.filter(r => !r.has_read);
  return { readList, unreadList, total: rows.length, readCount: readList.length };
};

// ===== Polls =====
exports.listPolls = async (chapterId) => {
  const { rows } = await db.query(
    `SELECT p.*, m.full_name, m.nickname,
       (SELECT COUNT(DISTINCT member_id) FROM poll_votes WHERE poll_id = p.id) as total_votes
     FROM polls p
     JOIN members m ON p.author_id = m.id
     WHERE p.chapter_id = $1
     ORDER BY p.created_at DESC`,
    [chapterId]
  );
  return rows;
};

exports.getPollById = async (id) => {
  const { rows } = await db.query(
    `SELECT p.*, m.full_name, m.nickname
     FROM polls p
     JOIN members m ON p.author_id = m.id
     WHERE p.id = $1`,
    [id]
  );
  return rows[0] || null;
};

exports.createPoll = async (data) => {
  const options = data.options.filter(o => o.trim() !== '');
  const { rows } = await db.query(
    `INSERT INTO polls (chapter_id, author_id, question, options, ends_at)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [data.chapter_id, data.author_id || data.member_id, data.question, JSON.stringify(options), data.ends_at || data.expires_at || null]
  );
  return rows[0];
};

exports.vote = async (pollId, memberId, optionIndex) => {
  // Check if already voted
  const existing = await db.query(
    'SELECT id FROM poll_votes WHERE poll_id = $1 AND member_id = $2',
    [pollId, memberId]
  );

  if (existing.rows.length > 0) {
    await db.query(
      'UPDATE poll_votes SET option_index = $3 WHERE poll_id = $1 AND member_id = $2',
      [pollId, memberId, optionIndex]
    );
  } else {
    await db.query(
      'INSERT INTO poll_votes (poll_id, member_id, option_index) VALUES ($1, $2, $3)',
      [pollId, memberId, optionIndex]
    );
  }
};

exports.getUserVote = async (pollId, memberId) => {
  const { rows } = await db.query(
    'SELECT option_index FROM poll_votes WHERE poll_id = $1 AND member_id = $2',
    [pollId, memberId]
  );
  return rows[0]?.option_index ?? null;
};

exports.getPollResults = async (pollId) => {
  const { rows } = await db.query(
    `SELECT option_index, COUNT(*) as votes
     FROM poll_votes WHERE poll_id = $1
     GROUP BY option_index ORDER BY option_index`,
    [pollId]
  );
  return rows;
};
