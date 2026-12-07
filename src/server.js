require('dotenv').config();
const express = require('express');
const path = require('path');
const session = require('express-session');
const pgSession = require('connect-pg-simple')(session);
const helmet = require('helmet');
const morgan = require('morgan');
const { pool } = require('./config/database');
const expressLayouts = require('express-ejs-layouts');
const helpers = require('./utils/helpers');

const app = express();
const PORT = process.env.PORT || 3000;

// ===== Trust Proxy (Railway runs behind a proxy) =====
app.set('trust proxy', 1);

// ===== Security =====
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", "https://unpkg.com", "https://cdn.jsdelivr.net", "https://cdnjs.cloudflare.com", "https://maps.googleapis.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com", "https://cdnjs.cloudflare.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "https://cdnjs.cloudflare.com"],
      imgSrc: ["'self'", "data:", "blob:", "https://*.r2.cloudflarestorage.com", "https://*.r2.dev"],
      mediaSrc: ["'self'", "https://*.r2.cloudflarestorage.com", "https://*.r2.dev"],
      connectSrc: ["'self'"],
      frameSrc: ["'self'", "https://maps.google.com", "https://www.google.com"]
    }
  },
  crossOriginEmbedderPolicy: false
}));

// ===== Logging =====
app.use(morgan('short'));

// ===== Body Parsing =====
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ===== Static Files =====
app.use(express.static(path.join(__dirname, '../public')));

// ===== Session =====
app.use(session({
  store: new pgSession({
    pool,
    tableName: 'session',
    createTableIfMissing: true
  }),
  secret: process.env.SESSION_SECRET || 'cicatriz-mc-secret-key-2026',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax'
  }
}));

// ===== View Engine =====
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(expressLayouts);
app.set('layout', 'layouts/main');
app.set('layout extractScripts', true);

// ===== Global Template Helpers =====
app.use((req, res, next) => {
  res.locals.formatMoney = helpers.formatMoney;
  res.locals.formatDate = helpers.formatDate;
  res.locals.formatDateTime = helpers.formatDateTime;
  res.locals.formatDateRelative = helpers.formatDateRelative;
  res.locals.formatCPF = helpers.formatCPF;
  res.locals.formatPhone = helpers.formatPhone;
  res.locals.memberBadge = helpers.memberBadge;
  res.locals.paymentStatusLabel = helpers.paymentStatusLabel;
  res.locals.memberStatusLabel = helpers.memberStatusLabel;
  res.locals.memberTime = helpers.memberTime;
  res.locals.currentPath = req.path;
  res.locals.query = req.query;
  next();
});

// ===== Flash Messages =====
app.use((req, res, next) => {
  res.locals.toast = req.session.toast || null;
  if (req.session.toast) delete req.session.toast;
  next();
});

// ===== Notifications Count =====
app.use(async (req, res, next) => {
  if (req.session && req.session.memberId) {
    try {
      const notifService = require('./modules/notifications/notifications.service');
      res.locals.unreadNotifications = await notifService.getUnreadCount(req.session.memberId);
    } catch (e) {
      res.locals.unreadNotifications = 0;
    }
  } else {
    res.locals.unreadNotifications = 0;
  }
  next();
});

// ===== Routes =====

// Auth (no auth required)
app.use('/', require('./modules/auth/auth.routes'));

// Public pages (no auth required)
app.use('/', require('./modules/public/public.routes'));

// Webhooks (no auth required)
app.use('/', require('./modules/boletos/webhook.routes'));

// Authenticated routes
app.use('/', require('./modules/dashboard/dashboard.routes'));
app.use('/', require('./modules/members/members.routes'));
app.use('/', require('./modules/boletos/boletos.routes'));
app.use('/', require('./modules/financial/financial.routes'));
app.use('/', require('./modules/social/social.routes'));
app.use('/', require('./modules/events/events.routes'));
app.use('/', require('./modules/communication/communication.routes'));
app.use('/hierarchy', require('./modules/hierarchy/hierarchy.routes'));
app.use('/settings', require('./modules/settings/settings.routes'));
app.use('/audit', require('./modules/audit/audit.routes'));
app.use('/', require('./modules/notifications/notifications.routes'));
app.use('/', require('./modules/minutes/minutes.routes'));
app.use('/', require('./modules/reports/reports.routes'));
app.use('/', require('./modules/discipline/discipline.routes'));
app.use('/', require('./modules/gamification/gamification.routes'));
app.use('/', require('./modules/patrimonio/patrimonio.routes'));
app.use('/', require('./modules/voting/voting.routes'));

// Conduct page
app.get('/conduct', require('./middleware/auth').requireAuth, require('./middleware/auth').loadMember, (req, res) => {
  res.render('conduct/index', {
    activePage: 'conduct',
    member: req.member,
    breadcrumbs: [{ label: 'Codigo de Conduta' }]
  });
});

// Conduct signing
app.post('/conduct/sign', require('./middleware/auth').requireAuth, require('./middleware/auth').loadMember, async (req, res) => {
  try {
    const db = require('./config/database');
    await db.query(
      'UPDATE members SET conduct_signed = true, conduct_signed_at = NOW() WHERE id = $1',
      [req.session.memberId]
    );
    req.session.toast = { type: 'success', message: 'Codigo de Conduta assinado com sucesso!' };
    res.redirect('/conduct');
  } catch (err) {
    console.error('[CONDUCT] Erro ao assinar:', err);
    req.session.toast = { type: 'error', message: 'Erro ao assinar o codigo de conduta.' };
    res.redirect('/conduct');
  }
});

// Root redirect
app.get('/', (req, res) => {
  res.redirect(req.session.memberId ? '/dashboard' : '/login');
});

// ===== 404 =====
app.use((req, res) => {
  res.status(404).render('error', {
    layout: 'layouts/auth',
    title: '404',
    message: 'Pagina nao encontrada'
  });
});

// ===== Error Handler =====
app.use((err, req, res, next) => {
  console.error('Server error:', err);
  res.status(500).render('error', {
    layout: 'layouts/auth',
    title: 'Erro',
    message: 'Ocorreu um erro interno. Tente novamente.'
  });
});

// ===== Start =====
app.listen(PORT, () => {
  console.log(`\n🏍️  Cicatriz MC System running on port ${PORT}`);
  console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
  console.log(`   URL: http://localhost:${PORT}\n`);
});

module.exports = app;
