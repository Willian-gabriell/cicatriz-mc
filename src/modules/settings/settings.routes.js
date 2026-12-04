const express = require('express');
const router = express.Router();
const { requireAuth, loadMember, requireLevel } = require('../../middleware/auth');

router.use(requireAuth, loadMember);

router.get('/', requireLevel(2), (req, res) => {
  res.render('settings/index', {
    activePage: 'settings',
    breadcrumbs: [{ label: 'Configuracoes' }]
  });
});

module.exports = router;
