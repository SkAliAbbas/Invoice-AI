const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');

async function seedData() {
  console.log('🌱 Starting database seeding...');

  const connection = await mysql.createConnection({
    host:     process.env.DB_HOST || 'localhost',
    port:     parseInt(process.env.DB_PORT || '3306'),
    user:     process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'invoiceai',
  });

  try {
    // 1. Create or get Demo User
    const demoEmail = 'demo@invoiceai.com';
    const [existingUsers] = await connection.query('SELECT id FROM users WHERE email = ?', [demoEmail]);

    let userId;
    if (existingUsers.length > 0) {
      userId = existingUsers[0].id;
      console.log(`ℹ️ Demo user already exists with ID: ${userId}`);
    } else {
      const hashedPassword = await bcrypt.hash('Demo@12345', 12);
      const [res] = await connection.query(
        `INSERT INTO users (name, email, password_hash, business_name, gstin, address, phone, currency, is_verified)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          'Demo Admin',
          demoEmail,
          hashedPassword,
          'TechCraft Solutions LLP',
          '29ABCDE1234F1Z5',
          '#42, 4th Block, Koramangala, Bengaluru, Karnataka 560034',
          '+91 9876543210',
          'INR',
        ]
      );
      userId = res.insertId;
      console.log(`✅ Created Demo User (ID: ${userId}) - Email: demo@invoiceai.com / Password: Demo@12345`);
    }

    // 2. Customers
    const customers = [
      {
        name: 'Rahul Sharma',
        email: 'rahul@acmesolutions.in',
        phone: '+91 9811122233',
        company: 'Acme Solutions Pvt Ltd',
        gstin: '29AABCS1429B1ZB',
        address: '102 Embassy Square, MG Road',
        city: 'Bengaluru',
        state: 'Karnataka',
        pincode: '560001',
      },
      {
        name: 'Priya Patel',
        email: 'priya@nexgentraders.com',
        phone: '+91 9822233344',
        company: 'NexGen Enterprises',
        gstin: '24AAACN1984Q1ZK',
        address: '5th Floor, Trade Center, Navrangpura',
        city: 'Ahmedabad',
        state: 'Gujarat',
        pincode: '380009',
      },
      {
        name: 'Amit Verma',
        email: 'amit@vermatech.com',
        phone: '+91 9833344455',
        company: 'Verma Tech Systems',
        gstin: '27AAAFV4912M1Z0',
        address: 'Unit 401, Mindspace IT Park, Malad West',
        city: 'Mumbai',
        state: 'Maharashtra',
        pincode: '400064',
      },
    ];

    const customerIds = [];
    for (const c of customers) {
      const [exists] = await connection.query(
        'SELECT id FROM customers WHERE user_id = ? AND email = ?',
        [userId, c.email]
      );
      if (exists.length > 0) {
        customerIds.push(exists[0].id);
      } else {
        const [res] = await connection.query(
          `INSERT INTO customers (user_id, name, email, phone, company, gstin, address, city, state, pincode, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
          [userId, c.name, c.email, c.phone, c.company, c.gstin, c.address, c.city, c.state, c.pincode]
        );
        customerIds.push(res.insertId);
      }
    }
    console.log(`✅ Seeded ${customerIds.length} Customers`);

    // 3. Products
    const products = [
      {
        name: 'Enterprise Cloud Architecture Consulting',
        description: 'Monthly cloud infrastructure design, review and advisory services',
        category: 'Services',
        unit: 'hrs',
        price: 3500.0,
        gst_rate: 18.0,
        hsn_sac_code: '998311',
        is_service: 1,
      },
      {
        name: 'Full Stack Web Application Development',
        description: 'Custom React & Node.js application sprint module delivery',
        category: 'Services',
        unit: 'sprint',
        price: 45000.0,
        gst_rate: 18.0,
        hsn_sac_code: '998314',
        is_service: 1,
      },
      {
        name: 'Managed DevOps & CI/CD Pipeline Support',
        description: 'Monthly automated deployment monitoring and Docker/K8s maintenance',
        category: 'Support',
        unit: 'month',
        price: 15000.0,
        gst_rate: 18.0,
        hsn_sac_code: '998313',
        is_service: 1,
      },
      {
        name: 'Hardware IoT Gateway Device v2',
        description: 'Industrial grade Edge telemetry controller unit',
        category: 'Hardware',
        unit: 'piece',
        price: 12500.0,
        gst_rate: 18.0,
        hsn_sac_code: '851762',
        is_service: 0,
      },
    ];

    const productIds = [];
    for (const p of products) {
      const [exists] = await connection.query(
        'SELECT id FROM products WHERE user_id = ? AND name = ?',
        [userId, p.name]
      );
      if (exists.length > 0) {
        productIds.push(exists[0].id);
      } else {
        const [res] = await connection.query(
          `INSERT INTO products (user_id, name, description, category, unit, price, gst_rate, hsn_sac_code, is_service, is_active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [userId, p.name, p.description, p.category, p.unit, p.price, p.gst_rate, p.hsn_sac_code, p.is_service]
        );
        productIds.push(res.insertId);
      }
    }
    console.log(`✅ Seeded ${productIds.length} Products`);

    // 4. Invoices & Sequences
    const [seq] = await connection.query('SELECT * FROM invoice_sequences WHERE user_id = ?', [userId]);
    if (seq.length === 0) {
      await connection.query('INSERT INTO invoice_sequences (user_id, last_number, prefix) VALUES (?, 2, "INV")', [userId]);
    }

    const [existingInv] = await connection.query('SELECT id FROM invoices WHERE user_id = ?', [userId]);
    if (existingInv.length === 0) {
      // Invoice 1: Paid
      const [inv1] = await connection.query(
        `INSERT INTO invoices (user_id, customer_id, invoice_number, invoice_date, due_date, status, subtotal, cgst_amount, sgst_amount, igst_amount, total_amount, amount_paid, is_interstate, notes, terms)
         VALUES (?, ?, 'INV-0001', CURDATE() - INTERVAL 15 DAY, CURDATE() + INTERVAL 15 DAY, 'paid', 45000.00, 4050.00, 4050.00, 0.00, 53100.00, 53100.00, 0, 'Sprint 1 delivery accepted.', 'Payment due within 30 days')`,
        [userId, customerIds[0]]
      );
      await connection.query(
        `INSERT INTO invoice_items (invoice_id, product_id, name, description, quantity, unit, unit_price, gst_rate, gst_amount, total_price)
         VALUES (?, ?, ?, ?, 1.0, 'sprint', 45000.00, 18.00, 8100.00, 53100.00)`,
        [inv1.insertId, productIds[1], products[1].name, products[1].description]
      );
      await connection.query(
        `INSERT INTO payments (invoice_id, user_id, amount, payment_date, payment_method, reference_no, notes)
         VALUES (?, ?, 53100.00, CURDATE() - INTERVAL 5 DAY, 'bank_transfer', 'NEFT-88992211', 'Full payment received via NEFT')`,
        [inv1.insertId, userId]
      );

      // Invoice 2: Sent (Pending)
      const [inv2] = await connection.query(
        `INSERT INTO invoices (user_id, customer_id, invoice_number, invoice_date, due_date, status, subtotal, cgst_amount, sgst_amount, igst_amount, total_amount, amount_paid, is_interstate, notes, terms)
         VALUES (?, ?, 'INV-0002', CURDATE() - INTERVAL 3 DAY, CURDATE() + INTERVAL 27 DAY, 'sent', 35000.00, 0.00, 0.00, 6300.00, 41300.00, 0.00, 1, 'Monthly consulting retainer.', 'Payment due within 30 days')`,
        [userId, customerIds[1]]
      );
      await connection.query(
        `INSERT INTO invoice_items (invoice_id, product_id, name, description, quantity, unit, unit_price, gst_rate, gst_amount, total_price)
         VALUES (?, ?, ?, ?, 10.0, 'hrs', 3500.00, 18.00, 6300.00, 41300.00)`,
        [inv2.insertId, productIds[0], products[0].name, products[0].description]
      );

      console.log('✅ Seeded 2 Invoices with Line Items and Payment record');
    }

    console.log('\n🎉 Seed data successfully added!');
  } catch (error) {
    console.error('❌ Seeding error:', error.message);
    process.exitCode = 1;
  } finally {
    await connection.end();
  }
}

seedData();
