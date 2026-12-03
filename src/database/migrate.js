require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { pool } = require('../config/database');

async function migrate() {
  console.log('[MIGRATE] Iniciando migracoes...');

  try {
    // Criar tabela de controle de migracoes
    await pool.query(`
      CREATE TABLE IF NOT EXISTS migrations (
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL UNIQUE,
        executed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `);

    // Ler arquivos de migracao
    const migrationsDir = path.join(__dirname, 'migrations');
    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();

    for (const file of files) {
      // Verificar se ja foi executada
      const { rows } = await pool.query(
        'SELECT id FROM migrations WHERE name = $1',
        [file]
      );

      if (rows.length > 0) {
        console.log(`[MIGRATE] Pulando ${file} (ja executada)`);
        continue;
      }

      // Executar migracao
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
      console.log(`[MIGRATE] Executando ${file}...`);

      await pool.query(sql);
      await pool.query(
        'INSERT INTO migrations (name) VALUES ($1)',
        [file]
      );

      console.log(`[MIGRATE] ${file} executada com sucesso`);
    }

    console.log('[MIGRATE] Todas as migracoes executadas!');
  } catch (error) {
    console.error('[MIGRATE] Erro:', error.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

migrate();
