const { validationResult } = require('express-validator');
const membersService = require('./members.service');
const { logAction } = require('../../utils/audit');
const { compressImage } = require('../../middleware/upload');

exports.list = async (req, res) => {
  try {
    const { page = 1, status, search, role_id } = req.query;
    const result = await membersService.list(req.session.chapterId, {
      page: parseInt(page), status, search, role_id
    });
    const roles = await membersService.getRoles();

    res.render('members/list', {
      activePage: 'members',
      breadcrumbs: [{ label: 'Membros' }],
      ...result,
      roles,
      filters: { status, search, role_id }
    });
  } catch (err) {
    console.error('Members list error:', err);
    res.redirect('/dashboard');
  }
};

exports.view = async (req, res) => {
  try {
    const member = await membersService.getById(req.params.id);
    if (!member) return res.redirect('/members');

    const contributions = await membersService.getContributions(member.id);

    res.render('members/view', {
      activePage: 'members',
      breadcrumbs: [{ label: 'Membros', url: '/members' }, { label: member.nickname || member.full_name }],
      viewMember: member,
      contributions
    });
  } catch (err) {
    console.error('Member view error:', err);
    res.redirect('/members');
  }
};

exports.newForm = async (req, res) => {
  const roles = await membersService.getRoles();
  res.render('members/form', {
    activePage: 'members',
    breadcrumbs: [{ label: 'Membros', url: '/members' }, { label: 'Novo Membro' }],
    editMember: null,
    roles,
    errors: null
  });
};

exports.create = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      const roles = await membersService.getRoles();
      return res.render('members/form', {
        activePage: 'members',
        breadcrumbs: [{ label: 'Membros', url: '/members' }, { label: 'Novo Membro' }],
        editMember: req.body,
        roles,
        errors: errors.array()
      });
    }

    // Check duplicate email
    const existing = await membersService.getByEmail(req.body.email);
    if (existing) {
      const roles = await membersService.getRoles();
      return res.render('members/form', {
        activePage: 'members',
        breadcrumbs: [{ label: 'Membros', url: '/members' }, { label: 'Novo Membro' }],
        editMember: req.body,
        roles,
        errors: [{ msg: 'E-mail ja cadastrado' }]
      });
    }

    let avatarFile = req.file;
    if (avatarFile) {
      avatarFile.buffer = await compressImage(avatarFile.buffer);
    }

    const created = await membersService.create({
      ...req.body,
      chapter_id: req.session.chapterId
    }, avatarFile);

    await logAction(req.session.memberId, 'member_created', 'members', created.id, { name: created.full_name });

    res.redirect(`/members/${created.id}`);
  } catch (err) {
    console.error('Member create error:', err);
    res.redirect('/members/new');
  }
};

exports.editForm = async (req, res) => {
  try {
    const editMember = await membersService.getById(req.params.id);
    if (!editMember) return res.redirect('/members');

    const roles = await membersService.getRoles();
    res.render('members/form', {
      activePage: 'members',
      breadcrumbs: [{ label: 'Membros', url: '/members' }, { label: 'Editar' }],
      editMember,
      roles,
      errors: null
    });
  } catch (err) {
    console.error('Member edit form error:', err);
    res.redirect('/members');
  }
};

exports.update = async (req, res) => {
  try {
    let avatarFile = req.file;
    if (avatarFile) {
      avatarFile.buffer = await compressImage(avatarFile.buffer);
    }

    const current = await membersService.getById(req.params.id);
    await membersService.update(req.params.id, {
      ...req.body,
      current_avatar_url: current?.avatar_url
    }, avatarFile);

    await logAction(req.session.memberId, 'member_updated', 'members', req.params.id);
    res.redirect(`/members/${req.params.id}`);
  } catch (err) {
    console.error('Member update error:', err);
    res.redirect(`/members/${req.params.id}/edit`);
  }
};

exports.changeStatus = async (req, res) => {
  try {
    const { status } = req.body;
    await membersService.changeStatus(req.params.id, status);
    await logAction(req.session.memberId, 'member_status_changed', 'members', req.params.id, { status });
    res.redirect(`/members/${req.params.id}`);
  } catch (err) {
    console.error('Status change error:', err);
    res.redirect(`/members/${req.params.id}`);
  }
};

exports.remove = async (req, res) => {
  try {
    await membersService.remove(req.params.id);
    await logAction(req.session.memberId, 'member_deleted', 'members', req.params.id);
    res.redirect('/members');
  } catch (err) {
    console.error('Member delete error:', err);
    res.redirect('/members');
  }
};

exports.profile = async (req, res) => {
  try {
    const viewMember = await membersService.getById(req.session.memberId);
    const contributions = await membersService.getContributions(req.session.memberId);

    res.render('members/profile', {
      activePage: 'profile',
      breadcrumbs: [{ label: 'Meu Perfil' }],
      viewMember,
      contributions
    });
  } catch (err) {
    console.error('Profile error:', err);
    res.redirect('/dashboard');
  }
};

exports.updateProfile = async (req, res) => {
  try {
    let avatarFile = req.file;
    if (avatarFile) {
      avatarFile.buffer = await compressImage(avatarFile.buffer);
    }

    const current = await membersService.getById(req.session.memberId);
    await membersService.updateProfile(req.session.memberId, {
      ...req.body,
      current_avatar_url: current?.avatar_url
    }, avatarFile);

    req.session.toast = { type: 'success', message: 'Perfil atualizado com sucesso!' };
    res.redirect('/profile');
  } catch (err) {
    console.error('Profile update error:', err);
    req.session.toast = { type: 'error', message: 'Erro: ' + (err.message || 'Erro ao atualizar perfil.') };
    res.redirect('/profile');
  }
};

exports.updateAvatar = async (req, res) => {
  try {
    if (!req.file) {
      req.session.toast = { type: 'error', message: 'Nenhuma foto selecionada.' };
      return res.redirect('/profile');
    }

    const avatarFile = req.file;
    avatarFile.buffer = await compressImage(avatarFile.buffer);

    const current = await membersService.getById(req.session.memberId);
    await membersService.updateAvatar(req.session.memberId, avatarFile, current?.avatar_url);

    req.session.toast = { type: 'success', message: 'Foto de perfil atualizada!' };
    res.redirect('/profile');
  } catch (err) {
    console.error('Avatar update error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao atualizar foto.' };
    res.redirect('/profile');
  }
};
