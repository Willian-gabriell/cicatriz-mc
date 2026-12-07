const express = require('express');
const router = express.Router();
const { requireAuth, loadMember } = require('../../middleware/auth');
const { uploadMedia } = require('../../middleware/upload');
const socialController = require('./social.controller');

router.use(requireAuth, loadMember);

// Timeline
router.get('/social', socialController.timeline);

// New post
router.get('/social/new', socialController.newPost);
router.post('/social/new', uploadMedia.array('media', 10), socialController.createPost);

// View post
router.get('/social/post/:id', socialController.viewPost);

// Like
router.post('/social/post/:id/like', socialController.toggleLike);

// Comment
router.post('/social/post/:id/comment', socialController.addComment);

// Pin/Unpin
router.post('/social/post/:id/pin', socialController.togglePin);

// Delete post
router.post('/social/post/:id/delete', socialController.deletePost);

// Delete comment
router.post('/social/comment/:commentId/delete', socialController.deleteComment);

module.exports = router;
