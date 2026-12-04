const express = require('express');
const router = express.Router();
const { requireAuth, loadMember, requirePermission } = require('../../middleware/auth');
const { uploadImage } = require('../../middleware/upload');
const membersController = require('./members.controller');
const { body } = require('express-validator');

router.use(requireAuth, loadMember);

// List
router.get('/members', requirePermission('members', 'view'), membersController.list);

// New
router.get('/members/new', requirePermission('members', 'create'), membersController.newForm);
router.post('/members/new', requirePermission('members', 'create'), uploadImage.single('avatar'), [
  body('full_name').trim().notEmpty().withMessage('Nome completo obrigatorio'),
  body('email').isEmail().normalizeEmail().withMessage('E-mail invalido'),
  body('phone').trim().notEmpty().withMessage('Telefone obrigatorio')
], membersController.create);

// Profile (own)
router.get('/profile', membersController.profile);
router.post('/profile', uploadImage.single('avatar'), membersController.updateProfile);

// Quick avatar upload
router.post('/members/profile/avatar', uploadImage.single('avatar'), membersController.updateAvatar);

// View member
router.get('/members/:id', requirePermission('members', 'view'), membersController.view);

// Edit
router.get('/members/:id/edit', requirePermission('members', 'edit'), membersController.editForm);
router.post('/members/:id/edit', requirePermission('members', 'edit'), uploadImage.single('avatar'), membersController.update);

// Status change
router.post('/members/:id/status', requirePermission('members', 'edit'), membersController.changeStatus);

// Delete
router.post('/members/:id/delete', requirePermission('members', 'delete'), membersController.remove);

module.exports = router;
