const patrimonioService = require('./patrimonio.service');
const { logAction } = require('../audit/audit.service');

const CATEGORIES = [
  { value: 'colete', label: 'Colete' },
  { value: 'patch', label: 'Patch' },
  { value: 'bandeira', label: 'Bandeira' },
  { value: 'equipamento', label: 'Equipamento' },
  { value: 'outros', label: 'Outros' }
];

exports.list = async (req, res) => {
  try {
    const filters = {
      category: req.query.category || null,
      status: req.query.status || null
    };
    const assets = await patrimonioService.listAssets(req.session.chapterId, filters);
    const stats = await patrimonioService.getStats(req.session.chapterId);

    res.render('patrimonio/list', {
      title: 'Patrimonio',
      activePage: 'patrimonio',
      assets,
      stats,
      categories: CATEGORIES,
      filters
    });
  } catch (err) {
    console.error('Patrimonio list error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao carregar patrimonio.' };
    res.redirect('/dashboard');
  }
};

exports.newForm = async (req, res) => {
  try {
    res.render('patrimonio/form', {
      title: 'Novo Item',
      activePage: 'patrimonio',
      asset: null,
      categories: CATEGORIES
    });
  } catch (err) {
    res.redirect('/patrimonio');
  }
};

exports.create = async (req, res) => {
  try {
    const asset = await patrimonioService.createAsset({
      ...req.body,
      chapter_id: req.session.chapterId
    });
    await logAction(req.session.memberId, 'asset_created', 'assets', asset.id);
    req.session.toast = { type: 'success', message: 'Item cadastrado com sucesso!' };
    res.redirect('/patrimonio');
  } catch (err) {
    console.error('Create asset error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao cadastrar item.' };
    res.redirect('/patrimonio/new');
  }
};

exports.view = async (req, res) => {
  try {
    const asset = await patrimonioService.getAssetById(req.params.id);
    if (!asset) return res.redirect('/patrimonio');

    const history = await patrimonioService.getHistory(req.params.id);
    const members = await patrimonioService.getActiveMembers(req.session.chapterId);

    res.render('patrimonio/view', {
      title: asset.name,
      activePage: 'patrimonio',
      asset,
      history,
      members
    });
  } catch (err) {
    console.error('View asset error:', err);
    res.redirect('/patrimonio');
  }
};

exports.editForm = async (req, res) => {
  try {
    const asset = await patrimonioService.getAssetById(req.params.id);
    if (!asset) return res.redirect('/patrimonio');

    res.render('patrimonio/form', {
      title: 'Editar Item',
      activePage: 'patrimonio',
      asset,
      categories: CATEGORIES
    });
  } catch (err) {
    res.redirect('/patrimonio');
  }
};

exports.update = async (req, res) => {
  try {
    await patrimonioService.updateAsset(req.params.id, req.body);
    await logAction(req.session.memberId, 'asset_updated', 'assets', req.params.id);
    req.session.toast = { type: 'success', message: 'Item atualizado!' };
    res.redirect(`/patrimonio/${req.params.id}`);
  } catch (err) {
    console.error('Update asset error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao atualizar.' };
    res.redirect(`/patrimonio/${req.params.id}/edit`);
  }
};

exports.assign = async (req, res) => {
  try {
    const { member_id } = req.body;
    await patrimonioService.assignAsset(req.params.id, member_id);
    await logAction(req.session.memberId, 'asset_assigned', 'assets', req.params.id, { to: member_id });
    req.session.toast = { type: 'success', message: 'Item atribuido ao membro!' };
    res.redirect(`/patrimonio/${req.params.id}`);
  } catch (err) {
    console.error('Assign asset error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao atribuir.' };
    res.redirect(`/patrimonio/${req.params.id}`);
  }
};

exports.returnAsset = async (req, res) => {
  try {
    const asset = await patrimonioService.getAssetById(req.params.id);
    if (asset && asset.assigned_to) {
      await patrimonioService.returnAsset(req.params.id, asset.assigned_to);
      await logAction(req.session.memberId, 'asset_returned', 'assets', req.params.id);
    }
    req.session.toast = { type: 'success', message: 'Item devolvido!' };
    res.redirect(`/patrimonio/${req.params.id}`);
  } catch (err) {
    console.error('Return asset error:', err);
    res.redirect(`/patrimonio/${req.params.id}`);
  }
};

exports.markStatus = async (req, res) => {
  try {
    const { status, notes } = req.body;
    const asset = await patrimonioService.getAssetById(req.params.id);
    await patrimonioService.markLostOrDamaged(req.params.id, asset?.assigned_to, status, notes);
    await logAction(req.session.memberId, `asset_${status}`, 'assets', req.params.id);
    req.session.toast = { type: 'success', message: `Item marcado como ${status}!` };
    res.redirect(`/patrimonio/${req.params.id}`);
  } catch (err) {
    console.error('Mark status error:', err);
    res.redirect(`/patrimonio/${req.params.id}`);
  }
};

exports.delete = async (req, res) => {
  try {
    await patrimonioService.deleteAsset(req.params.id);
    await logAction(req.session.memberId, 'asset_deleted', 'assets', req.params.id);
    req.session.toast = { type: 'success', message: 'Item removido!' };
    res.redirect('/patrimonio');
  } catch (err) {
    console.error('Delete asset error:', err);
    res.redirect('/patrimonio');
  }
};
