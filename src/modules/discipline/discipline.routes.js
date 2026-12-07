const { Router } = require('express');
const router = Router();
const { requireAuth, loadMember, requirePermission } = require('../../middleware/auth');
const disciplineController = require('./discipline.controller');

// Disciplina - acesso restrito a diretoria (level <= 40 = Sergeant of Arms e acima)
router.get('/discipline', requireAuth, loadMember, requirePermission('members'), disciplineController.list);
router.get('/discipline/new', requireAuth, loadMember, requirePermission('members'), disciplineController.newForm);
router.post('/discipline', requireAuth, loadMember, requirePermission('members'), disciplineController.create);
router.get('/discipline/:id', requireAuth, loadMember, requirePermission('members'), disciplineController.view);
router.post('/discipline/:id/resolve', requireAuth, loadMember, requirePermission('members'), disciplineController.resolve);

module.exports = router;
