const express = require('express');
const router = express.Router();
const { requireAuth, loadMember, requirePermission } = require('../../middleware/auth');
const { uploadImage } = require('../../middleware/upload');
const eventsController = require('./events.controller');

router.use(requireAuth, loadMember);

router.get('/events', eventsController.list);
router.get('/events/new', requirePermission('events', 'create'), eventsController.newForm);
router.post('/events/new', requirePermission('events', 'create'), uploadImage.single('cover'), eventsController.create);
router.get('/events/:id', eventsController.view);
router.get('/events/:id/edit', requirePermission('events', 'edit'), eventsController.editForm);
router.post('/events/:id/edit', requirePermission('events', 'edit'), uploadImage.single('cover'), eventsController.update);
router.post('/events/:id/attend', eventsController.toggleAttendance);
router.post('/events/:id/checkin', requirePermission('events', 'edit'), eventsController.checkin);
router.get('/events/:id/qr', requirePermission('events', 'edit'), eventsController.qrCheckin);
router.get('/events/:id/qr-checkin', eventsController.selfCheckin);
router.post('/events/:id/delete', requirePermission('events', 'delete'), eventsController.remove);

// Gallery
router.post('/events/:id/photos', uploadImage.array('photos', 10), eventsController.uploadPhotos);
router.delete('/events/:id/photos/:photoId', eventsController.deletePhoto);

module.exports = router;
