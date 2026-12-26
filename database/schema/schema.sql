-- ============================================================
-- InvoiceAI - MySQL Database Schema
-- Phase 1: Foundation
-- ============================================================

CREATE DATABASE IF NOT EXISTS invoiceai
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE invoiceai;

-- ============================================================
-- USERS TABLE
-- Business owners who use InvoiceAI
-- ============================================================
CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name          VARCHAR(100)  NOT NULL,
  email         VARCHAR(150)  NOT NULL UNIQUE,
  password_hash VARCHAR(255)  NULL,          -- NULL for Google OAuth users
  google_id     VARCHAR(100)  NULL UNIQUE,   -- Google OAuth sub
  avatar_url    VARCHAR(500)  NULL,
  business_name VARCHAR(150)  NULL,
  gstin         VARCHAR(20)   NULL,          -- GST registration number
  address       TEXT          NULL,
  phone         VARCHAR(20)   NULL,
  bank_name     VARCHAR(100)  NULL,
  account_no    VARCHAR(50)   NULL,
  ifsc          VARCHAR(20)   NULL,
  upi_id        VARCHAR(100)  NULL,
  currency      CHAR(3)       NOT NULL DEFAULT 'INR',
  is_verified   TINYINT(1)    NOT NULL DEFAULT 0,
  refresh_token TEXT          NULL,
  created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_email (email),
  INDEX idx_google_id (google_id)
) ENGINE=InnoDB;

-- ============================================================
-- CUSTOMERS TABLE
-- Clients/customers of the business owner
-- ============================================================
CREATE TABLE IF NOT EXISTS customers (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id         INT UNSIGNED  NOT NULL,
  name            VARCHAR(100)  NOT NULL,
  email           VARCHAR(150)  NULL,
  phone           VARCHAR(20)   NULL,
  company         VARCHAR(150)  NULL,
  gstin           VARCHAR(20)   NULL,
  address         TEXT          NULL,
  city            VARCHAR(80)   NULL,
  state           VARCHAR(80)   NULL,
  pincode         VARCHAR(10)   NULL,
  payment_score   TINYINT UNSIGNED NULL,
  avg_days_to_pay SMALLINT UNSIGNED NULL,
  status          ENUM('active','inactive') NOT NULL DEFAULT 'active',
  notes           TEXT          NULL,
  created_at      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_customers_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_customers_user (user_id),
  INDEX idx_customers_email (email)
) ENGINE=InnoDB;

-- ============================================================
-- PRODUCTS TABLE
-- Product/service catalog
-- ============================================================
CREATE TABLE IF NOT EXISTS products (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id       INT UNSIGNED  NOT NULL,
  name          VARCHAR(200)  NOT NULL,
  description   TEXT          NULL,
  category      VARCHAR(100)  NULL,
  unit          VARCHAR(50)   NOT NULL DEFAULT 'unit',
  price         DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  gst_rate      DECIMAL(5,2)  NOT NULL DEFAULT 18.00,
  hsn_sac_code  VARCHAR(20)   NULL,
  is_service    TINYINT(1)    NOT NULL DEFAULT 0,
  is_active     TINYINT(1)    NOT NULL DEFAULT 1,
  created_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_products_user (user_id),
  INDEX idx_products_name (name)
) ENGINE=InnoDB;

