const express = require('express');
const router = express.Router();
const gamificationController = require('./gamification.controller');
const { requireAuth, requirePermission } = require('../../middleware/auth');

router.use(requireAuth);

router.get('/gamification/ranking', gamificationController.ranking);
router.get('/gamification/badges', gamificationController.badges);
router.get('/gamification/profile/:memberId?', gamificationController.memberProfile);
router.post('/gamification/grant-points', requirePermission('members', 'edit'), gamificationController.grantPoints);
router.post('/gamification/sync', requirePermission('members', 'edit'), gamificationController.syncAll);

module.exports = router;
