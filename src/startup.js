require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('./config/database');
const bcrypt = require('bcryptjs');

function ensureUploadDirs() {
  const dirs = [
    path.join(__dirname, '../public/uploads/avatars'),
    path.join(__dirname, '../public/uploads/posts')
  ];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
      console.log('[STARTUP] Pasta criada:', dir);
    }
  }
}

async function runMigrations() {
  console.log('[STARTUP] Rodando migracoes...');

  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS migrations (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);

    const migrationsDir = path.join(__dirname, 'database', 'migrations');
    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      const { rows } = await pool.query(
        'SELECT id FROM migrations WHERE name = $1',
        [file]
      );

      if (rows.length > 0) {
        console.log(`[STARTUP] Migracao ${file} ja executada, pulando`);
        continue;
      }

      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
      console.log(`[STARTUP] Executando migracao ${file}...`);
      await pool.query(sql);
      await pool.query(
        'INSERT INTO migrations (name) VALUES ($1)',
        [file]
      );
      console.log(`[STARTUP] ${file} OK`);
    }

    console.log('[STARTUP] Migracoes concluidas');
  } catch (error) {
    console.error('[STARTUP] Erro nas migracoes:', error.message);
    throw error;
  }
}

async function runSeeds() {
  console.log('[STARTUP] Verificando seeds...');

  try {
    // Verificar se ja tem dados
    const { rows } = await pool.query('SELECT COUNT(*) as count FROM roles');
    if (parseInt(rows[0].count) > 0) {
      console.log('[STARTUP] Seeds ja executados, pulando');
      return;
    }

    // ---- CARGOS ----
    const roles = [
      { name: 'Conselho Superior Nacional', slug: 'conselho_nacional', level: 1, is_national: true,
        permissions: { all: true } },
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
           name = EXCLUDED.name, level = EXCLUDED.level,
           permissions = EXCLUDED.permissions, is_national = EXCLUDED.is_national`,
        [role.name, role.slug, role.level, JSON.stringify(role.permissions), role.is_national]
      );
    }
    console.log('[STARTUP] Cargos criados');

    // ---- CHAPTER MAE ----
    const { rows: [chapter] } = await pool.query(
      `INSERT INTO chapters (name, type, city, state)
       VALUES ('Cicatriz MC - Chapter Mae', 'mae', 'Sede Nacional', 'BR')
       ON CONFLICT DO NOTHING
       RETURNING id`
    );

    if (chapter) {
      // Admin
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
      console.log('[STARTUP] Admin criado: admin@cicatrizmc.com.br');

      // Ryuzaki
      const { rows: [conselhoRole] } = await pool.query(
        `SELECT id FROM roles WHERE slug = 'conselho_nacional'`
      );
      const hashedPasswordRyuzaki = await bcrypt.hash('Motoclube 2', 12);
      await pool.query(
        `INSERT INTO members (chapter_id, role_id, email, password_hash, full_name, nickname, status, joined_at)
         VALUES ($1, $2, 'Ryanmano02@gmail.com', $3, 'Ryuzaki', 'Ryuzaki', 'membro', CURRENT_DATE)
         ON CONFLICT (email) DO NOTHING`,
        [chapter.id, conselhoRole.id, hashedPasswordRyuzaki]
      );
      console.log('[STARTUP] Ryuzaki criado: Ryanmano02@gmail.com');
    }

    console.log('[STARTUP] Seeds concluidos');
  } catch (error) {
    console.error('[STARTUP] Erro nos seeds:', error.message);
    throw error;
  }
}

async function fixUsers() {
  console.log('[STARTUP] Verificando usuarios...');
  try {
    // Garantir que Ryuzaki existe e senha esta correta
    const newHash = await bcrypt.hash('Cicatriz@2026', 12);

    // Primeiro tenta atualizar (caso ja exista com email maiusculo ou minusculo)
    const { rowCount } = await pool.query(
      `UPDATE members SET email = 'ryanmano02@gmail.com', password_hash = $1
       WHERE LOWER(email) = 'ryanmano02@gmail.com'`,
      [newHash]
    );

    if (rowCount > 0) {
      console.log('[STARTUP] Ryuzaki senha atualizada');
    } else {
      // Se nao existe, criar
      const { rows: [conselhoRole] } = await pool.query(
        `SELECT id FROM roles WHERE slug = 'conselho_nacional'`
      );
      const { rows: [chapter] } = await pool.query(
        `SELECT id FROM chapters WHERE type = 'mae' LIMIT 1`
      );
      if (conselhoRole && chapter) {
        await pool.query(
          `INSERT INTO members (chapter_id, role_id, email, password_hash, full_name, nickname, status, joined_at)
           VALUES ($1, $2, 'ryanmano02@gmail.com', $3, 'Ryuzaki', 'Ryuzaki', 'membro', CURRENT_DATE)
           ON CONFLICT (email) DO UPDATE SET password_hash = $3`,
          [chapter.id, conselhoRole.id, newHash]
        );
        console.log('[STARTUP] Ryuzaki criado');
      }
    }

    // Garantir admin tambem
    const adminHash = await bcrypt.hash('cicatriz@2026', 12);
    await pool.query(
      `UPDATE members SET password_hash = $1
       WHERE LOWER(email) = 'admin@cicatrizmc.com.br'`,
      [adminHash]
    );
    console.log('[STARTUP] Usuarios verificados');
  } catch (error) {
    console.error('[STARTUP] Erro ao verificar usuarios:', error.message);
  }
}

async function startup() {
  try {
    ensureUploadDirs();
    await runMigrations();
    await runSeeds();
    await fixUsers();
    console.log('[STARTUP] Banco pronto, iniciando servidor...');

    // Importar e iniciar o servidor
    require('./server');
  } catch (error) {
    console.error('[STARTUP] Falha critica:', error.message);
    process.exit(1);
  }
}

startup();
