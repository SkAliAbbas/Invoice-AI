const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const fs = require('fs');
const mysql = require('mysql2/promise');

async function runMigration() {
  console.log('🔄 Connecting to MySQL...');
  const databaseName = process.env.DB_NAME || 'invoiceai';
  if (databaseName.length > 64 || databaseName.includes('\0')) {
    throw new Error('DB_NAME must be a valid MySQL database name of at most 64 characters.');
  }
  const quotedDatabaseName = `\`${databaseName.replace(/`/g, '``')}\``;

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

    let sql = fs.readFileSync(schemaPath, 'utf8');
    const createDatabasePattern = /CREATE DATABASE IF NOT EXISTS invoiceai\b/i;
    const useDatabasePattern = /\bUSE invoiceai\s*;/i;
    if (!createDatabasePattern.test(sql) || !useDatabasePattern.test(sql)) {
      throw new Error('Schema file is missing its database creation or selection statement.');
    }
    sql = sql
      .replace(createDatabasePattern, `CREATE DATABASE IF NOT EXISTS ${quotedDatabaseName}`)
      .replace(useDatabasePattern, `USE ${quotedDatabaseName};`);
    console.log('📄 Executing database schema migration...');
    await connection.query(sql);

    // CREATE TABLE IF NOT EXISTS does not evolve existing installations.
    const [columns] = await connection.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'invoice_reminders' AND COLUMN_NAME = 'cadence_day'`,
      [databaseName]
    );
    if (!columns.length) {
      await connection.query('ALTER TABLE invoice_reminders ADD COLUMN cadence_day TINYINT UNSIGNED NULL AFTER remind_at');
    }
    const [indexes] = await connection.query(
      `SELECT INDEX_NAME FROM INFORMATION_SCHEMA.STATISTICS
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'invoice_reminders' AND INDEX_NAME = 'uq_reminders_cadence'`,
      [databaseName]
    );
    if (!indexes.length) {
      await connection.query('ALTER TABLE invoice_reminders ADD UNIQUE KEY uq_reminders_cadence (invoice_id, user_id, channel, cadence_day)');
    }

    const userProfileColumns = [
      { name: 'bank_name', definition: 'VARCHAR(100) NULL AFTER phone' },
      { name: 'account_no', definition: 'VARCHAR(50) NULL AFTER bank_name' },
      { name: 'ifsc', definition: 'VARCHAR(20) NULL AFTER account_no' },
      { name: 'upi_id', definition: 'VARCHAR(100) NULL AFTER ifsc' },
    ];
    for (const column of userProfileColumns) {
      const [existing] = await connection.query(
        `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
          WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'users' AND COLUMN_NAME = ?`,
        [databaseName, column.name]
      );
      if (!existing.length) {
        await connection.query(`ALTER TABLE users ADD COLUMN ${column.name} ${column.definition}`);
      }
    }

    const [itemColumns] = await connection.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'invoice_items' AND COLUMN_NAME = 'hsn_sac_code'`,
      [databaseName]
    );
    if (!itemColumns.length) {
      await connection.query('ALTER TABLE invoice_items ADD COLUMN hsn_sac_code VARCHAR(20) NULL AFTER unit');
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
