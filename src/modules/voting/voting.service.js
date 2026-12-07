const db = require('../../config/database');

exports.listVotings = async (chapterId) => {
  const { rows } = await db.query(
    `SELECT v.*, m.full_name as author_name, m.nickname as author_nickname,
       (SELECT COUNT(DISTINCT vv.member_id) FROM voting_votes vv WHERE vv.voting_id = v.id) as vote_count,
       (SELECT COUNT(*) FROM voting_options vo WHERE vo.voting_id = v.id) as option_count
     FROM votings v
     JOIN members m ON m.id = v.author_id
     WHERE v.chapter_id = $1
     ORDER BY v.created_at DESC`,
    [chapterId]
  );
  return rows;
};

exports.getVotingById = async (id) => {
  const { rows } = await db.query(
    `SELECT v.*, m.full_name as author_name, m.nickname as author_nickname
     FROM votings v
     JOIN members m ON m.id = v.author_id
     WHERE v.id = $1`,
    [id]
  );
  return rows[0];
};

exports.getOptions = async (votingId) => {
  const { rows } = await db.query(
    `SELECT vo.*,
       (SELECT COUNT(*) FROM voting_votes vv WHERE vv.option_id = vo.id) as vote_count,
       (SELECT SUM(vv.weight) FROM voting_votes vv WHERE vv.option_id = vo.id) as weighted_count
     FROM voting_options vo
     WHERE vo.voting_id = $1
     ORDER BY vo.sort_order, vo.id`,
    [votingId]
  );
  return rows;
};

exports.createVoting = async (data) => {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query(
      `INSERT INTO votings (chapter_id, author_id, title, description, voting_type, weighted, is_secret, closes_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [data.chapter_id, data.author_id, data.title, data.description || null,
       data.voting_type || 'assembleia', data.weighted === 'on' || data.weighted === true,
       data.is_secret === 'on' || data.is_secret === true,
       data.closes_at || null]
    );

    const voting = rows[0];

    // Insert options
    if (data.options && data.options.length > 0) {
      for (let i = 0; i < data.options.length; i++) {
        const label = data.options[i].trim();
        if (label) {
          await client.query(
            'INSERT INTO voting_options (voting_id, label, sort_order) VALUES ($1, $2, $3)',
            [voting.id, label, i]
          );
        }
      }
    }

    await client.query('COMMIT');
    return voting;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};

exports.vote = async (votingId, optionId, memberId, weight = 1) => {
  // Check if already voted
  const { rows: existing } = await db.query(
    'SELECT id FROM voting_votes WHERE voting_id = $1 AND member_id = $2',
    [votingId, memberId]
  );
  if (existing.length > 0) {
    throw new Error('Voce ja votou nesta votacao.');
  }

  await db.query(
    'INSERT INTO voting_votes (voting_id, option_id, member_id, weight) VALUES ($1, $2, $3, $4)',
    [votingId, optionId, memberId, weight]
  );
};

exports.getUserVote = async (votingId, memberId) => {
  const { rows } = await db.query(
    'SELECT * FROM voting_votes WHERE voting_id = $1 AND member_id = $2',
    [votingId, memberId]
  );
  return rows[0];
};

exports.closeVoting = async (id) => {
  await db.query('UPDATE votings SET is_closed = true WHERE id = $1', [id]);
};

exports.deleteVoting = async (id) => {
  await db.query('DELETE FROM votings WHERE id = $1', [id]);
};

exports.getResults = async (votingId) => {
  const options = await exports.getOptions(votingId);
  const totalVotes = options.reduce((sum, o) => sum + parseInt(o.vote_count || 0), 0);
  const totalWeighted = options.reduce((sum, o) => sum + parseInt(o.weighted_count || 0), 0);

  return options.map(o => ({
    ...o,
    vote_count: parseInt(o.vote_count || 0),
    weighted_count: parseInt(o.weighted_count || 0),
    percentage: totalVotes > 0 ? ((parseInt(o.vote_count || 0) / totalVotes) * 100).toFixed(1) : 0,
    weighted_percentage: totalWeighted > 0 ? ((parseInt(o.weighted_count || 0) / totalWeighted) * 100).toFixed(1) : 0
  }));
};
