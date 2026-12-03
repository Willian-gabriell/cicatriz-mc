const express = require('express');
const router = express.Router();
const { requireAuth, loadMember, requirePermission } = require('../../middleware/auth');
const boletosController = require('./boletos.controller');

router.use(requireAuth, loadMember);

// List contributions
router.get('/boletos', requirePermission('boletos', 'view'), boletosController.list);

// Generate boletos (batch)
router.get('/boletos/generate', requirePermission('boletos', 'create'), boletosController.generateForm);
router.post('/boletos/generate', requirePermission('boletos', 'create'), boletosController.generate);

// View single contribution
router.get('/boletos/:id', requirePermission('boletos', 'view'), boletosController.view);

// Manual confirmation
router.post('/boletos/:id/confirm', requirePermission('boletos', 'edit'), boletosController.manualConfirm);

// Cancel
router.post('/boletos/:id/cancel', requirePermission('boletos', 'edit'), boletosController.cancel);

module.exports = router;
