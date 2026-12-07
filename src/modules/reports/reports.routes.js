const express = require('express');
const router = express.Router();
const { requireAuth, loadMember, requirePermission } = require('../../middleware/auth');
const reportsService = require('./reports.service');

router.use(requireAuth, loadMember);

// Assembly report data (JSON for frontend PDF generation)
router.get('/api/reports/assembly', requirePermission('financial', 'read'), async (req, res) => {
  try {
    const month = req.query.month || new Date().toISOString().slice(0, 7);
    const chapterId = req.session.chapterId || req.member.chapter_id;
    const data = await reportsService.getAssemblyReport(chapterId, month);
    res.json(data);
  } catch (err) {
    console.error('Assembly report error:', err);
    res.status(500).json({ error: 'Erro ao gerar relatorio' });
  }
});

// Boleto receipt data (JSON for frontend PDF generation)
router.get('/api/reports/receipt/:id', async (req, res) => {
  try {
    const receipt = await reportsService.getBoletoReceipt(req.params.id);
    if (!receipt) return res.status(404).json({ error: 'Boleto nao encontrado' });
    res.json(receipt);
  } catch (err) {
    console.error('Receipt error:', err);
    res.status(500).json({ error: 'Erro ao gerar recibo' });
  }
});

// Reports page
router.get('/reports', requirePermission('financial', 'read'), (req, res) => {
  res.render('reports/index', {
    activePage: 'reports',
    breadcrumbs: [{ label: 'Relatorios' }]
  });
});

module.exports = router;
