const disciplineService = require('./discipline.service');
const notifService = require('../notifications/notifications.service');

exports.list = async (req, res) => {
  try {
    const { type, member_id, page } = req.query;
    const result = await disciplineService.listWarnings(req.session.chapterId, {
      type, memberId: member_id, page: parseInt(page) || 1
    });
    const members = await disciplineService.getActiveMembers(req.session.chapterId);

    res.render('discipline/list', {
      activePage: 'discipline',
      breadcrumbs: [{ label: 'Disciplina', url: '/discipline' }],
      ...result,
      members,
      filters: { type, member_id }
    });
  } catch (err) {
    console.error('Discipline list error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao carregar advertencias' };
    res.redirect('/dashboard');
  }
};

exports.newForm = async (req, res) => {
  try {
    const members = await disciplineService.getActiveMembers(req.session.chapterId);
    res.render('discipline/form', {
      activePage: 'discipline',
      breadcrumbs: [
        { label: 'Disciplina', url: '/discipline' },
        { label: 'Nova Ocorrencia' }
      ],
      members,
      warning: null,
      preselectedMember: req.query.member_id || null
    });
  } catch (err) {
    console.error('Discipline form error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao carregar formulario' };
    res.redirect('/discipline');
  }
};

exports.create = async (req, res) => {
  try {
    await disciplineService.create({
      chapter_id: req.session.chapterId,
      member_id: req.body.member_id,
      issued_by: req.session.memberId,
      type: req.body.type,
      reason: req.body.reason,
      details: req.body.details,
      suspended_until: req.body.suspended_until || null
    });

    // Notificar membro sobre ocorrencia
    try {
      const typeLabels = { advertencia: 'Advertencia', suspensao: 'Suspensao', multa: 'Multa', expulsao: 'Expulsao' };
      await notifService.create({
        memberId: req.body.member_id,
        type: 'discipline',
        title: `${typeLabels[req.body.type] || 'Ocorrencia'} Registrada`,
        message: req.body.reason || 'Uma ocorrencia disciplinar foi registrada em seu nome.',
        link: '/discipline'
      });
    } catch (notifErr) {
      console.error('Notification error (discipline):', notifErr);
    }

    req.session.toast = { type: 'success', message: 'Ocorrencia registrada com sucesso' };
    res.redirect('/discipline');
  } catch (err) {
    console.error('Discipline create error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao registrar ocorrencia' };
    res.redirect('/discipline/new');
  }
};

exports.view = async (req, res) => {
  try {
    const warning = await disciplineService.getById(req.params.id);
    if (!warning) {
      req.session.toast = { type: 'error', message: 'Ocorrencia nao encontrada' };
      return res.redirect('/discipline');
    }

    res.render('discipline/view', {
      activePage: 'discipline',
      breadcrumbs: [
        { label: 'Disciplina', url: '/discipline' },
        { label: 'Detalhes' }
      ],
      warning
    });
  } catch (err) {
    console.error('Discipline view error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao carregar ocorrencia' };
    res.redirect('/discipline');
  }
};

exports.resolve = async (req, res) => {
  try {
    await disciplineService.resolve(req.params.id, req.session.memberId, req.body.resolution_notes);
    req.session.toast = { type: 'success', message: 'Ocorrencia resolvida com sucesso' };
    res.redirect('/discipline/' + req.params.id);
  } catch (err) {
    console.error('Discipline resolve error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao resolver ocorrencia' };
    res.redirect('/discipline/' + req.params.id);
  }
};
