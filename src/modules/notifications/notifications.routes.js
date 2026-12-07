const router = require('express').Router();
const { requireAuth, loadMember } = require('../../middleware/auth');
const notificationsService = require('./notifications.service');

// Page: Notifications list
router.get('/notifications', requireAuth, loadMember, (req, res) => {
  res.render('notifications/index', {
    title: 'Notificações',
    activePage: 'notifications',
    breadcrumbs: [{ label: 'Notificações' }],
    member: req.member
  });
});

// API: Get notifications (JSON)
router.get('/api/notifications', requireAuth, loadMember, async (req, res) => {
  try {
    const memberId = req.session.memberId;
    const [notifications, unreadCount] = await Promise.all([
      notificationsService.getNotifications(memberId, 15),
      notificationsService.getUnreadCount(memberId)
    ]);
    res.json({ notifications, unreadCount });
  } catch (err) {
    console.error('Notifications API error:', err);
    res.json({ notifications: [], unreadCount: 0 });
  }
});

// API: Mark one as read
router.post('/api/notifications/:id/read', requireAuth, loadMember, async (req, res) => {
  try {
    await notificationsService.markAsRead(req.params.id, req.session.memberId);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao marcar notificacao' });
  }
});

// API: Mark all as read
router.post('/api/notifications/read-all', requireAuth, loadMember, async (req, res) => {
  try {
    await notificationsService.markAllAsRead(req.session.memberId);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Erro ao marcar notificacoes' });
  }
});

module.exports = router;
