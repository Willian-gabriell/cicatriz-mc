const express = require('express');
const router = express.Router();
const publicController = require('./public.controller');

// Página pública do clube (sem autenticação)
router.get('/clube', publicController.index);

// Envio de formulário de interesse
router.post('/clube/interesse', publicController.submitInterest);

module.exports = router;
