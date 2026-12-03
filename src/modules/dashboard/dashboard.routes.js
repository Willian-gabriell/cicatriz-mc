const express = require('express');
const router = express.Router();
const { requireAuth, loadMember } = require('../../middleware/auth');
const dashboardController = require('./dashboard.controller');

router.get('/dashboard', requireAuth, loadMember, dashboardController.index);

module.exports = router;
