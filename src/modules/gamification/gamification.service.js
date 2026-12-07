const db = require('../../config/database');

// === PONTOS ===

exports.getOrCreatePoints = async (memberId) => {
  let { rows } = await db.query('SELECT * FROM member_points WHERE member_id = $1', [memberId]);
  if (rows.length === 0) {
    const ins = await db.query(
      'INSERT INTO member_points (member_id) VALUES ($1) RETURNING *',
      [memberId]
    );
    return ins.rows[0];
  }
  return rows[0];
};

exports.addPoints = async (memberId, points, reason, refType = null, refId = null) => {
  // Ensure member_points row exists
  await exports.getOrCreatePoints(memberId);

  // Update total
  await db.query(
    'UPDATE member_points SET points = points + $2, updated_at = NOW() WHERE member_id = $1',
    [memberId, points]
  );

  // Log history
  await db.query(
    `INSERT INTO point_history (member_id, points, reason, reference_type, reference_id)
     VALUES ($1, $2, $3, $4, $5)`,
    [memberId, points, reason, refType, refId]
  );
};

exports.getRanking = async (chapterId, limit = 20) => {
  const { rows } = await db.query(
    `SELECT mp.*, m.full_name, m.nickname, m.avatar_url, r.name AS role_name
     FROM member_points mp
     JOIN members m ON m.id = mp.member_id
     LEFT JOIN roles r ON r.id = m.role_id
     WHERE m.chapter_id = $1 AND m.status IN ('membro', 'prospect')
     ORDER BY mp.points DESC
     LIMIT $2`,
    [chapterId, limit]
  );
  return rows;
};

exports.getPointHistory = async (memberId, limit = 50) => {
  const { rows } = await db.query(
    `SELECT * FROM point_history WHERE member_id = $1 ORDER BY created_at DESC LIMIT $2`,
    [memberId, limit]
  );
  return rows;
};

// === BADGES ===

exports.listBadges = async () => {
  const { rows } = await db.query('SELECT * FROM badges ORDER BY criteria_type, criteria_value');
  return rows;
};

exports.getMemberBadges = async (memberId) => {
  const { rows } = await db.query(
    `SELECT mb.*, b.name, b.description, b.icon, b.color, b.criteria_type, b.criteria_value
     FROM member_badges mb
     JOIN badges b ON b.id = mb.badge_id
     WHERE mb.member_id = $1
     ORDER BY mb.earned_at DESC`,
    [memberId]
  );
  return rows;
};

exports.awardBadge = async (memberId, badgeId) => {
  try {
    await db.query(
      'INSERT INTO member_badges (member_id, badge_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [memberId, badgeId]
    );
    return true;
  } catch (err) {
    console.error('Award badge error:', err);
    return false;
  }
};

// === STATS HELPERS ===

exports.getMemberStats = async (memberId) => {
  // Count rides (checked_in events of type passeio)
  const ridesRes = await db.query(
    `SELECT COUNT(*) as rides_count
     FROM event_attendance ea
     JOIN events e ON e.id = ea.event_id
     WHERE ea.member_id = $1 AND ea.checked_in = true AND e.event_type = 'passeio'`,
    [memberId]
  );

  // Total km from events attended
  const kmRes = await db.query(
    `SELECT COALESCE(SUM(e.estimated_km), 0) as total_km
     FROM event_attendance ea
     JOIN events e ON e.id = ea.event_id
     WHERE ea.member_id = $1 AND ea.checked_in = true AND e.estimated_km IS NOT NULL`,
    [memberId]
  );

  // Post count
  const postsRes = await db.query(
    'SELECT COUNT(*) as post_count FROM posts WHERE author_id = $1',
    [memberId]
  );

  // Payment streak (consecutive months paid)
  const paymentRes = await db.query(
    `SELECT COUNT(*) as paid_count FROM contributions
     WHERE member_id = $1 AND status = 'pago'`,
    [memberId]
  );

  // Member tenure
  const tenureRes = await db.query(
    'SELECT joined_at FROM members WHERE id = $1',
    [memberId]
  );

  const joinedAt = tenureRes.rows[0]?.joined_at;
  let tenureYears = 0;
  if (joinedAt) {
    tenureYears = Math.floor((Date.now() - new Date(joinedAt).getTime()) / (365.25 * 24 * 60 * 60 * 1000));
  }

  // Event attendance count (all types)
  const eventsRes = await db.query(
    `SELECT COUNT(*) as events_count
     FROM event_attendance ea
     WHERE ea.member_id = $1 AND ea.checked_in = true`,
    [memberId]
  );

  return {
    rides_count: parseInt(ridesRes.rows[0].rides_count),
    total_km: parseFloat(kmRes.rows[0].total_km),
    post_count: parseInt(postsRes.rows[0].post_count),
    paid_count: parseInt(paymentRes.rows[0].paid_count),
    tenure_years: tenureYears,
    events_count: parseInt(eventsRes.rows[0].events_count)
  };
};

