const express = require('express');
const router = express.Router();
const publicController = require('./public.controller');

// Página pública do clube (sem autenticação)
router.get('/clube', publicController.index);

// Envio de formulário de interesse
router.post('/clube/interesse', publicController.submitInterest);

// Página de sucesso
router.get('/clube/sucesso', publicController.interestSuccess);

module.exports = router;
