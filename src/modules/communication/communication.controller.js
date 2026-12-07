const commService = require('./communication.service');
const notifService = require('../notifications/notifications.service');
const { logAction } = require('../../utils/audit');

exports.list = async (req, res) => {
  try {
    const { page = 1 } = req.query;
    const result = await commService.listCommunications(req.session.chapterId, { page: parseInt(page) });

    res.render('communication/list', {
      activePage: 'communication',
      breadcrumbs: [{ label: 'Comunicados' }],
      ...result
    });
  } catch (err) {
    console.error('Communications list error:', err);
    res.redirect('/dashboard');
  }
};

exports.view = async (req, res) => {
  try {
    const communication = await commService.getById(req.params.id);
    if (!communication) return res.redirect('/communication');

    await commService.markAsRead(communication.id, req.session.memberId);

    const readStatus = await commService.getReadStatus(communication.id, req.session.chapterId);

    res.render('communication/view', {
      activePage: 'communication',
      breadcrumbs: [{ label: 'Comunicados', url: '/communication' }, { label: communication.title }],
      communication,
      readStatus,
      currentMemberId: req.session.memberId
    });
  } catch (err) {
    console.error('Communication view error:', err);
    res.redirect('/communication');
  }
};

exports.confirmRead = async (req, res) => {
  try {
    await commService.markAsRead(req.params.id, req.session.memberId);
    res.json({ success: true });
  } catch (err) {
    console.error('Confirm read error:', err);
    res.status(500).json({ error: 'Erro ao confirmar leitura' });
  }
};

exports.newForm = (req, res) => {
  res.render('communication/form', {
    activePage: 'communication',
    breadcrumbs: [{ label: 'Comunicados', url: '/communication' }, { label: 'Novo' }]
  });
};

exports.create = async (req, res) => {
  try {
    const comm = await commService.create({
      chapter_id: req.session.chapterId,
      member_id: req.session.memberId,
      ...req.body
    });

    await logAction(req.session.memberId, 'communication_created', 'communications', comm.id);

    // Notificar todos os membros do chapter
    try {
      await notifService.createForChapter({
        chapterId: req.session.chapterId,
        type: 'communication',
        title: 'Novo Comunicado',
        message: comm.title,
        link: `/communication/${comm.id}`,
        excludeMemberId: req.session.memberId
      });
    } catch (notifErr) {
      console.error('Notification error:', notifErr);
    }

    res.redirect(`/communication/${comm.id}`);
  } catch (err) {
    console.error('Create communication error:', err);
    res.redirect('/communication/new');
  }
};

exports.polls = async (req, res) => {
  try {
    const polls = await commService.listPolls(req.session.chapterId);

    // Add user vote info
    for (const poll of polls) {
      poll.userVote = await commService.getUserVote(poll.id, req.session.memberId);
      poll.results = await commService.getPollResults(poll.id);
    }

    res.render('communication/polls', {
      activePage: 'polls',
      breadcrumbs: [{ label: 'Comunicacao', url: '/communication' }, { label: 'Enquetes' }],
      polls
    });
  } catch (err) {
    console.error('Polls error:', err);
    res.redirect('/communication');
  }
};

exports.newPoll = (req, res) => {
  res.render('communication/poll-form', {
    activePage: 'polls',
    breadcrumbs: [{ label: 'Enquetes', url: '/communication/polls' }, { label: 'Nova Enquete' }]
  });
};

exports.createPoll = async (req, res) => {
  try {
    const poll = await commService.createPoll({
      chapter_id: req.session.chapterId,
      author_id: req.session.memberId,
      question: req.body.question,
      options: req.body.options || [],
      ends_at: req.body.ends_at || req.body.expires_at || null
    });

    await logAction(req.session.memberId, 'poll_created', 'polls', poll.id);
    res.redirect('/communication/polls');
  } catch (err) {
    console.error('Create poll error:', err);
    res.redirect('/communication/polls/new');
  }
};

exports.vote = async (req, res) => {
  try {
    const { option_index } = req.body;
    await commService.vote(req.params.id, req.session.memberId, parseInt(option_index));
    res.redirect('/communication/polls');
  } catch (err) {
    console.error('Vote error:', err);
    res.redirect('/communication/polls');
  }
};
