const express = require('express');
const router = express.Router();
const { requireAuth, loadMember, requirePermission } = require('../../middleware/auth');
const commController = require('./communication.controller');

router.use(requireAuth, loadMember);

// Communications
router.get('/communication', commController.list);
router.get('/communication/new', requirePermission('communication', 'create'), commController.newForm);
router.post('/communication/new', requirePermission('communication', 'create'), commController.create);
router.get('/communication/:id', commController.view);

// Polls
router.get('/communication/polls', commController.polls);
router.get('/communication/polls/new', requirePermission('communication', 'create'), commController.newPoll);
router.post('/communication/polls/new', requirePermission('communication', 'create'), commController.createPoll);
router.post('/communication/polls/:id/vote', commController.vote);

module.exports = router;
