require('dotenv').config();
const { pool } = require('../../config/database');
const bcrypt = require('bcryptjs');

async function seed() {
  console.log('[SEED] Populando dados iniciais...');

  try {
    // ---- CARGOS ----
    const roles = [
      // Nacional
      { name: 'Conselho Superior Nacional', slug: 'conselho_nacional', level: 1, is_national: true,
        permissions: { all: true } },

      // Chapter Mae
      { name: 'Director', slug: 'director', level: 10, is_national: false,
        permissions: { members: true, financial: true, events: true, social: true, communication: true, settings: true, approve_expenses: true } },
      { name: 'Deputy Director', slug: 'deputy_director', level: 20, is_national: false,
        permissions: { members: true, financial: true, events: true, social: true, communication: true } },
      { name: 'Secretary', slug: 'secretary', level: 30, is_national: false,
        permissions: { members: true, events: true, social: true, communication: true, meeting_minutes: true } },
      { name: 'Sergeant of Arms', slug: 'sergeant_of_arms', level: 40, is_national: false,
        permissions: { members: { read: true, warn: true, suspend: true }, events: true, social: true } },
      { name: 'Treasure', slug: 'treasure', level: 50, is_national: false,
        permissions: { financial: true, boletos: true, approve_expenses_treasure: true, social: true } },
      { name: 'IT Director', slug: 'it_director', level: 55, is_national: false,
        permissions: { settings: true, members: true, social: true, system: true } },
      { name: 'Road Captain', slug: 'road_captain', level: 60, is_national: false,
        permissions: { events: { create: true, manage_rides: true }, social: true } },
      { name: 'Help', slug: 'help', level: 70, is_national: false,
        permissions: { social: true, events: { read: true } } },

      // Membros comuns
      { name: 'Membro', slug: 'membro', level: 100, is_national: false,
        permissions: { social: true, events: { read: true, confirm: true } } },
      { name: 'Prospect', slug: 'prospect', level: 150, is_national: false,
        permissions: { social: { read: true }, events: { read: true } } },
      { name: 'Convidado', slug: 'convidado', level: 200, is_national: false,
        permissions: {} },
    ];

    for (const role of roles) {
      await pool.query(
        `INSERT INTO roles (name, slug, level, permissions, is_national)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (slug) DO UPDATE SET
           name = EXCLUDED.name,
           level = EXCLUDED.level,
           permissions = EXCLUDED.permissions,
           is_national = EXCLUDED.is_national`,
        [role.name, role.slug, role.level, JSON.stringify(role.permissions), role.is_national]
      );
    }
    console.log('[SEED] Cargos criados');

    // ---- CHAPTER MAE ----
    const { rows: [chapter] } = await pool.query(
      `INSERT INTO chapters (name, type, city, state)
       VALUES ('Cicatriz MC - Chapter Mae', 'mae', 'Sede Nacional', 'BR')
       ON CONFLICT DO NOTHING
       RETURNING id`
    );

    if (chapter) {
      // Criar admin padrao
      const hashedPassword = await bcrypt.hash('cicatriz@2026', 12);
      const { rows: [directorRole] } = await pool.query(
        `SELECT id FROM roles WHERE slug = 'director'`
      );

      await pool.query(
        `INSERT INTO members (chapter_id, role_id, email, password_hash, full_name, nickname, status, joined_at)
         VALUES ($1, $2, 'admin@cicatrizmc.com.br', $3, 'Administrador', 'Admin', 'membro', CURRENT_DATE)
         ON CONFLICT (email) DO NOTHING`,
        [chapter.id, directorRole.id, hashedPassword]
      );
      console.log('[SEED] Chapter Mae e admin criados');
      console.log('[SEED] Login: admin@cicatrizmc.com.br / cicatriz@2026');

      // Criar usuario Ryuzaki
      const { rows: [conselhoRole] } = await pool.query(
        `SELECT id FROM roles WHERE slug = 'conselho_nacional'`
      );
      const hashedPasswordRyuzaki = await bcrypt.hash('Cicatriz@2026', 12);
      // Atualizar email para lowercase e forcar update da senha
      await pool.query(
        `UPDATE members SET email = 'ryanmano02@gmail.com', password_hash = $1
         WHERE LOWER(email) = 'ryanmano02@gmail.com'`,
        [hashedPasswordRyuzaki]
      );
      await pool.query(
        `INSERT INTO members (chapter_id, role_id, email, password_hash, full_name, nickname, status, joined_at)
         VALUES ($1, $2, 'ryanmano02@gmail.com', $3, 'Ryuzaki', 'Ryuzaki', 'membro', CURRENT_DATE)
         ON CONFLICT (email) DO UPDATE SET password_hash = $3`,
        [chapter.id, conselhoRole.id, hashedPasswordRyuzaki]
      );
      console.log('[SEED] Usuario Ryuzaki criado/atualizado');
      console.log('[SEED] Login: ryanmano02@gmail.com / Cicatriz@2026');
    }

    console.log('[SEED] Dados iniciais populados!');
  } catch (error) {
    console.error('[SEED] Erro:', error.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

seed();
