const dashboardService = require('./dashboard.service');

exports.index = async (req, res) => {
  try {
    const chapterId = req.session.chapterId;

    const [stats, recentPayments, upcomingEvents, recentPosts, expensesByCategory, revenueVsExpense, balanceEvolution, delinquencyRanking, attendanceRanking, birthdaysThisMonth, membershipBadges] = await Promise.all([
      dashboardService.getStats(chapterId),
      dashboardService.getRecentPayments(chapterId),
      dashboardService.getUpcomingEvents(chapterId),
      dashboardService.getRecentPosts(chapterId),
      dashboardService.getExpensesByCategory(chapterId),
      dashboardService.getRevenueVsExpense(chapterId),
      dashboardService.getBalanceEvolution(chapterId),
      dashboardService.getDelinquencyRanking(chapterId),
      dashboardService.getAttendanceRanking(chapterId),
      dashboardService.getBirthdaysThisMonth(chapterId),
      dashboardService.getMembershipBadges(chapterId)
    ]);

    res.render('dashboard/index', {
      activePage: 'dashboard',
      breadcrumbs: [{ label: 'Dashboard' }],
      stats,
      recentPayments,
      upcomingEvents,
      recentPosts,
      birthdaysThisMonth,
      membershipBadges,
      chartData: {
        expensesByCategory,
        revenueVsExpense,
        balanceEvolution,
        delinquencyRanking,
        attendanceRanking
      }
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    res.render('dashboard/index', {
      activePage: 'dashboard',
      breadcrumbs: [{ label: 'Dashboard' }],
      stats: { totalMembers: 0, activeMembers: 0, monthRevenue: 0, pendingPayments: 0, upcomingEventsCount: 0, monthExpenses: 0 },
      recentPayments: [],
      upcomingEvents: [],
      recentPosts: [],
      birthdaysThisMonth: [],
      membershipBadges: [],
      chartData: {
        expensesByCategory: [],
        revenueVsExpense: [],
        balanceEvolution: [],
        delinquencyRanking: [],
        attendanceRanking: []
      }
    });
  }
};
