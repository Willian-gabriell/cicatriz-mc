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
         AND date_part('month', reference_date) = $2 AND date_part('year', reference_date) = $3`,
      [chapterId, month, year]
    ),
    db.query(
      `SELECT COALESCE(SUM(amount), 0) as total FROM cash_flow
       WHERE chapter_id = $1 AND type = 'saida'
         AND date_part('month', reference_date) = $2 AND date_part('year', reference_date) = $3`,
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
        date_part('month', reference_date) as month,
        date_part('year', reference_date) as year,
        COALESCE(SUM(CASE WHEN type = 'entrada' THEN amount ELSE 0 END), 0) as revenue,
        COALESCE(SUM(CASE WHEN type = 'saida' THEN amount ELSE 0 END), 0) as expenses
       FROM cash_flow
       WHERE chapter_id = $1 AND reference_date >= NOW() - INTERVAL '6 months'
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
  if (month) { where += ` AND date_part('month', reference_date) = $${idx++}`; params.push(parseInt(month)); }
  if (year) { where += ` AND date_part('year', reference_date) = $${idx++}`; params.push(parseInt(year)); }

  const countRes = await db.query(`SELECT COUNT(*) FROM cash_flow ${where}`, params);
  const total = parseInt(countRes.rows[0].count);
  const offset = (page - 1) * limit;

  const { rows } = await db.query(
    `SELECT cf.*, m.full_name, m.nickname
     FROM cash_flow cf
     LEFT JOIN members m ON cf.member_id = m.id
     ${where}
     ORDER BY cf.reference_date DESC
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
     JOIN members m ON e.requested_by = m.id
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
       ana.full_name as analyzer_name,
       apr.full_name as approver_name
     FROM expenses e
     JOIN members req ON e.requested_by = req.id
     LEFT JOIN members ana ON e.analyzed_by = ana.id
     LEFT JOIN members apr ON e.approved_by = apr.id
     WHERE e.id = $1`,
    [id]
  );
  return rows[0] || null;
};

exports.createExpense = async (data, receiptFile) => {
  let receiptUrl = null;
  if (receiptFile) {
    receiptUrl = await uploadFile(receiptFile.buffer, receiptFile.originalname, 'financial/receipts', receiptFile.mimetype);
  }

  const { rows } = await db.query(
    `INSERT INTO expenses (chapter_id, requested_by, description, amount, category, receipt_url, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [data.chapter_id, data.requested_by, data.description, data.amount, data.category, receiptUrl,
     parseFloat(data.amount) > (data.approval_threshold || 500) ? 'pendente' : 'aprovada']
  );

  const expense = rows[0];

  // If auto-approved (below threshold), add to cash flow
  if (expense.status === 'aprovada') {
    await db.query(
      `INSERT INTO cash_flow (chapter_id, type, category, description, amount, reference_date, member_id)
       VALUES ($1, 'saida', $2, $3, $4, NOW(), $5)`,
      [data.chapter_id, data.category, data.description, data.amount, data.requested_by]
    );
  }

  return expense;
};

exports.analyzeExpense = async (id, analyzerId, notes) => {
  await db.query(
    `UPDATE expenses SET analyzed_by = $2, analysis_notes = $3, analyzed_at = NOW(), status = 'em_analise' WHERE id = $1`,
    [id, analyzerId, notes]
  );
};

exports.approveExpense = async (id, approverId) => {
  const expense = await exports.getExpenseById(id);
  if (!expense) return;

  await db.query(
    `UPDATE expenses SET approved_by = $2, approved_at = NOW(), status = 'aprovada' WHERE id = $1`,
    [id, approverId]
  );

  // Add to cash flow
  await db.query(
    `INSERT INTO cash_flow (chapter_id, type, category, description, amount, reference_date, member_id)
     VALUES ($1, 'saida', $2, $3, $4, NOW(), $5)`,
    [expense.chapter_id, expense.category, expense.description, expense.amount, expense.requested_by]
  );
};

exports.rejectExpense = async (id, approverId, reason) => {
  await db.query(
    `UPDATE expenses SET approved_by = $2, approved_at = NOW(), status = 'rejeitada', rejection_reason = $3 WHERE id = $1`,
    [id, approverId, reason]
  );
};

// ===== Budgets =====
exports.getBudgets = async (chapterId, month, year) => {
  const { rows } = await db.query(
    `SELECT b.*,
       COALESCE((SELECT SUM(e.amount) FROM expenses e
         WHERE e.chapter_id = b.chapter_id AND e.category = b.category
           AND e.status = 'aprovada'
           AND date_part('month', e.created_at) = b.month
           AND date_part('year', e.created_at) = b.year), 0) as spent
     FROM budgets b
     WHERE b.chapter_id = $1 AND b.month = $2 AND b.year = $3
     ORDER BY b.category`,
    [chapterId, month, year]
  );
  return rows;
};

exports.saveBudget = async (chapterId, category, month, year, amount, alertPercent) => {
  await db.query(
    `INSERT INTO budgets (chapter_id, category, month, year, amount, alert_percentage)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (chapter_id, category, month, year)
     DO UPDATE SET amount = $5, alert_percentage = $6`,
    [chapterId, category, month, year, amount, alertPercent || 80]
  );
};
