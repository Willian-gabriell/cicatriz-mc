const express = require('express');
const router = express.Router();
const { requireAuth, loadMember, requirePermission, requireTreasure } = require('../../middleware/auth');
const { uploadImage } = require('../../middleware/upload');
const financialController = require('./financial.controller');

router.use(requireAuth, loadMember);

// Overview
router.get('/financial', requirePermission('financial', 'view'), financialController.overview);

// Cash flow
router.get('/financial/cashflow', requirePermission('financial', 'view'), financialController.cashflow);

// Expenses
router.get('/financial/expenses', requirePermission('financial', 'view'), financialController.expenses);
router.get('/financial/expenses/new', requirePermission('financial', 'create'), financialController.newExpense);
router.post('/financial/expenses/new', requirePermission('financial', 'create'), uploadImage.single('receipt'), financialController.createExpense);
router.get('/financial/expenses/:id', requirePermission('financial', 'view'), financialController.viewExpense);

// Expense approval flow
router.post('/financial/expenses/:id/analyze', requireTreasure, financialController.analyzeExpense);
router.post('/financial/expenses/:id/approve', requirePermission('financial', 'approve'), financialController.approveExpense);
router.post('/financial/expenses/:id/reject', requirePermission('financial', 'approve'), financialController.rejectExpense);

// Transparency (all members can see)
router.get('/financial/transparency', financialController.transparency);

// Cost Center
router.get('/financial/cost-center', requirePermission('financial', 'view'), financialController.costCenterList);
router.get('/financial/cost-center/:eventId', requirePermission('financial', 'view'), financialController.costCenterDetail);

// Budgets
router.get('/financial/budgets', requirePermission('financial', 'view'), financialController.budgets);
router.post('/financial/budgets', requirePermission('financial', 'edit'), financialController.saveBudget);

module.exports = router;
