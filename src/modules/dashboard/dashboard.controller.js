const dashboardService = require('./dashboard.service');

exports.index = async (req, res) => {
  try {
    const chapterId = req.session.chapterId;
    const memberId = req.session.memberId;

    const [stats, recentPayments, upcomingEvents, recentPosts] = await Promise.all([
      dashboardService.getStats(chapterId),
      dashboardService.getRecentPayments(chapterId),
      dashboardService.getUpcomingEvents(chapterId),
      dashboardService.getRecentPosts(chapterId)
    ]);

    res.render('dashboard/index', {
      activePage: 'dashboard',
      breadcrumbs: [{ label: 'Dashboard' }],
      stats,
      recentPayments,
      upcomingEvents,
      recentPosts
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    res.render('dashboard/index', {
      activePage: 'dashboard',
      breadcrumbs: [{ label: 'Dashboard' }],
      stats: { totalMembers: 0, activeMembers: 0, monthRevenue: 0, pendingPayments: 0, upcomingEventsCount: 0, monthExpenses: 0 },
      recentPayments: [],
      upcomingEvents: [],
      recentPosts: []
    });
  }
};
