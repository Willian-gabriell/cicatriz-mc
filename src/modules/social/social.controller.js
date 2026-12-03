const socialService = require('./social.service');
const { logAction } = require('../../utils/audit');

exports.timeline = async (req, res) => {
  try {
    const { page = 1 } = req.query;
    const result = await socialService.getTimeline(req.session.chapterId, { page: parseInt(page) });

    // Check likes for current user
    for (const post of result.posts) {
      post.userLiked = await socialService.hasLiked(post.id, req.session.memberId);
    }

    res.render('social/timeline', {
      activePage: 'social',
      breadcrumbs: [{ label: 'Timeline' }],
      ...result
    });
  } catch (err) {
    console.error('Timeline error:', err);
    res.redirect('/dashboard');
  }
};

exports.newPost = (req, res) => {
  res.render('social/new-post', {
    activePage: 'social',
    breadcrumbs: [{ label: 'Timeline', url: '/social' }, { label: 'Nova Postagem' }]
  });
};

exports.createPost = async (req, res) => {
  try {
    const { content } = req.body;
    if (!content && (!req.files || req.files.length === 0)) {
      return res.redirect('/social/new');
    }

    await socialService.createPost(req.session.chapterId, req.session.memberId, content, 'texto', req.files);
    res.redirect('/social');
  } catch (err) {
    console.error('Create post error:', err);
    res.redirect('/social/new');
  }
};

exports.viewPost = async (req, res) => {
  try {
    const post = await socialService.getPostById(req.params.id);
    if (!post) return res.redirect('/social');

    post.userLiked = await socialService.hasLiked(post.id, req.session.memberId);
    const comments = await socialService.getComments(post.id);

    res.render('social/post', {
      activePage: 'social',
      breadcrumbs: [{ label: 'Timeline', url: '/social' }, { label: 'Postagem' }],
      post,
      comments
    });
  } catch (err) {
    console.error('View post error:', err);
    res.redirect('/social');
  }
};

exports.toggleLike = async (req, res) => {
  try {
    await socialService.toggleLike(req.params.id, req.session.memberId);
    // If AJAX
    if (req.headers['x-requested-with'] === 'XMLHttpRequest') {
      const post = await socialService.getPostById(req.params.id);
      const liked = await socialService.hasLiked(req.params.id, req.session.memberId);
      return res.json({ likes: post.likes_count, liked });
    }
    res.redirect('back');
  } catch (err) {
    console.error('Toggle like error:', err);
    res.redirect('back');
  }
};

exports.addComment = async (req, res) => {
  try {
    const { content } = req.body;
    if (!content) return res.redirect(`/social/post/${req.params.id}`);

    await socialService.addComment(req.params.id, req.session.memberId, content);
    res.redirect(`/social/post/${req.params.id}`);
  } catch (err) {
    console.error('Add comment error:', err);
    res.redirect(`/social/post/${req.params.id}`);
  }
};

exports.deletePost = async (req, res) => {
  try {
    const post = await socialService.getPostById(req.params.id);
    if (!post) return res.redirect('/social');

    // Only author or admin can delete
    const canDelete = post.member_id === req.session.memberId ||
      res.locals.member?.role_permissions?.all ||
      res.locals.member?.role_permissions?.social;

    if (!canDelete) return res.redirect('/social');

    await socialService.deletePost(req.params.id);
    await logAction(req.session.memberId, 'post_deleted', 'posts', req.params.id);
    res.redirect('/social');
  } catch (err) {
    console.error('Delete post error:', err);
    res.redirect('/social');
  }
};
