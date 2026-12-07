const express = require('express');
const router = express.Router();
const { requireAuth, loadMember, requirePermission } = require('../../middleware/auth');
const commController = require('./communication.controller');

router.use(requireAuth, loadMember);

// Comunicados
router.get('/comunicados', commController.list);
router.get('/comunicados/novo', requirePermission('communication', 'create'), commController.newForm);
router.post('/comunicados/novo', requirePermission('communication', 'create'), commController.create);

// Enquetes (MUST be before :id route)
router.get('/comunicados/enquetes', commController.polls);
router.get('/comunicados/enquetes/nova', requirePermission('communication', 'create'), commController.newPoll);
router.post('/comunicados/enquetes/nova', requirePermission('communication', 'create'), commController.createPoll);
router.post('/comunicados/enquetes/:id/votar', commController.vote);

// Atas
router.get('/comunicados/atas', commController.minutesList);
router.get('/comunicados/atas/nova', requirePermission('communication', 'create'), commController.minutesNew);
router.post('/comunicados/atas/nova', requirePermission('communication', 'create'), commController.minutesCreate);
router.get('/comunicados/atas/:id', commController.minutesView);
router.post('/comunicados/atas/:id/aprovar', requirePermission('communication', 'create'), commController.minutesApprove);
router.post('/comunicados/atas/:id/excluir', requirePermission('communication', 'create'), commController.minutesDelete);

// Ver comunicado individual (after named routes)
router.get('/comunicados/:id', commController.view);
router.post('/comunicados/:id/confirmar-leitura', commController.confirmRead);

// Redirect das rotas antigas em inglês
router.get('/communication', (req, res) => res.redirect('/comunicados'));
router.get('/communication/polls', (req, res) => res.redirect('/comunicados/enquetes'));
router.get('/communication/minutes', (req, res) => res.redirect('/comunicados/atas'));
router.get('/communication/:id', (req, res) => res.redirect(`/comunicados/${req.params.id}`));

module.exports = router;
