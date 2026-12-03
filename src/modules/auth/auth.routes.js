const express = require('express');
const router = express.Router();
const authController = require('./auth.controller');
const { body } = require('express-validator');

// Login
router.get('/login', authController.loginPage);
router.post('/login', [
  body('email').isEmail().normalizeEmail().withMessage('E-mail invalido'),
  body('password').notEmpty().withMessage('Senha obrigatoria')
], authController.login);

// Logout
router.get('/logout', authController.logout);

// Forgot password
router.get('/forgot-password', authController.forgotPasswordPage);
router.post('/forgot-password', [
  body('email').isEmail().normalizeEmail().withMessage('E-mail invalido')
], authController.forgotPassword);

// Reset password
router.get('/reset-password/:token', authController.resetPasswordPage);
router.post('/reset-password/:token', [
  body('password').isLength({ min: 6 }).withMessage('Senha minimo 6 caracteres'),
  body('confirmPassword').custom((val, { req }) => {
    if (val !== req.body.password) throw new Error('Senhas nao conferem');
    return true;
  })
], authController.resetPassword);

module.exports = router;
