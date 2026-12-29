-- VTS NGO Management System
-- MySQL 8.0+ Compatible Reference Schema (SRS Section 5: MySQL / Firebase)
-- Runtime uses SQLite via Node.js built-in node:sqlite with identical tables,
-- constraints, indexes, and immutable donation ledger triggers.

CREATE TABLE users (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin', 'donor', 'volunteer', 'staff') NOT NULL,
  phone VARCHAR(40) NOT NULL DEFAULT '',
  status ENUM('active', 'suspended') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE volunteer_profiles (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NOT NULL UNIQUE,
  skills TEXT NOT NULL,
  availability VARCHAR(255) NOT NULL DEFAULT '',
  interests TEXT NOT NULL,
  bio TEXT NOT NULL,
  approval_status ENUM('pending', 'approved', 'rejected') NOT NULL DEFAULT 'pending',
  reviewed_by BIGINT NULL,
  reviewed_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (reviewed_by) REFERENCES users(id)
);

CREATE TABLE campaigns (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  category ENUM('Education', 'Healthcare', 'Relief', 'Food & Nutrition', 'Clean Water', 'Environment', 'Community') NOT NULL,
  description TEXT NOT NULL,
  target_amount DECIMAL(14,2) NOT NULL CHECK (target_amount > 0),
  raised_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00 CHECK (raised_amount >= 0),
  deadline DATE NOT NULL,
  status ENUM('active', 'paused', 'closed') NOT NULL DEFAULT 'active',
  location VARCHAR(200) NOT NULL DEFAULT '',
  image_key VARCHAR(40) NOT NULL DEFAULT 'education',
  image_url MEDIUMTEXT NULL,
  image_urls JSON NULL,
  unit_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00 CHECK (unit_cost >= 0),
  unit_label VARCHAR(100) NOT NULL DEFAULT '',
  created_by BIGINT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE donations (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  transaction_id VARCHAR(64) NOT NULL UNIQUE,
  receipt_number VARCHAR(64) NOT NULL UNIQUE,
  donor_id BIGINT NOT NULL,
  campaign_id BIGINT NULL,
  amount DECIMAL(14,2) NOT NULL CHECK (amount > 0),
  donation_type ENUM('one-time', 'monthly', 'quarterly') NOT NULL,
  payment_method ENUM('UPI', 'Card', 'Net Banking', 'Bank Transfer') NOT NULL,
  is_anonymous TINYINT(1) NOT NULL DEFAULT 0,
  note VARCHAR(500) NOT NULL DEFAULT '',
  status ENUM('confirmed') NOT NULL DEFAULT 'confirmed',
  payment_order_id VARCHAR(80) NOT NULL DEFAULT '',
  payment_gateway_id VARCHAR(80) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (donor_id) REFERENCES users(id),
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id)
);

DELIMITER $$
CREATE TRIGGER prevent_donation_update
BEFORE UPDATE ON donations FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Confirmed donation ledger entries are immutable.';
END$$

CREATE TRIGGER prevent_donation_delete
BEFORE DELETE ON donations FOR EACH ROW
BEGIN
  SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Confirmed donation ledger entries cannot be deleted.';
END$$
DELIMITER ;

CREATE TABLE events (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  campaign_id BIGINT NULL,
  description TEXT NOT NULL,
  event_date DATE NOT NULL,
  event_time VARCHAR(40) NOT NULL DEFAULT '09:00 AM',
  location VARCHAR(255) NOT NULL,
  capacity INT NOT NULL DEFAULT 30,
  status ENUM('upcoming', 'completed', 'cancelled') NOT NULL DEFAULT 'upcoming',
  created_by BIGINT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE event_registrations (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  event_id BIGINT NOT NULL,
  volunteer_id BIGINT NOT NULL,
  assigned_task VARCHAR(255) NOT NULL DEFAULT 'General Field Support',
  attendance_status ENUM('registered', 'present', 'absent', 'excused') NOT NULL DEFAULT 'registered',
  hours_logged DECIMAL(6,2) NOT NULL DEFAULT 0.00,
  hours_status ENUM('none', 'submitted', 'verified') NOT NULL DEFAULT 'none',
  volunteer_notes TEXT NOT NULL,
  certificate_code VARCHAR(64) NULL UNIQUE,
  marked_by BIGINT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_event_volunteer (event_id, volunteer_id),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (volunteer_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (marked_by) REFERENCES users(id)
);

CREATE TABLE beneficiaries (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  full_name VARCHAR(200) NOT NULL,
  id_reference VARCHAR(60) NOT NULL,
  contact VARCHAR(100) NOT NULL,
  location VARCHAR(200) NOT NULL,
  household_size INT NOT NULL DEFAULT 1,
  vulnerability_group VARCHAR(100) NOT NULL DEFAULT 'General',
  notes TEXT NOT NULL,
  created_by BIGINT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (created_by) REFERENCES users(id)
);

CREATE TABLE aid_distributions (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  beneficiary_id BIGINT NOT NULL,
  campaign_id BIGINT NULL,
  event_id BIGINT NULL,
  aid_category VARCHAR(120) NOT NULL,
  quantity DECIMAL(10,2) NOT NULL DEFAULT 1,
  unit VARCHAR(40) NOT NULL DEFAULT 'Kit',
  estimated_value DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  distribution_date DATE NOT NULL,
  notes TEXT NOT NULL,
  recorded_by BIGINT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (beneficiary_id) REFERENCES beneficiaries(id) ON DELETE CASCADE,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
  FOREIGN KEY (event_id) REFERENCES events(id),
  FOREIGN KEY (recorded_by) REFERENCES users(id)
);

CREATE TABLE expenses (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  campaign_id BIGINT NULL,
  category ENUM('Program Supplies', 'Logistics', 'Medical Equipment', 'Education Materials', 'Venue & Events', 'Staff Operations', 'Administration', 'Emergency Relief') NOT NULL,
  vendor VARCHAR(200) NOT NULL,
  purpose VARCHAR(500) NOT NULL,
  amount DECIMAL(14,2) NOT NULL CHECK (amount > 0),
  expense_date DATE NOT NULL,
  reference_no VARCHAR(80) NOT NULL DEFAULT '',
  recorded_by BIGINT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id),
  FOREIGN KEY (recorded_by) REFERENCES users(id)
);

CREATE TABLE campaign_updates (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  campaign_id BIGINT NOT NULL,
  title VARCHAR(200) NOT NULL,
  summary TEXT NOT NULL,
  amount_deployed DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  posted_by BIGINT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
  FOREIGN KEY (posted_by) REFERENCES users(id)
);

CREATE TABLE audit_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT NULL,
  user_role VARCHAR(30) NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(60) NOT NULL,
  entity_id VARCHAR(60) NULL,
  details TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE otp_codes (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  identifier VARCHAR(180) NOT NULL,
  channel ENUM('email', 'mobile') NOT NULL,
  purpose ENUM('login', 'register') NOT NULL,
  code_hash VARCHAR(255) NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  consumed_at TIMESTAMP NULL,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_otp_identifier (identifier, purpose)
);