// Check and award badges based on current stats
exports.checkAndAwardBadges = async (memberId) => {
  const stats = await exports.getMemberStats(memberId);
  const badges = await exports.listBadges();
  const earned = await exports.getMemberBadges(memberId);
  const earnedIds = new Set(earned.map(b => b.badge_id));

  const awarded = [];

  for (const badge of badges) {
    if (earnedIds.has(badge.id)) continue;

    let qualifies = false;
    switch (badge.criteria_type) {
      case 'rides':
        qualifies = stats.rides_count >= badge.criteria_value;
        break;
      case 'streak_rides':
        // Simplified: use rides count as proxy
        qualifies = stats.rides_count >= badge.criteria_value;
        break;
      case 'streak_payments':
        qualifies = stats.paid_count >= badge.criteria_value;
        break;
      case 'tenure_years':
        qualifies = stats.tenure_years >= badge.criteria_value;
        break;
      case 'posts':
        qualifies = stats.post_count >= badge.criteria_value;
        break;
    }

    if (qualifies) {
      await exports.awardBadge(memberId, badge.id);
      awarded.push(badge);
    }
  }

  return awarded;
};

// Update member_points stats from real data
exports.syncMemberPoints = async (memberId) => {
  const stats = await exports.getMemberStats(memberId);
  await exports.getOrCreatePoints(memberId);

  await db.query(
    `UPDATE member_points SET
       total_km = $2,
       rides_count = $3,
       streak_payments = $4,
       updated_at = NOW()
     WHERE member_id = $1`,
    [memberId, stats.total_km, stats.rides_count, stats.paid_count]
  );
};

// Admin: manual point grant
exports.grantPoints = async (memberId, points, reason, grantedById) => {
  await exports.addPoints(memberId, points, reason, 'manual', grantedById);
};

// Get leaderboard with badges
exports.getLeaderboard = async (chapterId) => {
  const ranking = await exports.getRanking(chapterId, 50);

  // Get badge counts for each member
  for (const member of ranking) {
    const { rows } = await db.query(
      'SELECT COUNT(*) as badge_count FROM member_badges WHERE member_id = $1',
      [member.member_id]
    );
    member.badge_count = parseInt(rows[0].badge_count);
  }

  return ranking;
};

// === MEMBRO DESTAQUE DO MES ===

exports.calculateFeaturedMember = async (chapterId) => {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

  // Verificar se ja tem destaque desse mes
  const existing = await db.query(
    'SELECT fm.*, m.full_name, m.nickname, m.avatar_url FROM featured_members fm JOIN members m ON m.id = fm.member_id WHERE fm.chapter_id = $1 AND fm.month = $2 AND fm.year = $3',
    [chapterId, month, year]
  );
  if (existing.rows.length > 0) return existing.rows[0];

  // Calcular: quem mais acumulou pontos no mes atual
  const startOfMonth = new Date(year, month - 1, 1).toISOString();
  const endOfMonth = new Date(year, month, 0, 23, 59, 59).toISOString();

  const result = await db.query(`
    SELECT
      ph.member_id,
      SUM(ph.points) as points_earned,
      m.full_name, m.nickname, m.avatar_url
    FROM point_history ph
    JOIN members m ON m.id = ph.member_id
    WHERE m.chapter_id = $1
      AND m.is_active = true
      AND m.status = 'membro'
      AND ph.created_at >= $2
      AND ph.created_at <= $3
      AND ph.points > 0
    GROUP BY ph.member_id, m.full_name, m.nickname, m.avatar_url
    ORDER BY points_earned DESC
    LIMIT 1
  `, [chapterId, startOfMonth, endOfMonth]);

  if (result.rows.length === 0) return null;

  const winner = result.rows[0];

  // Contar rides e eventos do mes
  const ridesRes = await db.query(`
    SELECT COUNT(*) as cnt FROM event_attendance ea
    JOIN events e ON e.id = ea.event_id
    WHERE ea.member_id = $1 AND ea.checked_in = true
      AND e.event_type = 'passeio'
      AND e.start_date >= $2 AND e.start_date <= $3
  `, [winner.member_id, startOfMonth, endOfMonth]);

  const eventsRes = await db.query(`
    SELECT COUNT(*) as cnt FROM event_attendance ea
    JOIN events e ON e.id = ea.event_id
    WHERE ea.member_id = $1 AND ea.checked_in = true
      AND e.start_date >= $2 AND e.start_date <= $3
  `, [winner.member_id, startOfMonth, endOfMonth]);

  // Salvar
  try {
    await db.query(`
      INSERT INTO featured_members (chapter_id, member_id, month, year, points_earned, rides_count, events_count)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (chapter_id, month, year) DO UPDATE SET
        member_id = $2, points_earned = $5, rides_count = $6, events_count = $7
    `, [chapterId, winner.member_id, month, year,
        parseInt(winner.points_earned),
        parseInt(ridesRes.rows[0].cnt),
        parseInt(eventsRes.rows[0].cnt)]);
  } catch (e) {
    console.error('Error saving featured member:', e.message);
  }

  return {
    member_id: winner.member_id,
    full_name: winner.full_name,
    nickname: winner.nickname,
    avatar_url: winner.avatar_url,
    points_earned: parseInt(winner.points_earned),
    rides_count: parseInt(ridesRes.rows[0].cnt),
    events_count: parseInt(eventsRes.rows[0].cnt),
    month,
    year
  };
};

exports.getFeaturedMember = async (chapterId) => {
  const now = new Date();
  const month = now.getMonth() + 1;
  const year = now.getFullYear();

  const { rows } = await db.query(`
    SELECT fm.*, m.full_name, m.nickname, m.avatar_url, r.name as role_name
    FROM featured_members fm
    JOIN members m ON m.id = fm.member_id
    LEFT JOIN roles r ON r.id = m.role_id
    WHERE fm.chapter_id = $1 AND fm.month = $2 AND fm.year = $3
  `, [chapterId, month, year]);

  return rows[0] || null;
};
