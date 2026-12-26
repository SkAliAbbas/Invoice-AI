const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host:               process.env.DB_HOST     || 'localhost',
  port:               parseInt(process.env.DB_PORT || '3306'),
  user:               process.env.DB_USER     || 'root',
  password:           process.env.DB_PASSWORD || '',
  database:           process.env.DB_NAME     || 'invoiceai',
  waitForConnections: true,
  connectionLimit:    10,
  queueLimit:         0,
  timezone:           '+05:30',  // IST
  dateStrings:        ['DATE'],
  charset:            'utf8mb4',
});

// Test connection on startup
pool.getConnection()
  .then(conn => {
    console.log('✅ MySQL connected successfully to database:', process.env.DB_NAME || 'invoiceai');
    conn.release();
  })
  .catch(err => {
    console.error('❌ MySQL connection failed:', err.message);
    if (err.code === 'ER_ACCESS_DENIED_ERROR') {
      console.error('👉 TIP: Update your MySQL password in backend/.env: DB_PASSWORD=your_password');
    } else if (err.code === 'ER_BAD_DB_ERROR') {
      console.error('👉 TIP: Run "npm run db:migrate" to create the database schema.');
    }
  });

module.exports = pool;
