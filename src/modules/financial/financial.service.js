const db = require('../../config/database');
const { uploadFile } = require('../../config/storage');

// ===== Overview =====
exports.getOverview = async (chapterId) => {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

  const [revenueRes, expensesRes, balanceRes, monthlyRes] = await Promise.all([
    db.query(
      `SELECT COALESCE(SUM(amount), 0) as total FROM cash_flow
       WHERE chapter_id = $1 AND type = 'entrada'
         AND date_part('month', date) = $2 AND date_part('year', date) = $3`,
      [chapterId, month, year]
    ),
    db.query(
      `SELECT COALESCE(SUM(amount), 0) as total FROM cash_flow
       WHERE chapter_id = $1 AND type = 'saida'
         AND date_part('month', date) = $2 AND date_part('year', date) = $3`,
      [chapterId, month, year]
    ),
    db.query(
      `SELECT
        COALESCE(SUM(CASE WHEN type = 'entrada' THEN amount ELSE 0 END), 0) -
        COALESCE(SUM(CASE WHEN type = 'saida' THEN amount ELSE 0 END), 0) as balance
       FROM cash_flow WHERE chapter_id = $1`,
      [chapterId]
    ),
    // Last 6 months
    db.query(
      `SELECT
        date_part('month', date) as month,
        date_part('year', date) as year,
        COALESCE(SUM(CASE WHEN type = 'entrada' THEN amount ELSE 0 END), 0) as revenue,
        COALESCE(SUM(CASE WHEN type = 'saida' THEN amount ELSE 0 END), 0) as expenses
       FROM cash_flow
       WHERE chapter_id = $1 AND date >= NOW() - INTERVAL '6 months'
       GROUP BY year, month
       ORDER BY year, month`,
      [chapterId]
    )
  ]);

  return {
    monthRevenue: parseFloat(revenueRes.rows[0].total),
    monthExpenses: parseFloat(expensesRes.rows[0].total),
    totalBalance: parseFloat(balanceRes.rows[0].balance),
    monthlyData: monthlyRes.rows
  };
};

// ===== Cash Flow =====
exports.getCashflow = async (chapterId, { page = 1, limit = 30, type, month, year }) => {
  let where = 'WHERE chapter_id = $1';
  const params = [chapterId];
  let idx = 2;

  if (type) { where += ` AND type = $${idx++}`; params.push(type); }
  if (month) { where += ` AND date_part('month', date) = $${idx++}`; params.push(parseInt(month)); }
  if (year) { where += ` AND date_part('year', date) = $${idx++}`; params.push(parseInt(year)); }

  const countRes = await db.query(`SELECT COUNT(*) FROM cash_flow ${where}`, params);
  const total = parseInt(countRes.rows[0].count);
  const offset = (page - 1) * limit;

  const { rows } = await db.query(
    `SELECT cf.*, m.full_name, m.nickname
     FROM cash_flow cf
     LEFT JOIN members m ON cf.created_by = m.id
     ${where}
     ORDER BY cf.date DESC
     LIMIT $${idx++} OFFSET $${idx++}`,
    [...params, limit, offset]
  );

  return { entries: rows, total, page, totalPages: Math.ceil(total / limit) };
};

// ===== Expenses =====
exports.listExpenses = async (chapterId, { page = 1, limit = 20, status, category }) => {
  let where = 'WHERE e.chapter_id = $1';
  const params = [chapterId];
  let idx = 2;

  if (status) { where += ` AND e.status = $${idx++}`; params.push(status); }
  if (category) { where += ` AND e.category = $${idx++}`; params.push(category); }

  const countRes = await db.query(`SELECT COUNT(*) FROM expenses e ${where}`, params);
  const total = parseInt(countRes.rows[0].count);
  const offset = (page - 1) * limit;

  const { rows } = await db.query(
    `SELECT e.*, m.full_name as requester_name, m.nickname as requester_nickname
     FROM expenses e
     JOIN members m ON e.created_by = m.id
     ${where}
     ORDER BY e.created_at DESC
     LIMIT $${idx++} OFFSET $${idx++}`,
    [...params, limit, offset]
  );

  return { expenses: rows, total, page, totalPages: Math.ceil(total / limit) };
};

exports.getExpenseById = async (id) => {
  const { rows } = await db.query(
    `SELECT e.*,
       req.full_name as requester_name, req.nickname as requester_nickname,
       t.full_name as treasure_name,
       d.full_name as director_name
     FROM expenses e
     JOIN members req ON e.created_by = req.id
     LEFT JOIN members t ON e.approved_by_treasure = t.id
     LEFT JOIN members d ON e.approved_by_director = d.id
     WHERE e.id = $1`,
    [id]
  );
  return rows[0] || null;
};

