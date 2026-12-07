const db = require('../../config/database');

exports.getAssemblyReport = async (chapterId, month) => {
  // month format: 'YYYY-MM'
  const startDate = `${month}-01`;
  const endDate = new Date(startDate);
  endDate.setMonth(endDate.getMonth() + 1);
  const endStr = endDate.toISOString().split('T')[0];

  // Chapter info
  const { rows: [chapter] } = await db.query('SELECT * FROM chapters WHERE id = $1', [chapterId]);

  // Members stats
  const { rows: [memberStats] } = await db.query(
    `SELECT
       COUNT(*) FILTER (WHERE is_active = true AND status = 'membro') as active_members,
       COUNT(*) FILTER (WHERE status = 'prospect') as prospects,
       COUNT(*) FILTER (WHERE status = 'convidado') as guests,
       COUNT(*) FILTER (WHERE status = 'suspenso') as suspended
     FROM members WHERE chapter_id = $1`,
    [chapterId]
  );

  // Financial summary
  const { rows: [revenue] } = await db.query(
    `SELECT COALESCE(SUM(amount), 0) as total
     FROM contributions
     WHERE chapter_id = $1 AND status = 'pago'
       AND paid_at >= $2 AND paid_at < $3`,
    [chapterId, startDate, endStr]
  );

  const { rows: [expenses] } = await db.query(
    `SELECT COALESCE(SUM(amount), 0) as total
     FROM expenses
     WHERE chapter_id = $1 AND status = 'pago'
       AND paid_at >= $2 AND paid_at < $3`,
    [chapterId, startDate, endStr]
  );

  const { rows: expensesByCategory } = await db.query(
    `SELECT category, COALESCE(SUM(amount), 0) as total
     FROM expenses
     WHERE chapter_id = $1 AND status = 'pago'
       AND paid_at >= $2 AND paid_at < $3
     GROUP BY category ORDER BY total DESC`,
    [chapterId, startDate, endStr]
  );

  // Delinquent members
  const { rows: delinquent } = await db.query(
    `SELECT m.full_name, m.nickname, COUNT(c.id) as overdue_count,
       COALESCE(SUM(c.amount), 0) as overdue_total
     FROM contributions c
     JOIN members m ON m.id = c.member_id
     WHERE c.chapter_id = $1 AND c.status IN ('pendente', 'atrasado')
       AND c.due_date < NOW()
     GROUP BY m.id, m.full_name, m.nickname
     ORDER BY overdue_total DESC`,
    [chapterId]
  );

  // Events in month
  const { rows: events } = await db.query(
    `SELECT title, start_date as event_date, type as event_type,
       (SELECT COUNT(*) FROM event_attendance WHERE event_id = e.id AND confirmed = true) as attendee_count
     FROM events e
     WHERE chapter_id = $1 AND start_date >= $2 AND start_date < $3
     ORDER BY start_date`,
    [chapterId, startDate, endStr]
  );

  // Balance
  const balance = parseFloat(revenue.total) - parseFloat(expenses.total);

  return {
    chapter,
    month,
    memberStats,
    financial: {
      revenue: parseFloat(revenue.total),
      expenses: parseFloat(expenses.total),
      balance,
      expensesByCategory
    },
    delinquent,
    events
  };
};

exports.getBoletoReceipt = async (contributionId) => {
  const { rows } = await db.query(
    `SELECT c.*, m.full_name, m.nickname, m.cpf,
       ch.name as chapter_name
     FROM contributions c
     JOIN members m ON m.id = c.member_id
     JOIN chapters ch ON ch.id = c.chapter_id
     WHERE c.id = $1`,
    [contributionId]
  );
  return rows[0] || null;
};
