const express = require('express');
const router = express.Router();
const { requireAuth, loadMember, requirePermission } = require('../../middleware/auth');
const minutesController = require('./minutes.controller');

router.use(requireAuth, loadMember);

router.get('/minutes', minutesController.list);
router.get('/minutes/new', requirePermission('meeting_minutes', 'create'), minutesController.newForm);
router.post('/minutes/new', requirePermission('meeting_minutes', 'create'), minutesController.create);
router.get('/minutes/:id', minutesController.view);
router.get('/minutes/:id/edit', requirePermission('meeting_minutes', 'create'), minutesController.editForm);
router.post('/minutes/:id/edit', requirePermission('meeting_minutes', 'create'), minutesController.update);
router.post('/minutes/:id/delete', requirePermission('meeting_minutes', 'create'), minutesController.delete);

module.exports = router;
