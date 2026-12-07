const boletosService = require('./boletos.service');
const { logAction } = require('../../utils/audit');
const notifService = require('../notifications/notifications.service');

exports.list = async (req, res) => {
  try {
    const now = new Date();
    const { page = 1, status, month = now.getMonth() + 1, year = now.getFullYear(), search } = req.query;

    const result = await boletosService.list(req.session.chapterId, {
      page: parseInt(page), status, month, year, search
    });

    const stats = await boletosService.getStats(req.session.chapterId, month, year);

    res.render('boletos/list', {
      activePage: 'boletos',
      breadcrumbs: [{ label: 'Boletos' }],
      ...result,
      stats,
      filters: { status, month, year, search }
    });
  } catch (err) {
    console.error('Boletos list error:', err);
    res.redirect('/dashboard');
  }
};

exports.view = async (req, res) => {
  try {
    const contribution = await boletosService.getById(req.params.id);
    if (!contribution) return res.redirect('/boletos');

    res.render('boletos/view', {
      activePage: 'boletos',
      breadcrumbs: [{ label: 'Boletos', url: '/boletos' }, { label: contribution.reference_month }],
      contribution
    });
  } catch (err) {
    console.error('Boleto view error:', err);
    res.redirect('/boletos');
  }
};

exports.generateForm = async (req, res) => {
  res.render('boletos/generate', {
    activePage: 'boletos',
    breadcrumbs: [{ label: 'Boletos', url: '/boletos' }, { label: 'Gerar Boletos' }],
    result: null,
    error: null
  });
};

exports.generate = async (req, res) => {
  try {
    const { month, year, amount, due_date } = req.body;

    if (!month || !year || !amount || !due_date) {
      return res.render('boletos/generate', {
        activePage: 'boletos',
        breadcrumbs: [{ label: 'Boletos', url: '/boletos' }, { label: 'Gerar Boletos' }],
        result: null,
        error: 'Preencha todos os campos'
      });
    }

    const result = await boletosService.generateBoletos(
      req.session.chapterId,
      parseInt(month), parseInt(year),
      parseFloat(amount), due_date
    );

    await logAction(req.session.memberId, 'boletos_generated', 'contributions', null, {
      month, year, success: result.success, errors: result.errors.length
    });

    // Notificar membros sobre novos boletos gerados
    try {
      await notifService.createForChapter({
        chapterId: req.session.chapterId,
        type: 'boleto',
        title: 'Novo Boleto Disponivel',
        message: `Boleto de mensalidade ${String(month).padStart(2,'0')}/${year} foi gerado. Valor: R$ ${parseFloat(amount).toFixed(2).replace('.', ',')}`,
        link: '/boletos',
        excludeMemberId: req.session.memberId
      });
    } catch (notifErr) {
      console.error('Notification error (boletos):', notifErr);
    }

    res.render('boletos/generate', {
      activePage: 'boletos',
      breadcrumbs: [{ label: 'Boletos', url: '/boletos' }, { label: 'Gerar Boletos' }],
      result,
      error: null
    });
  } catch (err) {
    console.error('Generate boletos error:', err);
    res.render('boletos/generate', {
      activePage: 'boletos',
      breadcrumbs: [{ label: 'Boletos', url: '/boletos' }, { label: 'Gerar Boletos' }],
      result: null,
      error: err.message
    });
  }
};

exports.manualConfirm = async (req, res) => {
  try {
    const contribution = await boletosService.getById(req.params.id);
    await boletosService.manualConfirm(req.params.id);
    await logAction(req.session.memberId, 'payment_manual_confirm', 'contributions', req.params.id);

    // Notificar membro que pagamento foi confirmado
    if (contribution && contribution.member_id) {
      try {
        await notifService.create({
          memberId: contribution.member_id,
          type: 'boleto',
          title: 'Pagamento Confirmado',
          message: `Seu pagamento de ${contribution.reference_month} foi confirmado manualmente.`,
          link: `/boletos/${req.params.id}`
        });
      } catch (notifErr) {
        console.error('Notification error (manual confirm):', notifErr);
      }
    }

    res.redirect(`/boletos/${req.params.id}`);
  } catch (err) {
    console.error('Manual confirm error:', err);
    res.redirect(`/boletos/${req.params.id}`);
  }
};

exports.cancel = async (req, res) => {
  try {
    await boletosService.cancelPayment(req.params.id);
    await logAction(req.session.memberId, 'payment_cancelled', 'contributions', req.params.id);
    res.redirect('/boletos');
  } catch (err) {
    console.error('Cancel payment error:', err);
    res.redirect(`/boletos/${req.params.id}`);
  }
};
