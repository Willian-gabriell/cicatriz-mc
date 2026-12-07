const express = require('express');
const router = express.Router();
const { requireAuth, loadMember, requireLevel } = require('../../middleware/auth');
const { query } = require('../../config/database');

router.use(requireAuth, loadMember);

router.get('/', requireLevel(10), async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = 50;
    const offset = (page - 1) * limit;

    const countResult = await query('SELECT COUNT(*) FROM audit_log');
    const total = parseInt(countResult.rows[0].count);

    const logsResult = await query(`
      SELECT al.*,
        m.full_name as member_name, m.nickname
      FROM audit_log al
      LEFT JOIN members m ON al.member_id = m.id
      ORDER BY al.created_at DESC
      LIMIT $1 OFFSET $2
    `, [limit, offset]);

    res.render('audit/index', {
      activePage: 'audit',
      breadcrumbs: [{ label: 'Auditoria' }],
      logs: logsResult.rows,
      pagination: {
        page,
        totalPages: Math.ceil(total / limit),
        total
      }
    });
  } catch (error) {
    console.error('Audit error:', error);
    res.redirect('/dashboard');
  }
});

module.exports = router;
