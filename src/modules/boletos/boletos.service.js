const db = require('../../config/database');
const asaas = require('../../config/asaas');

// ===== Customer Management =====
exports.getOrCreateAsaasCustomer = async (member) => {
  if (member.asaas_customer_id) return member.asaas_customer_id;

  try {
    const { data } = await asaas.post('/customers', {
      name: member.full_name,
      email: member.email,
      phone: member.phone,
      cpfCnpj: member.cpf ? member.cpf.replace(/\D/g, '') : undefined,
      externalReference: `member_${member.id}`
    });

    await db.query('UPDATE members SET asaas_customer_id = $1 WHERE id = $2', [data.id, member.id]);
    return data.id;
  } catch (err) {
    console.error('Asaas customer creation error:', err.response?.data || err.message);
    throw new Error('Erro ao criar cliente no Asaas');
  }
};

// ===== Contribution CRUD =====
exports.list = async (chapterId, { page = 1, limit = 20, status, month, year, search }) => {
  let where = 'WHERE c.chapter_id = $1';
  const params = [chapterId];
  let idx = 2;

  if (status) { where += ` AND c.payment_status = $${idx++}`; params.push(status); }
  if (month) { where += ` AND c.reference_month = $${idx++}`; params.push(parseInt(month)); }
  if (year) { where += ` AND c.reference_year = $${idx++}`; params.push(parseInt(year)); }
  if (search) {
    where += ` AND (m.full_name ILIKE $${idx} OR m.nickname ILIKE $${idx})`;
    params.push(`%${search}%`); idx++;
  }

  const countRes = await db.query(`SELECT COUNT(*) FROM contributions c JOIN members m ON c.member_id = m.id ${where}`, params);
  const total = parseInt(countRes.rows[0].count);

  const offset = (page - 1) * limit;
  const { rows } = await db.query(
    `SELECT c.*, m.full_name, m.nickname, m.email
     FROM contributions c
     JOIN members m ON c.member_id = m.id
     ${where}
     ORDER BY c.reference_year DESC, c.reference_month DESC, m.full_name ASC
     LIMIT $${idx++} OFFSET $${idx++}`,
    [...params, limit, offset]
  );

  return { contributions: rows, total, page, totalPages: Math.ceil(total / limit) };
};

exports.getById = async (id) => {
  const { rows } = await db.query(
    `SELECT c.*, m.full_name, m.nickname, m.email, m.phone
     FROM contributions c
     JOIN members m ON c.member_id = m.id
     WHERE c.id = $1`,
    [id]
  );
  return rows[0] || null;
};

// ===== Boleto Generation =====
exports.generateBoletos = async (chapterId, month, year, amount, dueDate) => {
  // Get all active members
  const { rows: members } = await db.query(
    `SELECT m.*, r.name as role_name
     FROM members m
     LEFT JOIN roles r ON m.role_id = r.id
     WHERE m.chapter_id = $1 AND m.status = 'ativo'`,
    [chapterId]
  );

  const results = { success: 0, errors: [], skipped: 0 };

  for (const member of members) {
    // Check if contribution already exists
    const existing = await db.query(
      'SELECT id FROM contributions WHERE member_id = $1 AND reference_month = $2 AND reference_year = $3',
      [member.id, month, year]
    );
    if (existing.rows.length > 0) {
      results.skipped++;
      continue;
    }

    try {
      // Get or create Asaas customer
      const customerId = await exports.getOrCreateAsaasCustomer(member);

      // Create payment in Asaas
      const { data: payment } = await asaas.post('/payments', {
        customer: customerId,
        billingType: 'BOLETO',
        value: parseFloat(amount),
        dueDate: dueDate,
        description: `Contribuicao ${month}/${year} - Cicatriz MC`,
        externalReference: `contrib_${member.id}_${month}_${year}`
      });

      // Save contribution
      await db.query(
        `INSERT INTO contributions (
          chapter_id, member_id, reference_month, reference_year, amount, due_date,
          payment_status, asaas_payment_id, asaas_boleto_url, asaas_pix_code
        ) VALUES ($1,$2,$3,$4,$5,$6,'pendente',$7,$8,$9)`,
        [
          chapterId, member.id, month, year, amount, dueDate,
          payment.id, payment.bankSlipUrl || null, payment.pixQrCodeUrl || null
        ]
      );

      results.success++;
    } catch (err) {
      console.error(`Error generating boleto for member ${member.id}:`, err.message);
      results.errors.push({ member: member.full_name, error: err.message });
    }
  }

  return results;
};

// ===== Payment Confirmation =====
exports.confirmPayment = async (asaasPaymentId, paymentData) => {
  const { rows } = await db.query(
    'SELECT * FROM contributions WHERE asaas_payment_id = $1',
    [asaasPaymentId]
  );

  if (rows.length === 0) return null;

  const contribution = rows[0];

  await db.query(
    `UPDATE contributions SET
      payment_status = 'pago',
      paid_at = $2,
      payment_method = $3,
      asaas_invoice_url = $4
     WHERE id = $1`,
    [
      contribution.id,
      paymentData.paymentDate || new Date(),
      paymentData.billingType || 'BOLETO',
      paymentData.invoiceUrl || null
    ]
  );

  // Record in cash flow
  await db.query(
    `INSERT INTO cash_flow (chapter_id, type, category, description, amount, reference_date, member_id)
     VALUES ($1, 'entrada', 'contribuicao', $2, $3, $4, $5)`,
    [
      contribution.chapter_id,
      `Contribuicao ${contribution.reference_month}/${contribution.reference_year}`,
      contribution.amount,
      paymentData.paymentDate || new Date(),
      contribution.member_id
    ]
  );

  return contribution;
};

exports.manualConfirm = async (id) => {
  await db.query(
    `UPDATE contributions SET payment_status = 'pago', paid_at = NOW(), payment_method = 'manual' WHERE id = $1`,
    [id]
  );

  const contribution = await exports.getById(id);
  if (contribution) {
    await db.query(
      `INSERT INTO cash_flow (chapter_id, type, category, description, amount, reference_date, member_id)
       VALUES ($1, 'entrada', 'contribuicao', $2, $3, NOW(), $4)`,
      [contribution.chapter_id, `Contribuicao ${contribution.reference_month}/${contribution.reference_year} (manual)`, contribution.amount, contribution.member_id]
    );
  }
};

exports.cancelPayment = async (id) => {
  const contribution = await exports.getById(id);
  if (!contribution) return;

  // Cancel in Asaas if exists
  if (contribution.asaas_payment_id) {
    try {
      await asaas.delete(`/payments/${contribution.asaas_payment_id}`);
    } catch (err) {
      console.error('Asaas cancel error:', err.message);
    }
  }

  await db.query(`UPDATE contributions SET payment_status = 'cancelado' WHERE id = $1`, [id]);
};

// ===== Stats =====
exports.getStats = async (chapterId, month, year) => {
  const { rows } = await db.query(
    `SELECT
      COUNT(*) as total,
      COUNT(*) FILTER (WHERE payment_status = 'pago') as paid,
      COUNT(*) FILTER (WHERE payment_status = 'pendente') as pending,
      COUNT(*) FILTER (WHERE payment_status = 'atrasado') as overdue,
      COALESCE(SUM(amount) FILTER (WHERE payment_status = 'pago'), 0) as total_paid,
      COALESCE(SUM(amount) FILTER (WHERE payment_status = 'pendente'), 0) as total_pending
     FROM contributions
     WHERE chapter_id = $1 AND reference_month = $2 AND reference_year = $3`,
    [chapterId, month, year]
  );
  return rows[0];
};