-- ============================================================
-- INVOICES TABLE
-- Invoice header records
-- ============================================================
CREATE TABLE IF NOT EXISTS invoices (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id         INT UNSIGNED  NOT NULL,
  customer_id     INT UNSIGNED  NOT NULL,
  invoice_number  VARCHAR(50)   NOT NULL,
  invoice_date    DATE          NOT NULL,
  due_date        DATE          NOT NULL,
  status          ENUM('draft','sent','paid','partial','overdue','cancelled') NOT NULL DEFAULT 'draft',
  subtotal        DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  cgst_amount     DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  sgst_amount     DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  igst_amount     DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  total_amount    DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  amount_paid     DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  is_interstate   TINYINT(1)    NOT NULL DEFAULT 0,
  notes           TEXT          NULL,
  terms           TEXT          NULL,
  pdf_path        VARCHAR(500)  NULL,
  created_via_nlp TINYINT(1)    NOT NULL DEFAULT 0,
  created_at      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_invoices_user     FOREIGN KEY (user_id)     REFERENCES users(id)     ON DELETE CASCADE,
  CONSTRAINT fk_invoices_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE RESTRICT,
  UNIQUE KEY uq_invoice_number (user_id, invoice_number),
  INDEX idx_invoices_user     (user_id),
  INDEX idx_invoices_customer (customer_id),
  INDEX idx_invoices_status   (status),
  INDEX idx_invoices_due_date (due_date)
) ENGINE=InnoDB;

-- ============================================================
-- INVOICE ITEMS TABLE
-- Line items within each invoice
-- ============================================================
CREATE TABLE IF NOT EXISTS invoice_items (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_id    INT UNSIGNED  NOT NULL,
  product_id    INT UNSIGNED  NULL,
  name          VARCHAR(200)  NOT NULL,
  description   TEXT          NULL,
  quantity      DECIMAL(10,3) NOT NULL DEFAULT 1.000,
  unit          VARCHAR(50)   NOT NULL DEFAULT 'unit',
  hsn_sac_code  VARCHAR(20)   NULL,
  unit_price    DECIMAL(12,2) NOT NULL,
  gst_rate      DECIMAL(5,2)  NOT NULL DEFAULT 0.00,
  gst_amount    DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_price   DECIMAL(14,2) NOT NULL,
  sort_order    TINYINT       NOT NULL DEFAULT 0,
  CONSTRAINT fk_items_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  CONSTRAINT fk_items_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
  INDEX idx_items_invoice (invoice_id)
) ENGINE=InnoDB;

-- ============================================================
-- PAYMENTS TABLE
-- Payment records (partial / full)
-- ============================================================
CREATE TABLE IF NOT EXISTS payments (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_id      INT UNSIGNED  NOT NULL,
  user_id         INT UNSIGNED  NOT NULL,
  amount          DECIMAL(14,2) NOT NULL,
  payment_date    DATE          NOT NULL,
  payment_method  ENUM('cash','bank_transfer','upi','cheque','card','other') NOT NULL DEFAULT 'bank_transfer',
  reference_no    VARCHAR(100)  NULL,
  notes           TEXT          NULL,
  created_at      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_payments_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  CONSTRAINT fk_payments_user    FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
  INDEX idx_payments_invoice (invoice_id),
  INDEX idx_payments_user    (user_id),
  INDEX idx_payments_date    (payment_date)
) ENGINE=InnoDB;

