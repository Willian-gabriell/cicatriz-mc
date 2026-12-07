const db = require('../../config/database');

exports.getUnreadCount = async (memberId) => {
  const { rows } = await db.query(
    `SELECT COUNT(*) as count FROM notifications WHERE member_id = $1 AND is_read = false`,
    [memberId]
  );
  return parseInt(rows[0].count);
};

exports.getNotifications = async (memberId, limit = 20, offset = 0) => {
  const { rows } = await db.query(
    `SELECT * FROM notifications
     WHERE member_id = $1
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    [memberId, limit, offset]
  );
  return rows;
};

exports.markAsRead = async (notificationId, memberId) => {
  await db.query(
    `UPDATE notifications SET is_read = true, read_at = NOW()
     WHERE id = $1 AND member_id = $2`,
    [notificationId, memberId]
  );
};

exports.markAllAsRead = async (memberId) => {
  await db.query(
    `UPDATE notifications SET is_read = true, read_at = NOW()
     WHERE member_id = $1 AND is_read = false`,
    [memberId]
  );
};

exports.create = async ({ memberId, type = 'sistema', title, message, link }) => {
  try {
    await db.query(
      `INSERT INTO notifications (member_id, type, title, message, link)
       VALUES ($1, $2, $3, $4, $5)`,
      [memberId, type, title, message, link]
    );
  } catch (err) {
    console.error('Error creating notification:', err.message);
  }
};

exports.createForChapter = async ({ chapterId, type = 'sistema', title, message, link, excludeMemberId = null }) => {
  try {
    let query = `INSERT INTO notifications (member_id, type, title, message, link)
      SELECT id, $2, $3, $4, $5
      FROM members WHERE chapter_id = $1 AND is_active = true`;
    const params = [chapterId, type, title, message, link];

    if (excludeMemberId) {
      query += ` AND id != $6`;
      params.push(excludeMemberId);
    }

    await db.query(query, params);
  } catch (err) {
    console.error('Error creating chapter notifications:', err.message);
  }
};

exports.deleteOld = async (daysOld = 90) => {
  await db.query(
    `DELETE FROM notifications WHERE created_at < NOW() - INTERVAL '${daysOld} days' AND is_read = true`
  );
};
