const express = require('express');
const router = express.Router();
const { requireAuth, loadMember, requirePermission } = require('../../middleware/auth');
const commController = require('./communication.controller');

router.use(requireAuth, loadMember);

// Communications
router.get('/communication', commController.list);
router.get('/communication/new', requirePermission('communication', 'create'), commController.newForm);
router.post('/communication/new', requirePermission('communication', 'create'), commController.create);

// Polls (MUST be before :id route)
router.get('/communication/polls', commController.polls);
router.get('/communication/polls/new', requirePermission('communication', 'create'), commController.newPoll);
router.post('/communication/polls/new', requirePermission('communication', 'create'), commController.createPoll);
router.post('/communication/polls/:id/vote', commController.vote);

// Minutes (Atas)
router.get('/communication/minutes', commController.minutesList);
router.get('/communication/minutes/new', requirePermission('communication', 'create'), commController.minutesNew);
router.post('/communication/minutes/new', requirePermission('communication', 'create'), commController.minutesCreate);
router.get('/communication/minutes/:id', commController.minutesView);
router.post('/communication/minutes/:id/approve', requirePermission('communication', 'create'), commController.minutesApprove);
router.post('/communication/minutes/:id/delete', requirePermission('communication', 'create'), commController.minutesDelete);

// View single communication (after named routes)
router.get('/communication/:id', commController.view);
router.post('/communication/:id/confirm-read', commController.confirmRead);

module.exports = router;
