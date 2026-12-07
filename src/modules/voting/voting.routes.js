const express = require('express');
const router = express.Router();
const votingController = require('./voting.controller');
const { requireAuth } = require('../../middleware/auth');
const { requirePermission } = require('../../middleware/permission');

router.use(requireAuth);

router.get('/voting', votingController.list);
router.get('/voting/new', requirePermission('communication', 'create'), votingController.newForm);
router.post('/voting/new', requirePermission('communication', 'create'), votingController.create);
router.get('/voting/:id', votingController.view);
router.post('/voting/:id/vote', votingController.vote);
router.post('/voting/:id/close', requirePermission('communication', 'create'), votingController.close);
router.post('/voting/:id/delete', requirePermission('communication', 'create'), votingController.delete);

module.exports = router;
