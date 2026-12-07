const eventsService = require('./events.service');
const { logAction } = require('../../utils/audit');
const { uploadFile, deleteFile } = require('../../config/storage');
const { compressImage } = require('../../middleware/upload');
const notifService = require('../notifications/notifications.service');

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
    const photos = await eventsService.getPhotos(event.id);

    res.render('events/view', {
      activePage: 'events',
      breadcrumbs: [{ label: 'Eventos', url: '/events' }, { label: event.title }],
      event,
      attendees,
      userAttendance,
      photos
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
    event: null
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

    // Notificar chapter sobre novo evento
    try {
      await notifService.createForChapter({
        chapterId: req.session.chapterId,
        type: 'evento',
        title: 'Novo Evento',
        message: `${event.title} — confirme sua presenca!`,
        link: `/events/${event.id}`,
        excludeMemberId: req.session.memberId
      });
    } catch (notifErr) {
      console.error('Notification error (event):', notifErr);
    }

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
      event: editEvent
    });
  } catch (err) {
    console.error('Edit event form error:', err);
    res.redirect('/events');
  }
};

exports.update = async (req, res) => {
  try {
    await eventsService.update(req.params.id, req.body, req.file);

    await logAction(req.session.memberId, 'event_updated', 'events', req.params.id);
    res.redirect(`/events/${req.params.id}`);
  } catch (err) {
    console.error('Update event error:', err);
    res.redirect(`/events/${req.params.id}/edit`);
  }
};

exports.toggleAttendance = async (req, res) => {
  try {
    await eventsService.toggleAttendance(req.params.id, req.session.memberId);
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

// QR Code - gera dados para check-in
exports.qrCheckin = async (req, res) => {
  try {
    const eventId = req.params.id;
    const event = await eventsService.getById(eventId);
    if (!event) return res.status(404).json({ error: 'Evento nao encontrado' });

    // URL de check-in que o QR aponta
    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const checkinUrl = `${baseUrl}/events/${eventId}/qr-checkin`;

    res.json({
      success: true,
      event: { id: event.id, title: event.title },
      checkinUrl,
      qrData: checkinUrl
    });
  } catch (err) {
    console.error('QR checkin error:', err);
    res.status(500).json({ error: 'Erro ao gerar QR Code' });
  }
};

// Self check-in via QR Code (membro logado escaneia o QR)
exports.selfCheckin = async (req, res) => {
  try {
    const eventId = req.params.id;
    const memberId = req.session.memberId;

    if (!memberId) {
      req.session.toast = { type: 'error', message: 'Faca login para realizar o check-in' };
      return res.redirect(`/login?redirect=/events/${eventId}/qr-checkin`);
    }

    // Primeiro confirmar presenca se nao confirmou
    try {
      await eventsService.toggleAttendance(eventId, memberId);
    } catch (e) {
      // Ja confirmou, ok
    }

    // Realizar check-in
    await eventsService.checkin(eventId, memberId);

    req.session.toast = { type: 'success', message: 'Check-in realizado com sucesso!' };
    res.redirect(`/events/${eventId}`);
  } catch (err) {
    console.error('Self checkin error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao realizar check-in' };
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

// ===== Gallery =====

exports.uploadPhotos = async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'Nenhuma foto enviada' });
    }

    const uploaded = [];
    for (const file of req.files) {
      const compressed = await compressImage(file.buffer, {
        maxWidth: 1920,
        maxHeight: 1920,
        quality: 85,
      });

      const { key, url } = await uploadFile(compressed, file.originalname, 'event_photo');

      const photo = await eventsService.addPhoto({
        eventId: req.params.id,
        memberId: req.session.memberId,
        photoUrl: url,
        storageKey: key,
        caption: req.body.caption || null,
      });

      uploaded.push(photo);
    }

    res.json({ success: true, photos: uploaded });
  } catch (err) {
    console.error('Upload photo error:', err);
    res.status(500).json({ error: 'Erro ao enviar foto: ' + err.message });
  }
};

exports.deletePhoto = async (req, res) => {
  try {
    const photo = await eventsService.getPhotoById(req.params.photoId);
    if (!photo) {
      return res.status(404).json({ error: 'Foto nao encontrada' });
    }

    // Apenas o autor ou cargos com level <= 40 podem deletar
    const isAuthor = photo.member_id === req.session.memberId;
    const hasPermission = req.session.roleLevel <= 40 || (req.session.rolePermissions && req.session.rolePermissions.all);

    if (!isAuthor && !hasPermission) {
      return res.status(403).json({ error: 'Sem permissao para deletar esta foto' });
    }

    // Deletar do R2
    if (photo.storage_key) {
      try {
        await deleteFile(photo.storage_key);
      } catch (storageErr) {
        console.error('Erro ao deletar do R2:', storageErr);
      }
    }

    // Deletar do banco
    await eventsService.deletePhoto(req.params.photoId);

    res.json({ success: true });
  } catch (err) {
    console.error('Delete photo error:', err);
    res.status(500).json({ error: 'Erro ao deletar foto' });
  }
};
