const db = require('../../config/database');

exports.getStats = async (chapterId) => {
  const [membersRes, revenueRes, expensesRes, pendingRes, eventsRes] = await Promise.all([
    db.query(
      `SELECT
        COUNT(*) FILTER (WHERE is_active = true) as total,
        COUNT(*) FILTER (WHERE is_active = true AND status = 'membro') as active
       FROM members WHERE chapter_id = $1`,
      [chapterId]
    ),
    db.query(
      `SELECT COALESCE(SUM(amount), 0) as total
       FROM contributions
       WHERE chapter_id = $1 AND status = 'pago'
         AND date_part('month', paid_at) = date_part('month', NOW())
         AND date_part('year', paid_at) = date_part('year', NOW())`,
      [chapterId]
    ),
    db.query(
      `SELECT COALESCE(SUM(amount), 0) as total
       FROM expenses
       WHERE chapter_id = $1 AND status IN ('aprovado_tesoureiro', 'aprovado_diretor', 'pago')
         AND date_part('month', created_at) = date_part('month', NOW())
         AND date_part('year', created_at) = date_part('year', NOW())`,
      [chapterId]
    ),
    db.query(
      `SELECT COUNT(*) as total
       FROM contributions
       WHERE chapter_id = $1 AND status = 'pendente'`,
      [chapterId]
    ),
    db.query(
      `SELECT COUNT(*) as total
       FROM events
       WHERE chapter_id = $1 AND start_date >= NOW()
         AND start_date <= NOW() + INTERVAL '30 days'`,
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
       (SELECT COUNT(*) FROM event_attendance WHERE event_id = e.id AND confirmed = true) as confirmed
     FROM events e
     WHERE e.chapter_id = $1 AND e.start_date >= NOW()
     ORDER BY e.start_date ASC LIMIT 5`,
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
     JOIN members m ON p.author_id = m.id
     WHERE p.chapter_id = $1
     ORDER BY p.created_at DESC LIMIT 5`,
    [chapterId]
  );
  return rows;
};
