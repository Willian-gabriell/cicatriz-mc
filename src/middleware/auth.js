const { query } = require('../config/database');

// Verifica se o usuario esta logado
function requireAuth(req, res, next) {
  if (!req.session || !req.session.memberId) {
    if (req.xhr || req.headers.accept?.includes('json')) {
      return res.status(401).json({ error: 'Nao autorizado' });
    }
    return res.redirect('/login');
  }
  next();
}

// Carrega dados do membro logado
async function loadMember(req, res, next) {
  if (req.session?.memberId) {
    try {
      const { rows } = await query(
        `SELECT m.*, r.name as role_name, r.slug as role_slug, r.level as role_level,
                r.permissions as role_permissions, r.is_national,
                c.name as chapter_name, c.type as chapter_type
         FROM members m
         LEFT JOIN roles r ON m.role_id = r.id
         LEFT JOIN chapters c ON m.chapter_id = c.id
         WHERE m.id = $1 AND m.is_active = true`,
        [req.session.memberId]
      );

      if (rows.length > 0) {
        req.member = rows[0];
        res.locals.member = rows[0];

        // Contar notificacoes nao lidas
        const { rows: notifRows } = await query(
          `SELECT COUNT(*) as count FROM notifications
           WHERE member_id = $1 AND is_read = false`,
          [req.session.memberId]
        );
        res.locals.unreadNotifications = parseInt(notifRows[0].count);
      } else {
        req.session.destroy();
        return res.redirect('/login');
      }
    } catch (error) {
      console.error('[AUTH] Erro ao carregar membro:', error.message);
      return res.redirect('/login');
    }
  }
  next();
}

// Verifica permissao por modulo
function requirePermission(module, action = true) {
  return (req, res, next) => {
    if (!req.member) {
      return res.status(403).json({ error: 'Acesso negado' });
    }

    const perms = req.member.role_permissions || {};

    // Admin total
    if (perms.all === true) return next();

    // Verificar permissao do modulo
    const modulePerm = perms[module];

    if (modulePerm === true) return next();
    if (typeof modulePerm === 'object' && modulePerm !== null) {
      if (action === true || modulePerm[action] === true) return next();
    }

    if (req.xhr || req.headers.accept?.includes('json')) {
      return res.status(403).json({ error: 'Sem permissao para esta acao' });
    }
    return res.status(403).render('pages/auth/forbidden', {
      title: 'Acesso Negado',
      layout: 'layouts/main',
    });
  };
}

// Verifica se e pelo menos o cargo X (por level)
function requireLevel(maxLevel) {
  return (req, res, next) => {
    if (!req.member || req.member.role_level > maxLevel) {
      return res.status(403).json({ error: 'Cargo insuficiente para esta acao' });
    }
    next();
  };
}

// Verifica se e Treasure ou superior
function requireTreasure(req, res, next) {
  if (!req.member) return res.status(403).json({ error: 'Acesso negado' });
  const perms = req.member.role_permissions || {};
  if (perms.all || perms.financial || perms.boletos || perms.approve_expenses_treasure) {
    return next();
  }
  return res.status(403).json({ error: 'Apenas o Tesoureiro ou superior pode fazer isso' });
}

module.exports = { requireAuth, loadMember, requirePermission, requireLevel, requireTreasure };
