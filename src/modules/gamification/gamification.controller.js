const gamificationService = require('./gamification.service');
const { logAction } = require('../audit/audit.service');

// Ranking / Leaderboard page
exports.ranking = async (req, res) => {
  try {
    const chapterId = req.session.chapterId;
    const leaderboard = await gamificationService.getLeaderboard(chapterId);

    res.render('gamification/ranking', {
      title: 'Ranking',
      activePage: 'ranking',
      leaderboard
    });
  } catch (err) {
    console.error('Ranking error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao carregar ranking.' };
    res.redirect('/dashboard');
  }
};

// Member profile gamification (badges + points + history)
exports.memberProfile = async (req, res) => {
  try {
    const memberId = req.params.memberId || req.session.memberId;
    const points = await gamificationService.getOrCreatePoints(memberId);
    const badges = await gamificationService.getMemberBadges(memberId);
    const history = await gamificationService.getPointHistory(memberId, 30);
    const stats = await gamificationService.getMemberStats(memberId);
    const allBadges = await gamificationService.listBadges();

    // Check for new badges
    const newBadges = await gamificationService.checkAndAwardBadges(memberId);

    res.render('gamification/profile', {
      title: 'Conquistas',
      activePage: 'ranking',
      points,
      badges,
      history,
      stats,
      allBadges,
      newBadges,
      viewingMemberId: memberId
    });
  } catch (err) {
    console.error('Gamification profile error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao carregar conquistas.' };
    res.redirect('/gamification/ranking');
  }
};

// Badges catalog
exports.badges = async (req, res) => {
  try {
    const allBadges = await gamificationService.listBadges();
    const myBadges = await gamificationService.getMemberBadges(req.session.memberId);
    const myBadgeIds = new Set(myBadges.map(b => b.badge_id));

    res.render('gamification/badges', {
      title: 'Conquistas',
      activePage: 'ranking',
      allBadges,
      myBadgeIds
    });
  } catch (err) {
    console.error('Badges error:', err);
    res.redirect('/gamification/ranking');
  }
};

// Admin: grant points manually
exports.grantPoints = async (req, res) => {
  try {
    const { member_id, points, reason } = req.body;
    const pts = parseInt(points);
    if (!member_id || !pts || !reason) {
      req.session.toast = { type: 'error', message: 'Preencha todos os campos.' };
      return res.redirect('/gamification/ranking');
    }

    await gamificationService.grantPoints(member_id, pts, reason, req.session.memberId);
    await logAction(req.session.memberId, 'points_granted', 'member_points', member_id, { points: pts, reason });

    req.session.toast = { type: 'success', message: `${pts} pontos concedidos com sucesso!` };
    res.redirect('/gamification/ranking');
  } catch (err) {
    console.error('Grant points error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao conceder pontos.' };
    res.redirect('/gamification/ranking');
  }
};

// Sync all members points (admin)
exports.syncAll = async (req, res) => {
  try {
    const db = require('../../config/database');
    const { rows: members } = await db.query(
      "SELECT id FROM members WHERE chapter_id = $1 AND member_status IN ('membro', 'prospect')",
      [req.session.chapterId]
    );

    for (const m of members) {
      await gamificationService.syncMemberPoints(m.id);
      await gamificationService.checkAndAwardBadges(m.id);
    }

    await logAction(req.session.memberId, 'gamification_synced', 'member_points', null);

    req.session.toast = { type: 'success', message: `Pontos e conquistas sincronizados para ${members.length} membros!` };
    res.redirect('/gamification/ranking');
  } catch (err) {
    console.error('Sync all error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao sincronizar.' };
    res.redirect('/gamification/ranking');
  }
};
