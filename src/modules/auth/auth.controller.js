const { validationResult } = require('express-validator');
const authService = require('./auth.service');

exports.loginPage = (req, res) => {
  if (req.session.memberId) return res.redirect('/dashboard');
  res.render('auth/login', { layout: 'layouts/auth', error: null, email: '' });
};

exports.login = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.render('auth/login', {
        layout: 'layouts/auth',
        error: errors.array()[0].msg,
        email: req.body.email
      });
    }

    const { email, password } = req.body;
    const member = await authService.authenticate(email, password);

    if (!member) {
      return res.render('auth/login', {
        layout: 'layouts/auth',
        error: 'E-mail ou senha incorretos',
        email
      });
    }

    if (member.status === 'inativo') {
      return res.render('auth/login', {
        layout: 'layouts/auth',
        error: 'Sua conta esta inativa. Fale com o Director.',
        email
      });
    }

    // Set session
    req.session.memberId = member.id;
    req.session.chapterId = member.chapter_id;

    // Update last login
    await authService.updateLastLogin(member.id);

    res.redirect('/dashboard');
  } catch (err) {
    console.error('Login error:', err);
    res.render('auth/login', {
      layout: 'layouts/auth',
      error: 'Erro ao fazer login. Tente novamente.',
      email: req.body.email
    });
  }
};

exports.logout = (req, res) => {
  req.session.destroy((err) => {
    if (err) console.error('Logout error:', err);
    res.redirect('/login');
  });
};

exports.forgotPasswordPage = (req, res) => {
  res.render('auth/forgot-password', { layout: 'layouts/auth', error: null, success: null });
};

exports.forgotPassword = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.render('auth/forgot-password', {
        layout: 'layouts/auth',
        error: errors.array()[0].msg,
        success: null
      });
    }

    await authService.requestPasswordReset(req.body.email);

    // Always show success to prevent email enumeration
    res.render('auth/forgot-password', {
      layout: 'layouts/auth',
      error: null,
      success: 'Se o e-mail estiver cadastrado, voce recebera instrucoes para redefinir sua senha.'
    });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.render('auth/forgot-password', {
      layout: 'layouts/auth',
      error: 'Erro ao processar. Tente novamente.',
      success: null
    });
  }
};

exports.resetPasswordPage = async (req, res) => {
  const valid = await authService.validateResetToken(req.params.token);
  if (!valid) {
    return res.render('auth/reset-password', {
      layout: 'layouts/auth',
      error: 'Link invalido ou expirado.',
      token: null
    });
  }
  res.render('auth/reset-password', { layout: 'layouts/auth', error: null, token: req.params.token });
};

exports.resetPassword = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.render('auth/reset-password', {
        layout: 'layouts/auth',
        error: errors.array()[0].msg,
        token: req.params.token
      });
    }

    const success = await authService.resetPassword(req.params.token, req.body.password);
    if (!success) {
      return res.render('auth/reset-password', {
        layout: 'layouts/auth',
        error: 'Link invalido ou expirado.',
        token: null
      });
    }

    res.redirect('/login?reset=success');
  } catch (err) {
    console.error('Reset password error:', err);
    res.render('auth/reset-password', {
      layout: 'layouts/auth',
      error: 'Erro ao redefinir senha.',
      token: req.params.token
    });
  }
};
