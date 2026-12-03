const express = require('express');
const router = express.Router();
const { requireAuth, loadMember } = require('../../middleware/auth');
const controller = require('./hierarchy.controller');

router.use(requireAuth, loadMember);

router.get('/', controller.organogram);

module.exports = router;