exports.createExpense = async (data, receiptFile) => {
  let receiptUrl = null;
  if (receiptFile) {
    const uploadResult = await uploadFile(receiptFile.buffer, receiptFile.originalname, 'expense_receipt');
    receiptUrl = uploadResult.url;
  }

  const { rows } = await db.query(
    `INSERT INTO expenses (chapter_id, created_by, description, amount, category, receipt_url, notes, event_id, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
    [data.chapter_id, data.created_by || data.requested_by, data.description, data.amount, data.category, receiptUrl,
     data.notes || null, data.event_id || null, 'pendente']
  );

  const expense = rows[0];

  return expense;
};

exports.analyzeExpense = async (id, treasureId, notes) => {
  await db.query(
    `UPDATE expenses SET approved_by_treasure = $2, notes = $3, status = 'aprovado_tesoureiro', updated_at = NOW() WHERE id = $1`,
    [id, treasureId, notes]
  );
};

exports.approveExpense = async (id, approverId) => {
  const expense = await exports.getExpenseById(id);
  if (!expense) return;

  await db.query(
    `UPDATE expenses SET approved_by_director = $2, paid_at = CURRENT_DATE, status = 'pago', updated_at = NOW() WHERE id = $1`,
    [id, approverId]
  );

  // Add to cash flow
  await db.query(
    `INSERT INTO cash_flow (chapter_id, type, category, description, amount, date, created_by)
     VALUES ($1, 'saida', $2, $3, $4, CURRENT_DATE, $5)`,
    [expense.chapter_id, expense.category, expense.description, expense.amount, expense.created_by]
  );
};

exports.rejectExpense = async (id, approverId, reason) => {
  await db.query(
    `UPDATE expenses SET approved_by_director = $2, status = 'rejeitado', rejected_reason = $3, updated_at = NOW() WHERE id = $1`,
    [id, approverId, reason]
  );
};

// ===== Budgets =====
exports.getBudgets = async (chapterId, referenceMonth) => {
  // referenceMonth format: 'YYYY-MM'
  const { rows } = await db.query(
    `SELECT b.*,
       COALESCE((SELECT SUM(e.amount) FROM expenses e
         WHERE e.chapter_id = b.chapter_id AND e.category = b.category
           AND e.status IN ('aprovado_tesoureiro', 'aprovado_diretor', 'pago')
           AND to_char(e.created_at, 'YYYY-MM') = b.reference_month), 0) as spent
     FROM budgets b
     WHERE b.chapter_id = $1 AND b.reference_month = $2
     ORDER BY b.category`,
    [chapterId, referenceMonth]
  );
  return rows;
};

// ===== Transparency Panel (visible to all members) =====
exports.getTransparencyData = async (chapterId) => {
  const now = new Date();
  const year = now.getFullYear();

  // Monthly summary (all months this year)
  const { rows: monthlyRows } = await db.query(
    `SELECT
      date_part('month', date) as month,
      COALESCE(SUM(CASE WHEN type = 'entrada' THEN amount ELSE 0 END), 0) as receita,
      COALESCE(SUM(CASE WHEN type = 'saida' THEN amount ELSE 0 END), 0) as despesa
     FROM cash_flow
     WHERE chapter_id = $1 AND date_part('year', date) = $2
     GROUP BY month ORDER BY month`,
    [chapterId, year]
  );

  // Total balance
  const { rows: balanceRows } = await db.query(
    `SELECT
      COALESCE(SUM(CASE WHEN type = 'entrada' THEN amount ELSE 0 END), 0) as total_receita,
      COALESCE(SUM(CASE WHEN type = 'saida' THEN amount ELSE 0 END), 0) as total_despesa
     FROM cash_flow WHERE chapter_id = $1`,
    [chapterId]
  );

  // Expenses by category (this year)
  const { rows: categoryRows } = await db.query(
    `SELECT category, COALESCE(SUM(amount), 0) as total
     FROM cash_flow
     WHERE chapter_id = $1 AND type = 'saida' AND date_part('year', date) = $2
     GROUP BY category ORDER BY total DESC`,
    [chapterId, year]
  );

  // Recent approved expenses (last 10 for transparency)
  const { rows: recentExpenses } = await db.query(
    `SELECT e.description, e.amount, e.category, e.paid_at, e.status,
       m.full_name as requester_name, m.nickname as requester_nickname
     FROM expenses e
     JOIN members m ON e.created_by = m.id
     WHERE e.chapter_id = $1 AND e.status IN ('pago', 'aprovado_diretor', 'aprovado_tesoureiro')
     ORDER BY e.created_at DESC LIMIT 10`,
    [chapterId]
  );

  // Boleto collection rate
  const { rows: boletoRows } = await db.query(
    `SELECT
      COUNT(*) as total,
      COUNT(*) FILTER (WHERE status = 'pago') as pagos,
      COUNT(*) FILTER (WHERE status = 'atrasado') as atrasados,
      COUNT(*) FILTER (WHERE status = 'pendente') as pendentes
     FROM contributions
     WHERE chapter_id = $1
       AND date_part('month', due_date) = $2
       AND date_part('year', due_date) = $3`,
    [chapterId, now.getMonth() + 1, year]
  );

  return {
    monthly: monthlyRows,
    totalReceita: parseFloat(balanceRows[0]?.total_receita || 0),
    totalDespesa: parseFloat(balanceRows[0]?.total_despesa || 0),
    saldo: parseFloat(balanceRows[0]?.total_receita || 0) - parseFloat(balanceRows[0]?.total_despesa || 0),
    byCategory: categoryRows,
    recentExpenses,
    boletos: boletoRows[0] || { total: 0, pagos: 0, atrasados: 0, pendentes: 0 },
    year
  };
};

// ===== Event Cost Center =====
exports.getEventCostCenter = async (chapterId, eventId) => {
  // Event expenses
  const { rows: expenses } = await db.query(
    `SELECT e.*, m.full_name as requester_name, m.nickname as requester_nickname
     FROM expenses e
     JOIN members m ON e.created_by = m.id
     WHERE e.chapter_id = $1 AND e.event_id = $2
     ORDER BY e.created_at DESC`,
    [chapterId, eventId]
  );

  // Event cash flow entries
  const { rows: cashEntries } = await db.query(
    `SELECT cf.*, m.full_name, m.nickname
     FROM cash_flow cf
     LEFT JOIN members m ON cf.created_by = m.id
     WHERE cf.chapter_id = $1 AND cf.reference_id = $2 AND cf.reference_type = 'event'
     ORDER BY cf.date DESC`,
    [chapterId, eventId]
  );

  // Event info
  const { rows: eventRows } = await db.query(
    `SELECT id, title, cost_per_person, budget_goal FROM events WHERE id = $1`,
    [eventId]
  );

  // Attendance count
  const { rows: attendanceRows } = await db.query(
    `SELECT COUNT(*) FILTER (WHERE confirmed = true) as confirmed,
            COUNT(*) FILTER (WHERE checked_in = true) as checked_in
     FROM event_attendance WHERE event_id = $1`,
    [eventId]
  );

  const totalExpenses = expenses.reduce((sum, e) => sum + parseFloat(e.amount || 0), 0);
  const totalCashOut = cashEntries.filter(c => c.type === 'saida').reduce((sum, c) => sum + parseFloat(c.amount || 0), 0);
  const totalCashIn = cashEntries.filter(c => c.type === 'entrada').reduce((sum, c) => sum + parseFloat(c.amount || 0), 0);

  return {
    event: eventRows[0] || null,
    expenses,
    cashEntries,
    attendance: attendanceRows[0] || { confirmed: 0, checked_in: 0 },
    totalExpenses,
    totalCashOut,
    totalCashIn,
    netCost: totalCashOut - totalCashIn
  };
};

// ===== Events with costs (for cost center list) =====
exports.getEventsWithCosts = async (chapterId) => {
  const { rows } = await db.query(
    `SELECT e.id, e.title, e.type, e.start_date, e.cost_per_person, e.budget_goal,
       COALESCE((SELECT SUM(ex.amount) FROM expenses ex WHERE ex.event_id = e.id AND ex.status IN ('pago', 'aprovado_diretor', 'aprovado_tesoureiro')), 0) as total_expenses,
       COALESCE((SELECT COUNT(*) FROM event_attendance ea WHERE ea.event_id = e.id AND ea.confirmed = true), 0) as confirmed_count
     FROM events e
     WHERE e.chapter_id = $1
     ORDER BY e.start_date DESC
     LIMIT 20`,
    [chapterId]
  );
  return rows;
};

exports.saveBudget = async (chapterId, category, referenceMonth, monthlyLimit) => {
  await db.query(
    `INSERT INTO budgets (chapter_id, category, reference_month, monthly_limit)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (chapter_id, category, reference_month)
     DO UPDATE SET monthly_limit = $4`,
    [chapterId, category, referenceMonth, monthlyLimit]
  );
};