-- ============================================================
-- PAYMENT LINKS AND PROVIDER WEBHOOK IDEMPOTENCY
-- ============================================================
CREATE TABLE IF NOT EXISTS invoice_payment_links (
  id                INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_id        INT UNSIGNED NOT NULL,
  user_id           INT UNSIGNED NOT NULL,
  provider          VARCHAR(30) NOT NULL DEFAULT 'razorpay',
  provider_link_id  VARCHAR(100) NOT NULL,
  reference_id      VARCHAR(40) NOT NULL,
  short_url         VARCHAR(500) NOT NULL,
  amount            DECIMAL(14,2) NOT NULL,
  amount_paid       DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  status            VARCHAR(32) NOT NULL DEFAULT 'issued',
  created_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_payment_links_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  CONSTRAINT fk_payment_links_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_payment_link_provider_id (provider, provider_link_id),
  UNIQUE KEY uq_payment_link_reference_id (provider, reference_id),
  INDEX idx_payment_links_invoice (invoice_id),
  INDEX idx_payment_links_user (user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payment_provider_events (
  id                   INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  provider             VARCHAR(30) NOT NULL DEFAULT 'razorpay',
  provider_event_id    VARCHAR(128) NOT NULL,
  provider_payment_id  VARCHAR(128) NOT NULL,
  payment_link_id      INT UNSIGNED NOT NULL,
  invoice_id           INT UNSIGNED NOT NULL,
  user_id              INT UNSIGNED NOT NULL,
  event_type           VARCHAR(64) NOT NULL,
  amount               DECIMAL(14,2) NOT NULL,
  created_at           TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_provider_event_link FOREIGN KEY (payment_link_id) REFERENCES invoice_payment_links(id) ON DELETE CASCADE,
  CONSTRAINT fk_provider_event_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  CONSTRAINT fk_provider_event_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  UNIQUE KEY uq_provider_event_id (provider, provider_event_id),
  UNIQUE KEY uq_provider_payment_id (provider, provider_payment_id),
  INDEX idx_provider_events_invoice (invoice_id)
) ENGINE=InnoDB;

-- ============================================================
-- INVOICE REMINDERS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS invoice_reminders (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_id      INT UNSIGNED  NOT NULL,
  user_id         INT UNSIGNED  NOT NULL,
  remind_at       DATETIME      NOT NULL,
  cadence_day     TINYINT UNSIGNED NULL COMMENT 'Automatic overdue cadence slot: 1, 7, or 14; NULL for manual reminders',
  channel         ENUM('email','whatsapp') NOT NULL DEFAULT 'email',
  status          ENUM('pending','sent','failed') NOT NULL DEFAULT 'pending',
  sent_at         DATETIME      NULL,
  error_message   TEXT          NULL,
  created_at      TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_reminders_invoice FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  CONSTRAINT fk_reminders_user    FOREIGN KEY (user_id)    REFERENCES users(id)    ON DELETE CASCADE,
  INDEX idx_reminders_status    (status),
  INDEX idx_reminders_remind_at (remind_at),
  UNIQUE KEY uq_reminders_cadence (invoice_id, user_id, channel, cadence_day)
) ENGINE=InnoDB;

-- ============================================================
-- RECURRING INVOICE SCHEDULES
-- Templates are processed by the backend scheduler once due.
-- ============================================================
CREATE TABLE IF NOT EXISTS recurring_invoices (
  id                          INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id                     INT UNSIGNED NOT NULL,
  customer_id                 INT UNSIGNED NOT NULL,
  name                        VARCHAR(120) NOT NULL,
  template_items              JSON NOT NULL,
  frequency                   ENUM('weekly','monthly','quarterly') NOT NULL,
  next_date                   DATE NOT NULL,
  anchor_day                  TINYINT UNSIGNED NOT NULL,
  due_days                    SMALLINT UNSIGNED NOT NULL DEFAULT 15,
  is_interstate               TINYINT(1) NOT NULL DEFAULT 0,
  notes                       TEXT NULL,
  terms                       TEXT NULL,
  is_active                   TINYINT(1) NOT NULL DEFAULT 1,
  last_generated_invoice_id   INT UNSIGNED NULL,
  last_generated_at           DATETIME NULL,
  last_error                  VARCHAR(500) NULL,
  created_at                  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at                  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_recurring_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_recurring_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
  CONSTRAINT fk_recurring_invoice FOREIGN KEY (last_generated_invoice_id) REFERENCES invoices(id) ON DELETE SET NULL,
  INDEX idx_recurring_due (is_active, next_date),
  INDEX idx_recurring_customer (customer_id)
) ENGINE=InnoDB;

-- ============================================================
-- INVOICE SEQUENCE TABLE
-- Per-user auto-incrementing invoice number
-- ============================================================
CREATE TABLE IF NOT EXISTS invoice_sequences (
  user_id     INT UNSIGNED NOT NULL PRIMARY KEY,
  last_number INT UNSIGNED NOT NULL DEFAULT 0,
  prefix      VARCHAR(20)  NOT NULL DEFAULT 'INV',
  CONSTRAINT fk_seq_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;
