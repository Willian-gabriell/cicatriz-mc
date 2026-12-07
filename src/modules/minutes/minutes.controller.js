const minutesService = require('./minutes.service');
const notifService = require('../notifications/notifications.service');
const { logAction } = require('../../utils/audit');

exports.list = async (req, res) => {
  try {
    const { page = 1 } = req.query;
    const result = await minutesService.list(req.session.chapterId, { page: parseInt(page) });

    res.render('minutes/list', {
      activePage: 'minutes',
      breadcrumbs: [{ label: 'Atas de Reuniao' }],
      ...result
    });
  } catch (err) {
    console.error('Minutes list error:', err);
    res.redirect('/dashboard');
  }
};

exports.view = async (req, res) => {
  try {
    const minute = await minutesService.getById(req.params.id);
    if (!minute) return res.redirect('/minutes');

    const attendees = await minutesService.getAttendeeDetails(minute.attendees);

    res.render('minutes/view', {
      activePage: 'minutes',
      breadcrumbs: [{ label: 'Atas de Reuniao', url: '/minutes' }, { label: minute.title }],
      minute,
      attendees
    });
  } catch (err) {
    console.error('Minutes view error:', err);
    res.redirect('/minutes');
  }
};

exports.newForm = async (req, res) => {
  try {
    const [events, members] = await Promise.all([
      minutesService.getChapterEvents(req.session.chapterId),
      minutesService.getChapterMembers(req.session.chapterId)
    ]);

    res.render('minutes/form', {
      activePage: 'minutes',
      breadcrumbs: [{ label: 'Atas de Reuniao', url: '/minutes' }, { label: 'Nova Ata' }],
      minute: null,
      events,
      members
    });
  } catch (err) {
    console.error('Minutes new form error:', err);
    res.redirect('/minutes');
  }
};

exports.create = async (req, res) => {
  try {
    const rawAttendees = Array.isArray(req.body.attendees) ? req.body.attendees : (req.body.attendees ? [req.body.attendees] : []);
    const attendees = rawAttendees.filter(a => a && a.trim() !== '');

    const minute = await minutesService.create({
      chapter_id: req.session.chapterId,
      author_id: req.session.memberId,
      title: req.body.title,
      content: req.body.content,
      event_id: req.body.event_id || null,
      attendees
    });

    await logAction(req.session.memberId, 'minute_created', 'meeting_minutes', minute.id);

    try {
      await notifService.createForChapter({
        chapterId: req.session.chapterId,
        type: 'sistema',
        title: 'Nova Ata de Reuniao',
        message: minute.title,
        link: `/minutes/${minute.id}`,
        excludeMemberId: req.session.memberId
      });
    } catch (notifErr) {
      console.error('Notification error:', notifErr);
    }

    req.session.toast = { type: 'success', message: 'Ata criada com sucesso!' };
    res.redirect(`/minutes/${minute.id}`);
  } catch (err) {
    console.error('Create minute error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao criar ata' };
    res.redirect('/minutes/new');
  }
};

exports.editForm = async (req, res) => {
  try {
    const minute = await minutesService.getById(req.params.id);
    if (!minute) return res.redirect('/minutes');

    const [events, members] = await Promise.all([
      minutesService.getChapterEvents(req.session.chapterId),
      minutesService.getChapterMembers(req.session.chapterId)
    ]);

    res.render('minutes/form', {
      activePage: 'minutes',
      breadcrumbs: [{ label: 'Atas de Reuniao', url: '/minutes' }, { label: 'Editar Ata' }],
      minute,
      events,
      members
    });
  } catch (err) {
    console.error('Minutes edit form error:', err);
    res.redirect('/minutes');
  }
};

exports.update = async (req, res) => {
  try {
    const rawAttendees = Array.isArray(req.body.attendees) ? req.body.attendees : (req.body.attendees ? [req.body.attendees] : []);
    const attendees = rawAttendees.filter(a => a && a.trim() !== '');

    await minutesService.update(req.params.id, {
      title: req.body.title,
      content: req.body.content,
      event_id: req.body.event_id || null,
      attendees
    });

    await logAction(req.session.memberId, 'minute_updated', 'meeting_minutes', req.params.id);

    req.session.toast = { type: 'success', message: 'Ata atualizada com sucesso!' };
    res.redirect(`/minutes/${req.params.id}`);
  } catch (err) {
    console.error('Update minute error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao atualizar ata' };
    res.redirect(`/minutes/${req.params.id}/edit`);
  }
};

exports.delete = async (req, res) => {
  try {
    await minutesService.delete(req.params.id);
    await logAction(req.session.memberId, 'minute_deleted', 'meeting_minutes', req.params.id);

    req.session.toast = { type: 'success', message: 'Ata excluida com sucesso!' };
    res.redirect('/minutes');
  } catch (err) {
    console.error('Delete minute error:', err);
    res.redirect('/minutes');
  }
};
