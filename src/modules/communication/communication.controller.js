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
    if (!communication) return res.redirect('/comunicados');

    await commService.markAsRead(communication.id, req.session.memberId);

    const readStatus = await commService.getReadStatus(communication.id, req.session.chapterId);

    res.render('communication/view', {
      activePage: 'communication',
      breadcrumbs: [{ label: 'Comunicados', url: '/comunicados' }, { label: communication.title }],
      communication,
      readStatus,
      currentMemberId: req.session.memberId
    });
  } catch (err) {
    console.error('Communication view error:', err);
    res.redirect('/comunicados');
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
    breadcrumbs: [{ label: 'Comunicados', url: '/comunicados' }, { label: 'Novo' }]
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
        link: `/comunicados/${comm.id}`,
        excludeMemberId: req.session.memberId
      });
    } catch (notifErr) {
      console.error('Notification error:', notifErr);
    }

    res.redirect(`/comunicados/${comm.id}`);
  } catch (err) {
    console.error('Create communication error:', err);
    res.redirect('/comunicados/novo');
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
      breadcrumbs: [{ label: 'Comunicados', url: '/comunicados' }, { label: 'Enquetes' }],
      polls
    });
  } catch (err) {
    console.error('Polls error:', err);
    res.redirect('/comunicados');
  }
};

exports.newPoll = (req, res) => {
  res.render('communication/poll-form', {
    activePage: 'polls',
    breadcrumbs: [{ label: 'Enquetes', url: '/comunicados/enquetes' }, { label: 'Nova Enquete' }]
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

    // Notificar chapter sobre nova enquete
    try {
      await notifService.createForChapter({
        chapterId: req.session.chapterId,
        type: 'communication',
        title: 'Nova Enquete',
        message: poll.question,
        link: '/comunicados/enquetes',
        excludeMemberId: req.session.memberId
      });
    } catch (notifErr) {
      console.error('Notification error (poll):', notifErr);
    }

    res.redirect('/comunicados/enquetes');
  } catch (err) {
    console.error('Create poll error:', err);
    res.redirect('/comunicados/enquetes/nova');
  }
};

exports.vote = async (req, res) => {
  try {
    const { option_index } = req.body;
    await commService.vote(req.params.id, req.session.memberId, parseInt(option_index));
    res.redirect('/comunicados/enquetes');
  } catch (err) {
    console.error('Vote error:', err);
    res.redirect('/comunicados/enquetes');
  }
};

// ===== Atas =====
exports.minutesList = async (req, res) => {
  try {
    const { page = 1 } = req.query;
    const result = await commService.listMinutes(req.session.chapterId, { page: parseInt(page) });

    res.render('communication/minutes-list', {
      activePage: 'minutes',
      breadcrumbs: [{ label: 'Comunicados', url: '/comunicados' }, { label: 'Atas' }],
      ...result
    });
  } catch (err) {
    console.error('Minutes list error:', err);
    res.redirect('/comunicados');
  }
};

exports.minutesNew = async (req, res) => {
  try {
    const members = await commService.getActiveMembers(req.session.chapterId);
    res.render('communication/minutes-form', {
      activePage: 'minutes',
      breadcrumbs: [{ label: 'Atas', url: '/comunicados/atas' }, { label: 'Nova Ata' }],
      minute: null,
      members
    });
  } catch (err) {
    console.error('Minutes new error:', err);
    res.redirect('/comunicados/atas');
  }
};

exports.minutesCreate = async (req, res) => {
  try {
    const { title, meeting_date, meeting_type, content, attendee_ids, decisions } = req.body;
    const minute = await commService.createMinutes({
      chapter_id: req.session.chapterId,
      author_id: req.session.memberId,
      title, meeting_date, meeting_type, content,
      attendee_ids: attendee_ids ? JSON.stringify(Array.isArray(attendee_ids) ? attendee_ids : [attendee_ids]) : null,
      decisions: decisions ? JSON.stringify(decisions.split('\n').filter(d => d.trim())) : null
    });

    await logAction(req.session.memberId, 'minutes_created', 'minutes', minute.id);

    // Notificar chapter sobre nova ata
    try {
      await notifService.createForChapter({
        chapterId: req.session.chapterId,
        type: 'communication',
        title: 'Nova Ata Registrada',
        message: title,
        link: `/comunicados/atas/${minute.id}`,
        excludeMemberId: req.session.memberId
      });
    } catch (notifErr) {
      console.error('Notification error (minutes):', notifErr);
    }

    req.session.toast = { type: 'success', message: 'Ata registrada com sucesso!' };
    res.redirect(`/comunicados/atas/${minute.id}`);
  } catch (err) {
    console.error('Minutes create error:', err);
    res.redirect('/comunicados/atas/nova');
  }
};

exports.minutesView = async (req, res) => {
  try {
    const minute = await commService.getMinutesById(req.params.id);
    if (!minute) return res.redirect('/comunicados/atas');

    const members = await commService.getActiveMembers(req.session.chapterId);
    let attendeeNames = [];
    if (minute.attendee_ids) {
      const ids = typeof minute.attendee_ids === 'string' ? JSON.parse(minute.attendee_ids) : minute.attendee_ids;
      attendeeNames = members.filter(m => ids.includes(m.id));
    }
    let decisions = [];
    if (minute.decisions) {
      decisions = typeof minute.decisions === 'string' ? JSON.parse(minute.decisions) : minute.decisions;
    }

    res.render('communication/minutes-view', {
      activePage: 'minutes',
      breadcrumbs: [{ label: 'Atas', url: '/comunicados/atas' }, { label: minute.title }],
      minute,
      attendeeNames,
      decisions
    });
  } catch (err) {
    console.error('Minutes view error:', err);
    res.redirect('/comunicados/atas');
  }
};

exports.minutesApprove = async (req, res) => {
  try {
    await commService.approveMinutes(req.params.id, req.session.memberId);
    await logAction(req.session.memberId, 'minutes_approved', 'minutes', req.params.id);
    req.session.toast = { type: 'success', message: 'Ata aprovada!' };
    res.redirect(`/comunicados/atas/${req.params.id}`);
  } catch (err) {
    console.error('Minutes approve error:', err);
    res.redirect(`/comunicados/atas/${req.params.id}`);
  }
};

exports.minutesDelete = async (req, res) => {
  try {
    await commService.deleteMinutes(req.params.id);
    await logAction(req.session.memberId, 'minutes_deleted', 'minutes', req.params.id);
    req.session.toast = { type: 'success', message: 'Ata excluida.' };
    res.redirect('/comunicados/atas');
  } catch (err) {
    console.error('Minutes delete error:', err);
    res.redirect('/comunicados/atas');
  }
};
