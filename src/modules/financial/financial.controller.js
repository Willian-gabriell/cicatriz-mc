const financialService = require('./financial.service');
const { logAction } = require('../../utils/audit');
const { compressImage } = require('../../middleware/upload');
const appConfig = require('../../config/app');
const notifService = require('../notifications/notifications.service');

exports.overview = async (req, res) => {
  try {
    const overview = await financialService.getOverview(req.session.chapterId);
    res.render('financial/overview', {
      activePage: 'financial',
      breadcrumbs: [{ label: 'Financeiro' }],
      overview
    });
  } catch (err) {
    console.error('Financial overview error:', err);
    res.redirect('/dashboard');
  }
};

exports.cashflow = async (req, res) => {
  try {
    const now = new Date();
    const { page = 1, type, month = now.getMonth() + 1, year = now.getFullYear() } = req.query;
    const result = await financialService.getCashflow(req.session.chapterId, {
      page: parseInt(page), type, month, year
    });

    res.render('financial/cashflow', {
      activePage: 'financial',
      breadcrumbs: [{ label: 'Financeiro', url: '/financial' }, { label: 'Fluxo de Caixa' }],
      ...result,
      filters: { type, month, year }
    });
  } catch (err) {
    console.error('Cashflow error:', err);
    res.redirect('/financial');
  }
};

exports.expenses = async (req, res) => {
  try {
    const { page = 1, status, category } = req.query;
    const result = await financialService.listExpenses(req.session.chapterId, {
      page: parseInt(page), status, category
    });

    res.render('financial/expenses', {
      activePage: 'expenses',
      breadcrumbs: [{ label: 'Financeiro', url: '/financial' }, { label: 'Despesas' }],
      ...result,
      categories: appConfig.financial.expenseCategories,
      filters: { status, category }
    });
  } catch (err) {
    console.error('Expenses error:', err);
    res.redirect('/financial');
  }
};

exports.newExpense = async (req, res) => {
  try {
    const db = require('../../config/database');
    const { rows: events } = await db.query(
      `SELECT id, title FROM events WHERE chapter_id = $1 ORDER BY start_date DESC LIMIT 50`,
      [req.session.chapterId]
    );
    res.render('financial/expense-form', {
      activePage: 'expenses',
      breadcrumbs: [{ label: 'Financeiro', url: '/financial' }, { label: 'Despesas', url: '/financial/expenses' }, { label: 'Nova' }],
      categories: appConfig.financial.expenseCategories,
      expense: null,
      events,
      error: null
    });
  } catch (err) {
    console.error('New expense form error:', err);
    res.redirect('/financial/expenses');
  }
};

exports.createExpense = async (req, res) => {
  try {
    let receiptFile = req.file;
    if (receiptFile) {
      receiptFile.buffer = await compressImage(receiptFile.buffer);
    }

    // Converter valor com vírgula para ponto (formato brasileiro)
    const amount = req.body.amount ? parseFloat(req.body.amount.replace(/\./g, '').replace(',', '.')) : 0;

    const expense = await financialService.createExpense({
      chapter_id: req.session.chapterId,
      created_by: req.session.memberId,
      description: req.body.description,
      amount,
      category: req.body.category,
      notes: req.body.notes || null,
      event_id: req.body.event_id || null,
      approval_threshold: 500
    }, receiptFile);

    await logAction(req.session.memberId, 'expense_created', 'expenses', expense.id, {
      amount: req.body.amount, category: req.body.category
    });

    res.redirect(`/financial/expenses/${expense.id}`);
  } catch (err) {
    console.error('Create expense error:', err);
    res.render('financial/expense-form', {
      activePage: 'expenses',
      breadcrumbs: [{ label: 'Despesas', url: '/financial/expenses' }, { label: 'Nova' }],
      categories: appConfig.financial.expenseCategories,
      error: err.message
    });
  }
};

exports.viewExpense = async (req, res) => {
  try {
    const expense = await financialService.getExpenseById(req.params.id);
    if (!expense) return res.redirect('/financial/expenses');

    res.render('financial/expense-view', {
      activePage: 'expenses',
      breadcrumbs: [{ label: 'Financeiro', url: '/financial' }, { label: 'Despesas', url: '/financial/expenses' }, { label: expense.description }],
      expense
    });
  } catch (err) {
    console.error('View expense error:', err);
    res.redirect('/financial/expenses');
  }
};

exports.analyzeExpense = async (req, res) => {
  try {
    await financialService.analyzeExpense(req.params.id, req.session.memberId, req.body.notes);
    await logAction(req.session.memberId, 'expense_analyzed', 'expenses', req.params.id);
    res.redirect(`/financial/expenses/${req.params.id}`);
  } catch (err) {
    console.error('Analyze expense error:', err);
    res.redirect(`/financial/expenses/${req.params.id}`);
  }
};

