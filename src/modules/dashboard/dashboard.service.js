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

// === CHART DATA ===

exports.getExpensesByCategory = async (chapterId) => {
  const { rows } = await db.query(
    `SELECT category, COALESCE(SUM(amount), 0)::numeric as total
     FROM expenses
     WHERE chapter_id = $1 AND status IN ('aprovado_tesoureiro', 'aprovado_diretor', 'pago')
     GROUP BY category ORDER BY total DESC`,
    [chapterId]
  );
  const labels = { material: 'Material', eventos: 'Eventos', combustivel: 'Combustível', sede: 'Sede', alimentacao: 'Alimentação', administrativo: 'Administrativo', coletes_patches: 'Coletes/Patches', outros: 'Outros' };
  return rows.map(r => ({ category: labels[r.category] || r.category, total: parseFloat(r.total) }));
};

exports.getRevenueVsExpense = async (chapterId) => {
  const { rows } = await db.query(
    `WITH months AS (
       SELECT generate_series(
         date_trunc('month', NOW()) - INTERVAL '5 months',
         date_trunc('month', NOW()),
         '1 month'
       )::date as month
     )
     SELECT
       to_char(m.month, 'YYYY-MM') as month_key,
       to_char(m.month, 'Mon/YY') as label,
       COALESCE((SELECT SUM(amount) FROM contributions WHERE chapter_id = $1 AND status = 'pago' AND date_trunc('month', paid_at) = m.month), 0)::numeric as revenue,
       COALESCE((SELECT SUM(amount) FROM expenses WHERE chapter_id = $1 AND status IN ('aprovado_tesoureiro','aprovado_diretor','pago') AND date_trunc('month', created_at) = m.month), 0)::numeric as expense
     FROM months m ORDER BY m.month`,
    [chapterId]
  );
  return rows.map(r => ({ label: r.label, revenue: parseFloat(r.revenue), expense: parseFloat(r.expense) }));
};

exports.getBalanceEvolution = async (chapterId) => {
  const { rows } = await db.query(
    `WITH months AS (
       SELECT generate_series(
         date_trunc('month', NOW()) - INTERVAL '5 months',
         date_trunc('month', NOW()),
         '1 month'
       )::date as month
     )
     SELECT
       to_char(m.month, 'Mon/YY') as label,
       COALESCE((SELECT SUM(amount) FROM contributions WHERE chapter_id = $1 AND status = 'pago' AND date_trunc('month', paid_at) <= m.month), 0)::numeric -
       COALESCE((SELECT SUM(amount) FROM expenses WHERE chapter_id = $1 AND status IN ('aprovado_tesoureiro','aprovado_diretor','pago') AND date_trunc('month', created_at) <= m.month), 0)::numeric as balance
     FROM months m ORDER BY m.month`,
    [chapterId]
  );
  return rows.map(r => ({ label: r.label, balance: parseFloat(r.balance) }));
};

exports.getDelinquencyRanking = async (chapterId) => {
  const { rows } = await db.query(
    `SELECT m.id, m.full_name, m.nickname, m.avatar_url,
       COUNT(c.id) FILTER (WHERE c.status = 'pendente' OR c.status = 'atrasado') as pending_count,
       COUNT(c.id) as total_count
     FROM members m
     LEFT JOIN contributions c ON c.member_id = m.id
     WHERE m.chapter_id = $1 AND m.is_active = true AND m.status = 'membro'
     GROUP BY m.id, m.full_name, m.nickname, m.avatar_url
     HAVING COUNT(c.id) FILTER (WHERE c.status = 'pendente' OR c.status = 'atrasado') > 0
     ORDER BY pending_count DESC
     LIMIT 10`,
    [chapterId]
  );
  return rows;
};

exports.getAttendanceRanking = async (chapterId) => {
  const { rows } = await db.query(
    `SELECT m.id, m.full_name, m.nickname, m.avatar_url,
       COUNT(ea.id) FILTER (WHERE ea.confirmed = true) as attended,
       (SELECT COUNT(*) FROM events WHERE chapter_id = $1 AND start_date < NOW()) as total_events
     FROM members m
     LEFT JOIN event_attendance ea ON ea.member_id = m.id
     LEFT JOIN events e ON ea.event_id = e.id AND e.chapter_id = $1
     WHERE m.chapter_id = $1 AND m.is_active = true AND m.status = 'membro'
     GROUP BY m.id, m.full_name, m.nickname, m.avatar_url
     ORDER BY attended DESC
     LIMIT 10`,
    [chapterId]
  );
  return rows;
};

exports.getBirthdaysThisMonth = async (chapterId) => {
  const { rows } = await db.query(
    `SELECT m.id, m.full_name, m.nickname, m.avatar_url, m.birth_date,
       EXTRACT(DAY FROM m.birth_date) as birth_day,
       EXTRACT(YEAR FROM AGE(m.birth_date)) as age
     FROM members m
     WHERE m.chapter_id = $1
       AND m.is_active = true
       AND m.status IN ('membro', 'prospect')
       AND m.birth_date IS NOT NULL
       AND EXTRACT(MONTH FROM m.birth_date) = EXTRACT(MONTH FROM NOW())
     ORDER BY EXTRACT(DAY FROM m.birth_date) ASC`,
    [chapterId]
  );
  return rows;
};

exports.getMembershipBadges = async (chapterId) => {
  const { rows } = await db.query(
    `SELECT m.id, m.full_name, m.nickname, m.avatar_url, m.joined_at,
       EXTRACT(YEAR FROM AGE(m.joined_at)) as years_member
     FROM members m
     WHERE m.chapter_id = $1
       AND m.is_active = true
       AND m.status = 'membro'
       AND m.joined_at IS NOT NULL
       AND EXTRACT(YEAR FROM AGE(m.joined_at)) >= 1
     ORDER BY m.joined_at ASC`,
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
