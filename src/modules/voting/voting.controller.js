const votingService = require('./voting.service');
const { logAction } = require('../../utils/audit');
const notifService = require('../notifications/notifications.service');

exports.list = async (req, res) => {
  try {
    const votings = await votingService.listVotings(req.session.chapterId);

    res.render('voting/list', {
      title: 'Votacoes',
      activePage: 'voting',
      votings
    });
  } catch (err) {
    console.error('Voting list error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao carregar votacoes.' };
    res.redirect('/dashboard');
  }
};

exports.newForm = async (req, res) => {
  try {
    res.render('voting/form', {
      title: 'Nova Votacao',
      activePage: 'voting'
    });
  } catch (err) {
    res.redirect('/voting');
  }
};

exports.create = async (req, res) => {
  try {
    const { title, description, voting_type, weighted, is_secret, closes_at } = req.body;

    // Parse options from form (option_1, option_2, etc.)
    const options = [];
    for (let i = 1; i <= 10; i++) {
      if (req.body[`option_${i}`] && req.body[`option_${i}`].trim()) {
        options.push(req.body[`option_${i}`].trim());
      }
    }

    if (options.length < 2) {
      req.session.toast = { type: 'error', message: 'Adicione pelo menos 2 opcoes.' };
      return res.redirect('/voting/new');
    }

    const voting = await votingService.createVoting({
      chapter_id: req.session.chapterId,
      author_id: req.session.memberId,
      title, description, voting_type, weighted, is_secret,
      closes_at: closes_at || null,
      options
    });

    await logAction(req.session.memberId, 'voting_created', 'votings', voting.id);

    // Notificar chapter sobre nova votacao
    try {
      await notifService.createForChapter({
        chapterId: req.session.chapterId,
        type: 'voting',
        title: 'Nova Votacao',
        message: title,
        link: `/voting/${voting.id}`,
        excludeMemberId: req.session.memberId
      });
    } catch (notifErr) {
      console.error('Notification error (voting):', notifErr);
    }

    req.session.toast = { type: 'success', message: 'Votacao criada com sucesso!' };
    res.redirect(`/voting/${voting.id}`);
  } catch (err) {
    console.error('Create voting error:', err);
    req.session.toast = { type: 'error', message: 'Erro ao criar votacao.' };
    res.redirect('/voting/new');
  }
};

exports.view = async (req, res) => {
  try {
    const voting = await votingService.getVotingById(req.params.id);
    if (!voting) return res.redirect('/voting');

    const results = await votingService.getResults(req.params.id);
    const userVote = await votingService.getUserVote(req.params.id, req.session.memberId);

    // Check if closed by time
    if (!voting.is_closed && voting.closes_at && new Date(voting.closes_at) < new Date()) {
      await votingService.closeVoting(req.params.id);
      voting.is_closed = true;
    }

    res.render('voting/view', {
      title: voting.title,
      activePage: 'voting',
      voting,
      results,
      userVote
    });
  } catch (err) {
    console.error('View voting error:', err);
    res.redirect('/voting');
  }
};

exports.vote = async (req, res) => {
  try {
    const { option_id } = req.body;
    const voting = await votingService.getVotingById(req.params.id);

    if (!voting || voting.is_closed) {
      req.session.toast = { type: 'error', message: 'Votacao encerrada.' };
      return res.redirect('/voting');
    }

    // Weight based on role level (Conselho=5, Director=4, etc.)
    let weight = 1;
    if (voting.weighted) {
      const level = res.locals.member?.role_level || 100;
      if (level <= 1) weight = 5;
      else if (level <= 10) weight = 4;
      else if (level <= 20) weight = 3;
      else if (level <= 40) weight = 2;
      else weight = 1;
    }

    await votingService.vote(req.params.id, option_id, req.session.memberId, weight);
    await logAction(req.session.memberId, 'voting_voted', 'votings', req.params.id);
    req.session.toast = { type: 'success', message: 'Voto registrado!' };
    res.redirect(`/voting/${req.params.id}`);
  } catch (err) {
    console.error('Vote error:', err);
    req.session.toast = { type: 'error', message: err.message || 'Erro ao votar.' };
    res.redirect(`/voting/${req.params.id}`);
  }
};

exports.close = async (req, res) => {
  try {
    await votingService.closeVoting(req.params.id);
    await logAction(req.session.memberId, 'voting_closed', 'votings', req.params.id);
    req.session.toast = { type: 'success', message: 'Votacao encerrada!' };
    res.redirect(`/voting/${req.params.id}`);
  } catch (err) {
    console.error('Close voting error:', err);
    res.redirect(`/voting/${req.params.id}`);
  }
};

exports.delete = async (req, res) => {
  try {
    await votingService.deleteVoting(req.params.id);
    await logAction(req.session.memberId, 'voting_deleted', 'votings', req.params.id);
    req.session.toast = { type: 'success', message: 'Votacao excluida!' };
    res.redirect('/voting');
  } catch (err) {
    console.error('Delete voting error:', err);
    res.redirect('/voting');
  }
};