exports.approveExpense = async (req, res) => {
  try {
    const expense = await financialService.getExpenseById(req.params.id);
    await financialService.approveExpense(req.params.id, req.session.memberId);
    await logAction(req.session.memberId, 'expense_approved', 'expenses', req.params.id);

    // Notificar solicitante sobre aprovacao
    if (expense && expense.created_by) {
      try {
        await notifService.create({
          memberId: expense.created_by,
          type: 'financial',
          title: 'Despesa Aprovada',
          message: `Sua despesa "${expense.description}" foi aprovada.`,
          link: `/financial/expenses/${req.params.id}`
        });
      } catch (notifErr) {
        console.error('Notification error (approve):', notifErr);
      }
    }

    res.redirect(`/financial/expenses/${req.params.id}`);
  } catch (err) {
    console.error('Approve expense error:', err);
    res.redirect(`/financial/expenses/${req.params.id}`);
  }
};

exports.rejectExpense = async (req, res) => {
  try {
    const expense = await financialService.getExpenseById(req.params.id);
    await financialService.rejectExpense(req.params.id, req.session.memberId, req.body.rejected_reason || req.body.reason);
    await logAction(req.session.memberId, 'expense_rejected', 'expenses', req.params.id);

    // Notificar solicitante sobre rejeicao
    if (expense && expense.created_by) {
      try {
        await notifService.create({
          memberId: expense.created_by,
          type: 'financial',
          title: 'Despesa Rejeitada',
          message: `Sua despesa "${expense.description}" foi rejeitada.${req.body.rejected_reason || req.body.reason ? ' Motivo: ' + (req.body.rejected_reason || req.body.reason) : ''}`,
          link: `/financial/expenses/${req.params.id}`
        });
      } catch (notifErr) {
        console.error('Notification error (reject):', notifErr);
      }
    }

    res.redirect(`/financial/expenses/${req.params.id}`);
  } catch (err) {
    console.error('Reject expense error:', err);
    res.redirect(`/financial/expenses/${req.params.id}`);
  }
};

exports.transparency = async (req, res) => {
  try {
    const data = await financialService.getTransparencyData(req.session.chapterId);
    res.render('financial/transparency', {
      activePage: 'transparency',
      breadcrumbs: [{ label: 'Financeiro', url: '/financial' }, { label: 'Transparencia' }],
      data
    });
  } catch (err) {
    console.error('Transparency error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao carregar painel de transparencia' };
    res.redirect('/dashboard');
  }
};

exports.costCenterList = async (req, res) => {
  try {
    const events = await financialService.getEventsWithCosts(req.session.chapterId);
    res.render('financial/cost-center-list', {
      activePage: 'financial',
      breadcrumbs: [{ label: 'Financeiro', url: '/financial' }, { label: 'Centro de Custo' }],
      events
    });
  } catch (err) {
    console.error('Cost center list error:', err);
    res.redirect('/financial');
  }
};

exports.costCenterDetail = async (req, res) => {
  try {
    const data = await financialService.getEventCostCenter(req.session.chapterId, req.params.eventId);
    if (!data.event) {
      req.session.toast = { type: 'error', message: 'Evento nao encontrado' };
      return res.redirect('/financial/cost-center');
    }
    res.render('financial/cost-center-detail', {
      activePage: 'financial',
      breadcrumbs: [
        { label: 'Financeiro', url: '/financial' },
        { label: 'Centro de Custo', url: '/financial/cost-center' },
        { label: data.event.title }
      ],
      data
    });
  } catch (err) {
    console.error('Cost center detail error:', err);
    res.redirect('/financial/cost-center');
  }
};

exports.budgets = async (req, res) => {
  try {
    const now = new Date();
    const month = parseInt(req.query.month || now.getMonth() + 1);
    const year = parseInt(req.query.year || now.getFullYear());
    const referenceMonth = `${year}-${String(month).padStart(2, '0')}`;

    const budgets = await financialService.getBudgets(req.session.chapterId, referenceMonth);

    res.render('financial/budgets', {
      activePage: 'financial',
      breadcrumbs: [{ label: 'Financeiro', url: '/financial' }, { label: 'Orcamentos' }],
      budgets,
      categories: appConfig.financial.expenseCategories,
      month, year
    });
  } catch (err) {
    console.error('Budgets error:', err);
    res.redirect('/financial');
  }
};

exports.saveBudget = async (req, res) => {
  try {
    const { category, month, year, amount } = req.body;
    const referenceMonth = `${year}-${String(parseInt(month)).padStart(2, '0')}`;
    const parsedAmount = parseFloat((amount || '0').replace(/\./g, '').replace(',', '.'));
    await financialService.saveBudget(req.session.chapterId, category, referenceMonth, parsedAmount);
    await logAction(req.session.memberId, 'budget_saved', 'budgets', null, { category, referenceMonth, amount });
    res.redirect(`/financial/budgets?month=${month}&year=${year}`);
  } catch (err) {
    console.error('Save budget error:', err);
    res.redirect('/financial/budgets');
  }
};
