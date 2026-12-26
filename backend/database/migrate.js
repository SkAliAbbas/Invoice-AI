const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const fs = require('fs');
const mysql = require('mysql2/promise');

async function runMigration() {
  console.log('🔄 Connecting to MySQL...');

  // Connect without database first to ensure it can create the DB if needed
  const connection = await mysql.createConnection({
    host:     process.env.DB_HOST || 'localhost',
    port:     parseInt(process.env.DB_PORT || '3306'),
    user:     process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    multipleStatements: true,
  });

  try {
    const schemaPath = path.resolve(__dirname, '../../database/schema/schema.sql');
    if (!fs.existsSync(schemaPath)) {
      throw new Error(`Schema file not found at ${schemaPath}`);
    }

    const sql = fs.readFileSync(schemaPath, 'utf8');
    console.log('📄 Executing database schema migration...');
    await connection.query(sql);

    // CREATE TABLE IF NOT EXISTS does not evolve existing installations.
    const [columns] = await connection.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'invoice_reminders' AND COLUMN_NAME = 'cadence_day'`,
      [process.env.DB_NAME || 'invoiceai']
    );
    if (!columns.length) {
      await connection.query('ALTER TABLE invoice_reminders ADD COLUMN cadence_day TINYINT UNSIGNED NULL AFTER remind_at');
    }
    const [indexes] = await connection.query(
      `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'invoice_reminders' AND INDEX_NAME = 'uq_reminders_cadence'`,
      [process.env.DB_NAME || 'invoiceai']
    );
    if (!indexes.length) {
      await connection.query('ALTER TABLE invoice_reminders ADD UNIQUE KEY uq_reminders_cadence (invoice_id, user_id, channel, cadence_day)');
    }

    console.log('✅ Database migration completed successfully!');
  } catch (error) {
    console.error('❌ Migration failed:', error.message);
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
}

runMigration();
