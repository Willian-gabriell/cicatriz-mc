const financialService = require('./financial.service');
const { logAction } = require('../../utils/audit');
const { compressImage } = require('../../middleware/upload');
const appConfig = require('../../config/app');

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

exports.newExpense = (req, res) => {
  res.render('financial/expense-form', {
    activePage: 'expenses',
    breadcrumbs: [{ label: 'Financeiro', url: '/financial' }, { label: 'Despesas', url: '/financial/expenses' }, { label: 'Nova' }],
    categories: appConfig.financial.expenseCategories,
    expense: null,
    error: null
  });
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
    await financialService.approveExpense(req.params.id, req.session.memberId);
    await logAction(req.session.memberId, 'expense_approved', 'expenses', req.params.id);
    res.redirect(`/financial/expenses/${req.params.id}`);
  } catch (err) {
    console.error('Approve expense error:', err);
    res.redirect(`/financial/expenses/${req.params.id}`);
  }
};

exports.rejectExpense = async (req, res) => {
  try {
    await financialService.rejectExpense(req.params.id, req.session.memberId, req.body.rejected_reason || req.body.reason);
    await logAction(req.session.memberId, 'expense_rejected', 'expenses', req.params.id);
    res.redirect(`/financial/expenses/${req.params.id}`);
  } catch (err) {
    console.error('Reject expense error:', err);
    res.redirect(`/financial/expenses/${req.params.id}`);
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
