const db = require('../../config/database');

exports.getStats = async (chapterId) => {
  const [membersRes, revenueRes, expensesRes, pendingRes, eventsRes] = await Promise.all([
    db.query(
      `SELECT
        COUNT(*) FILTER (WHERE status != 'inativo') as total,
        COUNT(*) FILTER (WHERE status = 'ativo') as active
       FROM members WHERE chapter_id = $1`,
      [chapterId]
    ),
    db.query(
      `SELECT COALESCE(SUM(amount), 0) as total
       FROM contributions
       WHERE chapter_id = $1 AND payment_status = 'pago'
         AND date_part('month', paid_at) = date_part('month', NOW())
         AND date_part('year', paid_at) = date_part('year', NOW())`,
      [chapterId]
    ),
    db.query(
      `SELECT COALESCE(SUM(amount), 0) as total
       FROM expenses
       WHERE chapter_id = $1 AND status = 'aprovada'
         AND date_part('month', created_at) = date_part('month', NOW())
         AND date_part('year', created_at) = date_part('year', NOW())`,
      [chapterId]
    ),
    db.query(
      `SELECT COUNT(*) as total
       FROM contributions
       WHERE chapter_id = $1 AND payment_status = 'pendente'`,
      [chapterId]
    ),
    db.query(
      `SELECT COUNT(*) as total
       FROM events
       WHERE chapter_id = $1 AND event_date >= NOW()
         AND event_date <= NOW() + INTERVAL '30 days'`,
      [chapterId]
    )
  ]);

  return {
    totalMembers: parseInt(membersRes.rows[0].total),
    activeMembers: parseInt(membersRes.rows[0].active),
    monthRevenue: parseFloat(revenueRes.rows[0].total),
    monthExpenses: parseFloat(expensesRes.rows[0].total),
    pendingPayments: parseInt(pendingRes.rows[0].total),
    upcomingEventsCount: parseInt(eventsRes.rows[0].total)
  };
};

exports.getRecentPayments = async (chapterId) => {
  const { rows } = await db.query(
    `SELECT c.*, m.full_name, m.nickname
     FROM contributions c
     JOIN members m ON c.member_id = m.id
     WHERE c.chapter_id = $1
     ORDER BY c.created_at DESC LIMIT 8`,
    [chapterId]
  );
  return rows;
};

exports.getUpcomingEvents = async (chapterId) => {
  const { rows } = await db.query(
    `SELECT e.*,
       (SELECT COUNT(*) FROM event_attendance WHERE event_id = e.id AND status = 'confirmado') as confirmed
     FROM events e
     WHERE e.chapter_id = $1 AND e.event_date >= NOW()
     ORDER BY e.event_date ASC LIMIT 5`,
    [chapterId]
  );
  return rows;
};

exports.getRecentPosts = async (chapterId) => {
  const { rows } = await db.query(
    `SELECT p.*, m.full_name, m.nickname, m.avatar_url,
       (SELECT COUNT(*) FROM post_likes WHERE post_id = p.id) as likes_count,
       (SELECT COUNT(*) FROM comments WHERE post_id = p.id) as comments_count
     FROM posts p
     JOIN members m ON p.member_id = m.id
     WHERE p.chapter_id = $1
     ORDER BY p.created_at DESC LIMIT 5`,
    [chapterId]
  );
  return rows;
};
