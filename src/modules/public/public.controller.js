const { pool } = require('../../config/database');

// Página pública principal
exports.index = async (req, res) => {
  try {
    // Stats
    const statsResult = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM members WHERE is_active = true AND status = 'membro') as total_members,
        (SELECT COUNT(*) FROM chapters WHERE is_active = true) as total_chapters,
        (SELECT COUNT(*) FROM events WHERE start_date < NOW()) as total_events,
        (SELECT MIN(EXTRACT(YEAR FROM founded_at)) FROM chapters WHERE founded_at IS NOT NULL) as founded_year
    `);
    const row = statsResult.rows[0];
    const stats = {
      totalMembers: parseInt(row.total_members) || 0,
      totalChapters: parseInt(row.total_chapters) || 0,
      totalEvents: parseInt(row.total_events) || 0,
      foundedYear: row.founded_year ? parseInt(row.founded_year) : null
    };

    // Leaders (diretoria — cargos com level <= 60, ativos)
    const leadersResult = await pool.query(`
      SELECT
        m.full_name,
        m.nickname as road_name,
        m.avatar_url,
        r.name as role_name,
        r.level,
        c.name as chapter_name
      FROM members m
      JOIN roles r ON m.role_id = r.id
      LEFT JOIN chapters c ON m.chapter_id = c.id
      WHERE m.is_active = true
        AND m.status = 'membro'
        AND r.level <= 60
      ORDER BY r.level ASC, m.full_name ASC
    `);
    const leaders = leadersResult.rows;

    // Fotos dos eventos (últimas 12)
    let photos = [];
    try {
      const photosResult = await pool.query(`
        SELECT
          ep.photo_url,
          ep.caption,
          e.title as event_title
        FROM event_photos ep
        JOIN events e ON ep.event_id = e.id
        ORDER BY ep.created_at DESC
        LIMIT 12
      `);
      photos = photosResult.rows;
    } catch (e) {
      // event_photos table might not exist yet
      console.log('Note: event_photos table not available for public page');
    }

    res.render('pages/public/index', {
      layout: 'layouts/public',
      title: 'Bem-vindo',
      stats,
      leaders,
      photos
    });
  } catch (error) {
    console.error('Public page error:', error);
    res.render('pages/public/index', {
      layout: 'layouts/public',
      title: 'Bem-vindo',
      stats: { totalMembers: 0, totalChapters: 0, totalEvents: 0, foundedYear: null },
      leaders: [],
      photos: []
    });
  }
};

// Formulário de interesse
exports.submitInterest = async (req, res) => {
  try {
    const { full_name, road_name, email, phone, city, state, motorcycle, experience, message } = req.body;

    if (!full_name || !email || !phone || !city || !state) {
      return res.status(400).json({ error: 'Preencha todos os campos obrigatorios' });
    }

    // Verificar se já existe um interessado com mesmo email
    const existing = await pool.query(
      'SELECT id FROM members WHERE email = $1',
      [email.toLowerCase().trim()]
    );
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Este e-mail ja esta cadastrado no sistema' });
    }

    // Buscar o chapter principal (mãe) para associar
    let chapterId = null;
    const chapterResult = await pool.query(
      `SELECT id FROM chapters WHERE type = 'mae' AND is_active = true LIMIT 1`
    );
    if (chapterResult.rows.length > 0) {
      chapterId = chapterResult.rows[0].id;
    } else {
      // Se não tem chapter mãe, pega qualquer chapter ativo
      const anyChapter = await pool.query(
        `SELECT id FROM chapters WHERE is_active = true LIMIT 1`
      );
      if (anyChapter.rows.length > 0) {
        chapterId = anyChapter.rows[0].id;
      }
    }

    // Buscar role "Membro" (level 100 padrão para interessados)
    const roleResult = await pool.query(
      `SELECT id FROM roles WHERE slug = 'membro' OR level = 100 ORDER BY level DESC LIMIT 1`
    );
    const roleId = roleResult.rows.length > 0 ? roleResult.rows[0].id : null;

    // Criar membro com status 'interessado'
    await pool.query(`
      INSERT INTO members (
        full_name, nickname, email, phone, city, state,
        motorcycle_model, chapter_id, role_id,
        status, is_active
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'interessado', false)
    `, [
      full_name.trim(),
      road_name ? road_name.trim() : null,
      email.toLowerCase().trim(),
      phone.trim(),
      city.trim(),
      state,
      motorcycle ? motorcycle.trim() : null,
      chapterId,
      roleId
    ]);

    // Notificar a diretoria (cargos com level <= 20)
    try {
      const directors = await pool.query(`
        SELECT m.id FROM members m
        JOIN roles r ON m.role_id = r.id
        WHERE m.is_active = true AND r.level <= 20
      `);
      const notifService = require('../notifications/notifications.service');
      for (const director of directors.rows) {
        await notifService.create({
          memberId: director.id,
          type: 'system',
          title: 'Novo Interessado!',
          message: `${full_name}${road_name ? ` (${road_name})` : ''} de ${city}/${state} demonstrou interesse em fazer parte do clube.`,
          link: '/members?status=interessado'
        });
      }
    } catch (e) {
      console.error('Error notifying directors about new interest:', e.message);
    }

    res.json({ success: true, message: 'Interesse registrado com sucesso!' });
  } catch (error) {
    console.error('Submit interest error:', error);
    if (error.code === '23505') {
      return res.status(400).json({ error: 'Este e-mail ja esta cadastrado no sistema' });
    }
    res.status(500).json({ error: 'Erro ao registrar interesse. Tente novamente.' });
  }
};

// Página de sucesso após envio do formulário
exports.interestSuccess = (req, res) => {
  res.render('pages/public/success', {
    layout: 'layouts/public',
    title: 'Interesse Enviado'
  });
};
