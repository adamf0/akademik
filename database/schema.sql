CREATE DATABASE IF NOT EXISTS cendekia_lms
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE cendekia_lms;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(140) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('LEARNER', 'CREATOR', 'ADMIN') NOT NULL DEFAULT 'LEARNER',
  phone_number VARCHAR(30) NULL,
  profession_label VARCHAR(120) NULL,
  institution_name VARCHAR(160) NULL,
  city VARCHAR(100) NULL,
  bio TEXT NULL,
  profile_completed TINYINT(1) NOT NULL DEFAULT 0,
  creator_fee_agreed_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS creator_bank_accounts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  bank_name VARCHAR(100) NOT NULL,
  account_number VARCHAR(60) NOT NULL,
  account_holder_name VARCHAR(140) NOT NULL,
  is_primary TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_creator_bank_user (user_id),
  CONSTRAINT fk_creator_bank_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS courses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  creator_id INT NOT NULL,
  slug VARCHAR(160) NOT NULL UNIQUE,
  title VARCHAR(200) NOT NULL,
  subtitle VARCHAR(320) NOT NULL,
  description TEXT NOT NULL,
  level_label VARCHAR(60) NOT NULL DEFAULT 'Semua Tingkat',
  thumbnail_url VARCHAR(500) NOT NULL,
  pricing_type ENUM('FREE', 'PAID') NOT NULL DEFAULT 'PAID',
  price_idr INT UNSIGNED NOT NULL DEFAULT 0,
  bank_name VARCHAR(100) NULL,
  bank_account_number VARCHAR(60) NULL,
  bank_account_holder VARCHAR(140) NULL,
  is_published TINYINT(1) NOT NULL DEFAULT 1,
  deleted_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_courses_creator (creator_id),
  INDEX idx_courses_published_pricing (is_published, pricing_type),
  INDEX idx_courses_deleted (deleted_at),
  CONSTRAINT fk_courses_creator FOREIGN KEY (creator_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS course_modules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  course_id INT NOT NULL,
  title VARCHAR(200) NOT NULL,
  sort_order INT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_modules_course_sort (course_id, sort_order),
  CONSTRAINT fk_modules_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS course_lessons (
  id INT AUTO_INCREMENT PRIMARY KEY,
  module_id INT NOT NULL,
  course_id INT NOT NULL,
  title VARCHAR(220) NOT NULL,
  summary TEXT NULL,
  video_url VARCHAR(500) NOT NULL,
  duration_seconds INT UNSIGNED NOT NULL DEFAULT 60,
  is_free_preview TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT UNSIGNED NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_lessons_module_sort (module_id, sort_order),
  INDEX idx_lessons_course_sort (course_id, sort_order),
  CONSTRAINT fk_lessons_module FOREIGN KEY (module_id) REFERENCES course_modules(id) ON DELETE CASCADE,
  CONSTRAINT fk_lessons_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_code VARCHAR(40) NOT NULL UNIQUE,
  user_id INT NOT NULL,
  course_id INT NOT NULL,
  base_price_idr INT UNSIGNED NOT NULL DEFAULT 0,
  platform_fee_idr INT UNSIGNED NOT NULL DEFAULT 0,
  amount_idr INT UNSIGNED NOT NULL,
  bank_name VARCHAR(100) NOT NULL,
  bank_account_number VARCHAR(60) NOT NULL,
  bank_account_holder VARCHAR(140) NOT NULL,
  buyer_name VARCHAR(140) NOT NULL,
  buyer_email VARCHAR(180) NOT NULL,
  status ENUM('PENDING', 'VERIFIED', 'EXPIRED', 'CANCELLED') NOT NULL DEFAULT 'PENDING',
  expires_at TIMESTAMP NULL,
  payment_proof_url VARCHAR(500) NULL DEFAULT NULL,
  payment_proof_note VARCHAR(300) NULL DEFAULT NULL,
  payment_confirmed_at TIMESTAMP NULL DEFAULT NULL,
  verification_note VARCHAR(300) NULL,
  verified_by INT NULL,
  verified_at TIMESTAMP NULL,
  payout_status ENUM('NOT_APPLICABLE', 'UNPAID', 'PAID') NOT NULL DEFAULT 'NOT_APPLICABLE',
  payout_amount_idr INT UNSIGNED NOT NULL DEFAULT 0,
  payout_at TIMESTAMP NULL DEFAULT NULL,
  payout_by INT NULL DEFAULT NULL,
  payout_note VARCHAR(300) NULL DEFAULT NULL,
  payout_proof_url VARCHAR(500) NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_orders_course_status (course_id, status),
  INDEX idx_orders_status_expires (status, expires_at),
  INDEX idx_orders_user_course (user_id, course_id),
  INDEX idx_orders_payout_status (status, payout_status),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_orders_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  CONSTRAINT fk_orders_verifier FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_orders_payout_by FOREIGN KEY (payout_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS enrollments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  course_id INT NOT NULL,
  payment_order_id INT NULL,
  access_type ENUM('FREE', 'PAID_VERIFIED') NOT NULL,
  enrolled_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at TIMESTAMP NULL,
  UNIQUE KEY uq_enrollment_user_course (user_id, course_id),
  CONSTRAINT fk_enrollments_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_enrollments_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  CONSTRAINT fk_enrollments_order FOREIGN KEY (payment_order_id) REFERENCES payment_orders(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lesson_progress (
  id INT AUTO_INCREMENT PRIMARY KEY,
  enrollment_id INT NOT NULL,
  lesson_id INT NOT NULL,
  completed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_progress_enrollment_lesson (enrollment_id, lesson_id),
  CONSTRAINT fk_progress_enrollment FOREIGN KEY (enrollment_id) REFERENCES enrollments(id) ON DELETE CASCADE,
  CONSTRAINT fk_progress_lesson FOREIGN KEY (lesson_id) REFERENCES course_lessons(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS certificates (
  id INT AUTO_INCREMENT PRIMARY KEY,
  certificate_code VARCHAR(48) NOT NULL UNIQUE,
  enrollment_id INT NOT NULL UNIQUE,
  user_id INT NOT NULL,
  course_id INT NOT NULL,
  recipient_name VARCHAR(140) NOT NULL,
  course_title VARCHAR(200) NOT NULL,
  creator_name VARCHAR(140) NOT NULL,
  issued_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_cert_enrollment FOREIGN KEY (enrollment_id) REFERENCES enrollments(id) ON DELETE CASCADE,
  CONSTRAINT fk_cert_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_cert_course FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS email_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  payment_order_id INT NULL,
  recipient_email VARCHAR(180) NOT NULL,
  subject VARCHAR(240) NOT NULL,
  html_body MEDIUMTEXT NOT NULL,
  delivery_status ENUM('SENT', 'PREVIEW_ONLY', 'FAILED') NOT NULL,
  error_message TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_email_logs_order (payment_order_id),
  CONSTRAINT fk_email_order FOREIGN KEY (payment_order_id) REFERENCES payment_orders(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
