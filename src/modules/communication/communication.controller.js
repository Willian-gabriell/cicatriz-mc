const commService = require('./communication.service');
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
    const comm = await commService.getById(req.params.id);
    if (!comm) return res.redirect('/communication');

    await commService.markAsRead(comm.id, req.session.memberId);

    res.render('communication/view', {
      activePage: 'communication',
      breadcrumbs: [{ label: 'Comunicados', url: '/communication' }, { label: comm.title }],
      comm
    });
  } catch (err) {
    console.error('Communication view error:', err);
    res.redirect('/communication');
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
