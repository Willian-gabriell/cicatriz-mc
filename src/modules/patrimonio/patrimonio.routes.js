const express = require('express');
const router = express.Router();
const patrimonioController = require('./patrimonio.controller');
const { requireAuth } = require('../../middleware/auth');
const { requirePermission } = require('../../middleware/permission');

router.use(requireAuth);

router.get('/patrimonio', patrimonioController.list);
router.get('/patrimonio/new', requirePermission('members', 'edit'), patrimonioController.newForm);
router.post('/patrimonio/new', requirePermission('members', 'edit'), patrimonioController.create);
router.get('/patrimonio/:id', patrimonioController.view);
router.get('/patrimonio/:id/edit', requirePermission('members', 'edit'), patrimonioController.editForm);
router.post('/patrimonio/:id/edit', requirePermission('members', 'edit'), patrimonioController.update);
router.post('/patrimonio/:id/assign', requirePermission('members', 'edit'), patrimonioController.assign);
router.post('/patrimonio/:id/return', requirePermission('members', 'edit'), patrimonioController.returnAsset);
router.post('/patrimonio/:id/status', requirePermission('members', 'edit'), patrimonioController.markStatus);
router.post('/patrimonio/:id/delete', requirePermission('members', 'edit'), patrimonioController.delete);

module.exports = router;
