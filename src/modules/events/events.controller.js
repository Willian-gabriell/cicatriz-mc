const eventsService = require('./events.service');
const { logAction } = require('../../utils/audit');

exports.list = async (req, res) => {
  try {
    const { page = 1, type, upcoming = 'true' } = req.query;
    const result = await eventsService.list(req.session.chapterId, {
      page: parseInt(page), type, upcoming
    });

    res.render('events/list', {
      activePage: 'events',
      breadcrumbs: [{ label: 'Eventos' }],
      ...result,
      filters: { type, upcoming }
    });
  } catch (err) {
    console.error('Events list error:', err);
    res.redirect('/dashboard');
  }
};

exports.view = async (req, res) => {
  try {
    const event = await eventsService.getById(req.params.id);
    if (!event) return res.redirect('/events');

    const attendees = await eventsService.getAttendees(event.id);
    const userAttendance = attendees.find(a => a.member_id === req.session.memberId);

    res.render('events/view', {
      activePage: 'events',
      breadcrumbs: [{ label: 'Eventos', url: '/events' }, { label: event.title }],
      event,
      attendees,
      userAttendance
    });
  } catch (err) {
    console.error('Event view error:', err);
    res.redirect('/events');
  }
};

exports.newForm = (req, res) => {
  res.render('events/form', {
    activePage: 'events',
    breadcrumbs: [{ label: 'Eventos', url: '/events' }, { label: 'Novo Evento' }],
    editEvent: null
  });
};

exports.create = async (req, res) => {
  try {
    const event = await eventsService.create({
      chapter_id: req.session.chapterId,
      created_by: req.session.memberId,
      ...req.body
    }, req.file);

    await logAction(req.session.memberId, 'event_created', 'events', event.id, { title: event.title });
    res.redirect(`/events/${event.id}`);
  } catch (err) {
    console.error('Create event error:', err);
    res.redirect('/events/new');
  }
};

exports.editForm = async (req, res) => {
  try {
    const editEvent = await eventsService.getById(req.params.id);
    if (!editEvent) return res.redirect('/events');

    res.render('events/form', {
      activePage: 'events',
      breadcrumbs: [{ label: 'Eventos', url: '/events' }, { label: 'Editar' }],
      editEvent
    });
  } catch (err) {
    console.error('Edit event form error:', err);
    res.redirect('/events');
  }
};

exports.update = async (req, res) => {
  try {
    const current = await eventsService.getById(req.params.id);
    await eventsService.update(req.params.id, {
      ...req.body,
      current_cover_url: current?.cover_url
    }, req.file);

    await logAction(req.session.memberId, 'event_updated', 'events', req.params.id);
    res.redirect(`/events/${req.params.id}`);
  } catch (err) {
    console.error('Update event error:', err);
    res.redirect(`/events/${req.params.id}/edit`);
  }
};

exports.toggleAttendance = async (req, res) => {
  try {
    const { status = 'confirmado' } = req.body;
    await eventsService.toggleAttendance(req.params.id, req.session.memberId, status);
    res.redirect(`/events/${req.params.id}`);
  } catch (err) {
    console.error('Toggle attendance error:', err);
    res.redirect(`/events/${req.params.id}`);
  }
};

exports.checkin = async (req, res) => {
  try {
    const { member_id } = req.body;
    await eventsService.checkin(req.params.id, member_id);
    res.redirect(`/events/${req.params.id}`);
  } catch (err) {
    console.error('Checkin error:', err);
    res.redirect(`/events/${req.params.id}`);
  }
};

exports.remove = async (req, res) => {
  try {
    await eventsService.remove(req.params.id);
    await logAction(req.session.memberId, 'event_deleted', 'events', req.params.id);
    res.redirect('/events');
  } catch (err) {
    console.error('Delete event error:', err);
    res.redirect('/events');
  }
};
