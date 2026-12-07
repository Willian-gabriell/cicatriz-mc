const socialService = require('./social.service');
const { logAction } = require('../../utils/audit');
const notifService = require('../notifications/notifications.service');

exports.timeline = async (req, res) => {
  try {
    const { page = 1 } = req.query;
    const result = await socialService.getTimeline(req.session.chapterId, { page: parseInt(page) });

    // Check likes for current user + parse media_url
    for (const post of result.posts) {
      post.user_liked = await socialService.hasLiked(post.id, req.session.memberId);
      if (post.media_url && typeof post.media_url === 'string') {
        try { post.media_url = JSON.parse(post.media_url); } catch(e) { post.media_url = []; }
      }
      if (!Array.isArray(post.media_url)) post.media_url = [];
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

    post.user_liked = await socialService.hasLiked(post.id, req.session.memberId);
    if (post.media_url && typeof post.media_url === 'string') {
      try { post.media_url = JSON.parse(post.media_url); } catch(e) { post.media_url = []; }
    }
    if (!Array.isArray(post.media_url)) post.media_url = [];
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
      return res.json({ likes_count: post.likes_count, liked });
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

    // Notificar autor do post sobre novo comentario
    try {
      const post = await socialService.getPostById(req.params.id);
      if (post && post.author_id && post.author_id !== req.session.memberId) {
        await notifService.create({
          memberId: post.author_id,
          type: 'social',
          title: 'Novo Comentario',
          message: content.length > 80 ? content.substring(0, 80) + '...' : content,
          link: `/social/post/${req.params.id}`
        });
      }
    } catch (notifErr) {
      console.error('Notification error (comment):', notifErr);
    }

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

    const isAuthor = post.author_id === req.session.memberId;
    const myLevel = res.locals.member?.role_level || 999;
    const hasAllPerms = res.locals.member?.role_permissions?.all === true;
    // Can delete: author of the post, OR someone with higher hierarchy (lower level number, up to Sergeant of Arms level 40)
    const canDelete = isAuthor || hasAllPerms || (myLevel <= 40);

    if (!canDelete) {
      req.session.toast = { type: 'error', message: 'Voce nao tem permissao para excluir esta publicacao.' };
      return res.redirect('/social');
    }

    await socialService.deletePost(req.params.id);
    await logAction(req.session.memberId, 'post_deleted', 'posts', req.params.id);
    req.session.toast = { type: 'success', message: 'Publicacao excluida com sucesso.' };
    res.redirect('/social');
  } catch (err) {
    console.error('Delete post error:', err);
    res.redirect('/social');
  }
};

exports.togglePin = async (req, res) => {
  try {
    const post = await socialService.getPostById(req.params.id);
    if (!post) return res.redirect('/social');

    const myLevel = res.locals.member?.role_level || 999;
    const hasAllPerms = res.locals.member?.role_permissions?.all === true;
    if (!hasAllPerms && myLevel > 40) {
      req.session.toast = { type: 'error', message: 'Apenas a diretoria pode fixar publicacoes.' };
      return res.redirect('/social');
    }

    const updated = await socialService.togglePin(req.params.id);
    await logAction(req.session.memberId, updated.is_pinned ? 'post_pinned' : 'post_unpinned', 'posts', req.params.id);
    req.session.toast = { type: 'success', message: updated.is_pinned ? 'Publicacao fixada no topo!' : 'Publicacao desafixada.' };
    res.redirect('/social');
  } catch (err) {
    console.error('Toggle pin error:', err);
    res.redirect('/social');
  }
};

exports.deleteComment = async (req, res) => {
  try {
    const comment = await socialService.getCommentById(req.params.commentId);
    if (!comment) return res.redirect('back');

    const isAuthor = comment.author_id === req.session.memberId;
    const myLevel = res.locals.member?.role_level || 999;
    const hasAllPerms = res.locals.member?.role_permissions?.all === true;
    const canDelete = isAuthor || hasAllPerms || (myLevel <= 40);

    if (!canDelete) {
      req.session.toast = { type: 'error', message: 'Voce nao tem permissao para excluir este comentario.' };
      return res.redirect('back');
    }

    await socialService.deleteComment(req.params.commentId);
    req.session.toast = { type: 'success', message: 'Comentario excluido.' };
    res.redirect(`/social/post/${comment.post_id}`);
  } catch (err) {
    console.error('Delete comment error:', err);
    res.redirect('back');
  }
};
