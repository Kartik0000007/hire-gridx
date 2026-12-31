const fs = require("fs");
const path = require("path");
const { pool } = require("../config/database");
const env = require("../config/env");
const bcrypt = require("bcrypt");

const PLATFORM_TABLES = [
  "companies",
  "branches",
  "hierarchy_nodes",
  "modules",
  "plans",
  "revision_modules",
  "exams",
  "placement_mission_cycles",
];

/**
 * DATA-003 / FUNC-007: Transactional migration runner.
 * Wraps a query factory in BEGIN / COMMIT / ROLLBACK.
 * Rethrows errors so server startup fails fast on schema corruption.
 */
async function runMigration(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Runs a single versioned migration inside a transaction if not yet recorded
 * in `schema_migrations`, recording its version atomically on commit.
 */
async function ensureVersionedMigration(version, label, fn) {
  const check = await pool.query(
    `SELECT 1 FROM schema_migrations WHERE version = $1`,
    [version]
  );
  if (check.rows.length > 0) {
    return false;
  }

  console.log(`Running ${label} (${version})...`);
  await runMigration(async (client) => {
    await fn(client);
    await client.query(
      `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
      [version]
    );
  });
  console.log(`${label} (${version}) completed.`);
  return true;
}

/**
 * Idempotent helper to seed the configured super-admin user.
 */
async function seedSuperAdmin(db = pool) {
  const seedEmail = env.ADMIN_EMAIL;
  const seedPassword = env.ADMIN_PASSWORD;
  const seedName = env.ADMIN_NAME || "Admin";
  if (!seedEmail || !seedPassword) return;

  const adminCheck = await db.query(
    `SELECT id FROM admin_users WHERE email = $1`,
    [seedEmail]
  );
  if (adminCheck.rows.length === 0) {
    const hashedPassword = await bcrypt.hash(seedPassword, 10);
    const adminId = "super_admin_" + seedName.toLowerCase().replace(/\s+/g, "_");
    await db.query(
      `INSERT INTO admin_users (id, email, password, name, role)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (email) DO NOTHING`,
      [adminId, seedEmail, hashedPassword, seedName, "admin"]
    );
    console.log(`Super admin user ${seedName} seeded successfully.`);
  }
}

/* ─── v1: Initial Schema (runs once on fresh DB) ───────────────────────── */
const v1Tables = `
  -- branches
  CREATE TABLE IF NOT EXISTS branches (
    id VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) UNIQUE NOT NULL,
    code VARCHAR(50) UNIQUE NOT NULL,
    description TEXT,
    status VARCHAR(50) DEFAULT 'ACTIVE',
    is_general BOOLEAN DEFAULT FALSE,
    created_by VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_branches_unique_general
    ON branches (is_general) WHERE (is_general = TRUE);

  -- companies
  CREATE TABLE IF NOT EXISTS companies (
    id VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) UNIQUE NOT NULL,
    description TEXT,
    logo_url TEXT,
    is_premium BOOLEAN DEFAULT FALSE,
    sell_type VARCHAR(100) DEFAULT 'pack',
    price NUMERIC(10, 2) DEFAULT 0,
    display_order INTEGER,
    access_type VARCHAR(100) DEFAULT 'free',
    created_by VARCHAR(255),
    created_at BIGINT,
    updated_at BIGINT
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_companies_name ON companies(name);
  CREATE INDEX IF NOT EXISTS idx_companies_display_order ON companies(display_order);

  -- exams
  CREATE TABLE IF NOT EXISTS exams (
    id VARCHAR(255) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  -- gate_branches & gate_papers
  CREATE TABLE IF NOT EXISTS gate_branches (
    id VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL
  );

  CREATE TABLE IF NOT EXISTS gate_papers (
    id VARCHAR(255) PRIMARY KEY,
    title VARCHAR(255) NOT NULL
  );

  -- hierarchy_nodes
  CREATE TABLE IF NOT EXISTS hierarchy_nodes (
    id VARCHAR(255) PRIMARY KEY,
    parent_id VARCHAR(255) REFERENCES hierarchy_nodes(id) ON DELETE CASCADE,
    type VARCHAR(100) NOT NULL DEFAULT 'module',
    name VARCHAR(255) NOT NULL,
    description TEXT,
    access_type VARCHAR(100) DEFAULT 'free',
    is_premium BOOLEAN DEFAULT FALSE,
    sell_type VARCHAR(100) DEFAULT 'pack',
    display_order INTEGER,
    created_by VARCHAR(255),
    created_at BIGINT,
    updated_at BIGINT
  );

  CREATE INDEX IF NOT EXISTS idx_hierarchy_nodes_parent_id ON hierarchy_nodes(parent_id);
  CREATE INDEX IF NOT EXISTS idx_hierarchy_nodes_type ON hierarchy_nodes(type);
  CREATE INDEX IF NOT EXISTS idx_hierarchy_nodes_parent_type ON hierarchy_nodes(parent_id, type);

  -- modules (parent_id may reference companies, exams, or hierarchy_nodes, so no self-FK)
  CREATE TABLE IF NOT EXISTS modules (
    id VARCHAR(255) PRIMARY KEY,
    parent_id VARCHAR(255),
    title VARCHAR(255) NOT NULL,
    subject VARCHAR(255),
    module_type VARCHAR(100) DEFAULT 'general',
    description TEXT,
    category VARCHAR(255),
    time_limit INTEGER,
    pass_percentage INTEGER,
    marks_per_question NUMERIC(10,2),
    negative_marks NUMERIC(10,2),
    total_marks INTEGER,
    access_mode VARCHAR(100),
    access_type VARCHAR(100),
    is_premium BOOLEAN DEFAULT FALSE,
    price NUMERIC(10,2),
    display_order INTEGER,
    is_master BOOLEAN DEFAULT FALSE,
    sub_tests JSONB DEFAULT '[]',
    questions JSONB DEFAULT '[]',
    branch_id VARCHAR(255) REFERENCES branches(id) ON DELETE SET NULL,
    created_by VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_modules_parent_id ON modules(parent_id);
  CREATE INDEX IF NOT EXISTS idx_modules_module_type ON modules(module_type);
  CREATE INDEX IF NOT EXISTS idx_modules_type_parent ON modules(module_type, parent_id);
  CREATE INDEX IF NOT EXISTS idx_modules_branch_id ON modules(branch_id);
  CREATE INDEX IF NOT EXISTS idx_modules_display_order ON modules(display_order);

  -- questions
  CREATE TABLE IF NOT EXISTS questions (
    id VARCHAR(255) PRIMARY KEY,
    module_id VARCHAR(255) REFERENCES modules(id) ON DELETE CASCADE,
    question TEXT NOT NULL,
    options JSONB NOT NULL DEFAULT '[]'::jsonb,
    correct_answer_index INTEGER,
    svg_code TEXT,
    display_order INTEGER,
    explanation TEXT,
    positive_marks_override NUMERIC(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_questions_module_id ON questions(module_id);
  CREATE INDEX IF NOT EXISTS idx_questions_module_order ON questions(module_id, display_order);
  CREATE INDEX IF NOT EXISTS idx_questions_correct_answer ON questions(correct_answer_index);

  -- users
  CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(255) PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255),
    role VARCHAR(50) DEFAULT 'student',
    name VARCHAR(255),
    branch VARCHAR(255),
    semester VARCHAR(50),
    xp INTEGER DEFAULT 0,
    level INTEGER DEFAULT 1,
    rank VARCHAR(100) DEFAULT 'Rising Scholar',
    specialization VARCHAR(255),
    has_full_premium BOOLEAN DEFAULT FALSE,
    device_id VARCHAR(255),
    max_devices INTEGER DEFAULT 1,
    allowed_devices JSONB DEFAULT '[]',
    active_plan_id VARCHAR(255),
    plan_expiry BIGINT,
    google_id VARCHAR(255),
    auth_provider VARCHAR(50) DEFAULT 'local',
    profile_picture TEXT,
    email_verified BOOLEAN DEFAULT FALSE,
    verified_at TIMESTAMP NULL,
    module_scores JSONB DEFAULT '{}',
    purchased_companies JSONB DEFAULT '[]',
    granted_company_access JSONB DEFAULT '{}',
    granted_subject_access JSONB DEFAULT '{}',
    granted_topic_access JSONB DEFAULT '{}',
    granted_exam_access JSONB DEFAULT '{}',
    granted_module_access JSONB DEFAULT '{}',
    theme VARCHAR(50) DEFAULT 'dark',
    token_version VARCHAR(50) DEFAULT 'v1',
    branch_id VARCHAR(255) REFERENCES branches(id) ON DELETE SET NULL,
    college_name VARCHAR(255),
    university_name VARCHAR(255),
    graduation_year INTEGER,
    streak INTEGER DEFAULT 0,
    last_exam_attempt_date TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users(email);
  CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
  CREATE INDEX IF NOT EXISTS idx_users_branch_id ON users(branch_id);

  -- admin_users
  CREATE TABLE IF NOT EXISTS admin_users (
    id VARCHAR(255) PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    name VARCHAR(255),
    role VARCHAR(50) NOT NULL DEFAULT 'admin',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_admin_users_email ON admin_users(email);

  -- content_managers
  CREATE TABLE IF NOT EXISTS content_managers (
    id VARCHAR(255) PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(50) DEFAULT 'content_manager',
    name VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  -- plans
  CREATE TABLE IF NOT EXISTS plans (
    id VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    price NUMERIC(10, 2) NOT NULL,
    duration_days INTEGER,
    is_active BOOLEAN DEFAULT TRUE,
    is_freemium BOOLEAN DEFAULT FALSE,
    duration VARCHAR(50) DEFAULT 'free',
    learning_content JSONB DEFAULT '[]',
    company_modules JSONB DEFAULT '[]',
    free_demo_modules JSONB DEFAULT '[]',
    upi_id VARCHAR(255),
    contact_number VARCHAR(255),
    qr_code TEXT,
    payment_number VARCHAR(255),
    active_from BIGINT,
    active_until BIGINT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_plans_is_active ON plans(is_active);

  -- settings
  CREATE TABLE IF NOT EXISTS settings (
    id VARCHAR(255) PRIMARY KEY,
    contact_number VARCHAR(100),
    whatsapp_number VARCHAR(100),
    upi_id VARCHAR(255),
    bank_details TEXT,
    instructions TEXT,
    qr_code TEXT,
    payment_number VARCHAR(255)
  );

  -- exam_attempts
  CREATE TABLE IF NOT EXISTS exam_attempts (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    module_id VARCHAR(255) NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
    started_at BIGINT NOT NULL,
    expires_at BIGINT NOT NULL,
    submitted_at BIGINT,
    score NUMERIC(5,2),
    status VARCHAR(50) DEFAULT 'active',
    violation_count INTEGER DEFAULT 0,
    last_activity BIGINT NOT NULL,
    answers JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_exam_attempts_user_module ON exam_attempts(user_id, module_id);
  CREATE INDEX IF NOT EXISTS idx_exam_attempts_status ON exam_attempts(status);

  -- purchases
  CREATE TABLE IF NOT EXISTS purchases (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    item_id VARCHAR(255) NOT NULL,
    item_type VARCHAR(100) NOT NULL,
    amount NUMERIC(10, 2) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_purchases_user_id ON purchases(user_id);

  -- payment_requests
  CREATE TABLE IF NOT EXISTS payment_requests (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_name VARCHAR(255),
    user_email VARCHAR(255),
    transaction_id VARCHAR(255),
    item_name VARCHAR(255),
    item_id VARCHAR(255),
    item_type VARCHAR(100) DEFAULT 'full_premium',
    amount NUMERIC(10, 2) DEFAULT 0,
    duration INTEGER DEFAULT 12,
    status VARCHAR(50) DEFAULT 'pending',
    payment_method VARCHAR(100),
    payment_proof_url TEXT,
    razorpay_order_id VARCHAR(255),
    razorpay_payment_id VARCHAR(255),
    razorpay_signature TEXT,
    payment_gateway VARCHAR(50) DEFAULT 'manual',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_payment_requests_user ON payment_requests(user_email);
  CREATE INDEX IF NOT EXISTS idx_payment_requests_item ON payment_requests(item_type, item_id);
  CREATE INDEX IF NOT EXISTS idx_payment_requests_amount ON payment_requests(amount);

  -- device_requests
  CREATE TABLE IF NOT EXISTS device_requests (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_name VARCHAR(255),
    user_email VARCHAR(255),
    device_id VARCHAR(255),
    device_name VARCHAR(255),
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_device_requests_user ON device_requests(user_email);
  CREATE INDEX IF NOT EXISTS idx_device_requests_device ON device_requests(device_id);

  -- access_requests
  CREATE TABLE IF NOT EXISTS access_requests (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_name VARCHAR(255),
    user_email VARCHAR(255),
    item_id VARCHAR(255),
    item_type VARCHAR(100),
    item_name VARCHAR(255),
    status VARCHAR(50) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_access_requests_user ON access_requests(user_id);
  CREATE INDEX IF NOT EXISTS idx_access_requests_status ON access_requests(status);

  -- otps
  CREATE TABLE IF NOT EXISTS otps (
    id VARCHAR(255) PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    otp VARCHAR(10) NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    is_verified BOOLEAN DEFAULT FALSE,
    failed_attempts INTEGER DEFAULT 0,
    last_attempt_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_otps_user_code ON otps(email, otp);

  -- login_otps
  CREATE TABLE IF NOT EXISTS login_otps (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    otp_hash VARCHAR(255) NOT NULL,
    purpose VARCHAR(50) DEFAULT 'login',
    device_id VARCHAR(255),
    device_name VARCHAR(255),
    attempts INTEGER DEFAULT 0,
    max_attempts INTEGER DEFAULT 5,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_login_otps_user_code ON login_otps(user_id, otp_hash);

  -- first_attempts
  CREATE TABLE IF NOT EXISTS first_attempts (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    user_name VARCHAR(255),
    user_email VARCHAR(255),
    student_branch VARCHAR(255),
    student_semester VARCHAR(50),
    module_id VARCHAR(255) NOT NULL,
    module_title VARCHAR(255),
    module_type VARCHAR(100),
    company_name VARCHAR(255),
    branch_name VARCHAR(255),
    score INTEGER NOT NULL,
    correct_count INTEGER NOT NULL,
    total_questions INTEGER NOT NULL,
    xp_earned INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_user_module_first_attempt UNIQUE (user_id, module_id)
  );

  CREATE INDEX IF NOT EXISTS idx_first_attempts_user_module ON first_attempts(user_id, module_id);

  -- feedbacks
  CREATE TABLE IF NOT EXISTS feedbacks (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_name VARCHAR(255),
    user_email VARCHAR(255),
    feedback_type VARCHAR(100),
    message TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  -- plan_mappings
  CREATE TABLE IF NOT EXISTS plan_mappings (
    id VARCHAR(255) PRIMARY KEY,
    plan_id VARCHAR(255) REFERENCES plans(id) ON DELETE CASCADE,
    company_id VARCHAR(255) REFERENCES companies(id) ON DELETE CASCADE,
    branch_id VARCHAR(255) REFERENCES hierarchy_nodes(id) ON DELETE CASCADE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_plan_mappings_plan_id ON plan_mappings(plan_id);
  CREATE INDEX IF NOT EXISTS idx_plan_mappings_company_id ON plan_mappings(company_id);
  CREATE INDEX IF NOT EXISTS idx_plan_mappings_branch_id ON plan_mappings(branch_id);

  -- security_logs
  CREATE TABLE IF NOT EXISTS security_logs (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) REFERENCES users(id) ON DELETE SET NULL,
    user_name VARCHAR(255),
    user_email VARCHAR(255),
    event_type VARCHAR(100) NOT NULL,
    details TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_security_logs_created_at ON security_logs(created_at DESC);

  -- audit_logs
  CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(255),
    details TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);
`;

/* ─── v2: Placement Mission V2 Migrations ──────────────────────────────── */
const v2Tables = `
  CREATE TABLE IF NOT EXISTS placement_mission_cycles (
    id VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  ALTER TABLE modules ADD COLUMN IF NOT EXISTS is_placement_mission BOOLEAN DEFAULT FALSE;
  ALTER TABLE modules ADD COLUMN IF NOT EXISTS cycle_id VARCHAR(255) REFERENCES placement_mission_cycles(id) ON DELETE SET NULL;
  ALTER TABLE modules ADD COLUMN IF NOT EXISTS start_time BIGINT;
  ALTER TABLE modules ADD COLUMN IF NOT EXISTS end_time BIGINT;

  CREATE TABLE IF NOT EXISTS placement_mission_attempts (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    module_id VARCHAR(255) NOT NULL REFERENCES modules(id) ON DELETE CASCADE,
    cycle_id VARCHAR(255) NOT NULL REFERENCES placement_mission_cycles(id) ON DELETE CASCADE,
    started_at BIGINT NOT NULL,
    expires_at BIGINT NOT NULL,
    submitted_at BIGINT,
    status VARCHAR(50) DEFAULT 'active',
    answers JSONB DEFAULT '{}',
    score NUMERIC(5,2),
    accuracy NUMERIC(5,2),
    completion_time INTEGER,
    xp_earned INTEGER DEFAULT 0,
    speed_bonus INTEGER DEFAULT 0,
    is_valid BOOLEAN DEFAULT TRUE,
    invalidated_by VARCHAR(255),
    invalidated_at TIMESTAMP,
    invalidated_reason TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_user_module_cycle UNIQUE (user_id, module_id, cycle_id)
  );

  CREATE INDEX IF NOT EXISTS idx_p_mission_attempts_user_id ON placement_mission_attempts(user_id);
  CREATE INDEX IF NOT EXISTS idx_p_mission_attempts_module_id ON placement_mission_attempts(module_id);
  CREATE INDEX IF NOT EXISTS idx_p_mission_attempts_cycle_id ON placement_mission_attempts(cycle_id);

  CREATE TABLE IF NOT EXISTS leaderboard_snapshots (
    id VARCHAR(255) PRIMARY KEY,
    cycle_id VARCHAR(255) REFERENCES placement_mission_cycles(id) ON DELETE CASCADE,
    rank INTEGER NOT NULL,
    user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    user_name VARCHAR(255),
    xp INTEGER NOT NULL,
    accuracy NUMERIC(5,2) NOT NULL,
    completion_time INTEGER NOT NULL,
    badge VARCHAR(100) NOT NULL,
    calculated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_leaderboard_snapshots_cycle_id ON leaderboard_snapshots(cycle_id);

  CREATE TABLE IF NOT EXISTS leaderboard_job_runs (
    run_date TEXT PRIMARY KEY,
    executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(50) DEFAULT 'success',
    logs TEXT
  );
`;

/* ─── v3: Draft / Publish & Payment Fields Migrations ──────────────────── */
const v3Tables = `
  ALTER TABLE plans ADD COLUMN IF NOT EXISTS upi_id VARCHAR(255);
  ALTER TABLE plans ADD COLUMN IF NOT EXISTS contact_number VARCHAR(255);
  ALTER TABLE plans ADD COLUMN IF NOT EXISTS qr_code TEXT;
  ALTER TABLE plans ADD COLUMN IF NOT EXISTS payment_number VARCHAR(255);
  ALTER TABLE plans ADD COLUMN IF NOT EXISTS active_from BIGINT;
  ALTER TABLE plans ADD COLUMN IF NOT EXISTS active_until BIGINT;

  ALTER TABLE modules ADD COLUMN IF NOT EXISTS publication_status VARCHAR(50) DEFAULT 'PUBLISHED';
  ALTER TABLE modules ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
  ALTER TABLE companies ADD COLUMN IF NOT EXISTS publication_status VARCHAR(50) DEFAULT 'PUBLISHED';
  ALTER TABLE exams ADD COLUMN IF NOT EXISTS publication_status VARCHAR(50) DEFAULT 'PUBLISHED';
  ALTER TABLE hierarchy_nodes ADD COLUMN IF NOT EXISTS publication_status VARCHAR(50) DEFAULT 'PUBLISHED';

  CREATE INDEX IF NOT EXISTS idx_modules_pub_status ON modules(publication_status);
  CREATE INDEX IF NOT EXISTS idx_modules_time_range ON modules(start_time, end_time);
  CREATE INDEX IF NOT EXISTS idx_companies_pub_status ON companies(publication_status);
  CREATE INDEX IF NOT EXISTS idx_exams_pub_status ON exams(publication_status);
  CREATE INDEX IF NOT EXISTS idx_hierarchy_nodes_pub_status ON hierarchy_nodes(publication_status);
`;

/* ─── v4: Performance Indexes Migrations ──────────────────────────────── */
const v4Tables = `
  CREATE INDEX IF NOT EXISTS idx_questions_positive_marks ON questions(positive_marks_override);
  CREATE INDEX IF NOT EXISTS idx_plans_is_active ON plans(is_active);
  CREATE INDEX IF NOT EXISTS idx_modules_placement_cycle ON modules(is_placement_mission, is_active, cycle_id);
  CREATE INDEX IF NOT EXISTS idx_p_mission_attempts_user_cycle ON placement_mission_attempts(user_id, cycle_id);
  CREATE INDEX IF NOT EXISTS idx_p_mission_attempts_cycle_status_valid ON placement_mission_attempts(cycle_id, status, is_valid);
`;

/* ─── v5: Scale Up Migrations ─────────────────────────────────────────── */
const v5Tables = `
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS explanation TEXT;
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS difficulty VARCHAR(50) DEFAULT 'medium';
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'published';
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS created_by VARCHAR(255);
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS image_key TEXT;
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS explanation_image_key TEXT;

  CREATE TABLE IF NOT EXISTS exam_questions (
    exam_id VARCHAR(255) NOT NULL,
    question_id VARCHAR(255) REFERENCES questions(id) ON DELETE CASCADE,
    question_order INTEGER,
    marks NUMERIC(10,2),
    negative_marks NUMERIC(10,2),
    PRIMARY KEY (exam_id, question_id)
  );

  CREATE INDEX IF NOT EXISTS idx_modules_parent_pub ON modules(parent_id, publication_status);
  CREATE INDEX IF NOT EXISTS idx_modules_type_pub ON modules(module_type, publication_status);
  CREATE INDEX IF NOT EXISTS idx_hierarchy_nodes_parent_type_pub ON hierarchy_nodes(parent_id, type, publication_status);
  CREATE INDEX IF NOT EXISTS idx_leaderboard_snapshots_cycle_rank ON leaderboard_snapshots(cycle_id, rank ASC);
  CREATE INDEX IF NOT EXISTS idx_questions_status ON questions(status);
  CREATE INDEX IF NOT EXISTS idx_exam_questions_exam_id ON exam_questions(exam_id);
`;

/* ─── v6: Branch-Based Access System Migrations ─────────────────────────── */
const v6Tables = `
  CREATE TABLE IF NOT EXISTS company_branch_mappings (
    id VARCHAR(255) PRIMARY KEY,
    company_id VARCHAR(255) REFERENCES companies(id) ON DELETE CASCADE,
    branch_id VARCHAR(255) REFERENCES branches(id) ON DELETE CASCADE,
    assignment_scope VARCHAR(50) DEFAULT 'SPECIFIC',
    created_by VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS content_branch_mappings (
    id VARCHAR(255) PRIMARY KEY,
    content_id VARCHAR(255) NOT NULL,
    content_type VARCHAR(100) NOT NULL,
    branch_id VARCHAR(255) REFERENCES branches(id) ON DELETE CASCADE,
    assignment_scope VARCHAR(50) DEFAULT 'SPECIFIC',
    created_by VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  ALTER TABLE company_branch_mappings DROP CONSTRAINT IF EXISTS cbm_assignment_scope_check;
  ALTER TABLE company_branch_mappings ADD CONSTRAINT cbm_assignment_scope_check CHECK (assignment_scope IN ('ALL', 'SPECIFIC'));
  ALTER TABLE content_branch_mappings DROP CONSTRAINT IF EXISTS cbm_assignment_scope_check;
  ALTER TABLE content_branch_mappings ADD CONSTRAINT cbm_assignment_scope_check CHECK (assignment_scope IN ('ALL', 'SPECIFIC'));

  ALTER TABLE users ADD COLUMN IF NOT EXISTS branch_id VARCHAR(255) REFERENCES branches(id) ON DELETE SET NULL;

  CREATE INDEX IF NOT EXISTS idx_users_branch_id ON users(branch_id);
  CREATE INDEX IF NOT EXISTS idx_cbm_company_id ON company_branch_mappings(company_id);
  CREATE INDEX IF NOT EXISTS idx_cbm_branch_id ON company_branch_mappings(branch_id);
  CREATE INDEX IF NOT EXISTS idx_cobm_content ON content_branch_mappings(content_id, content_type);

  CREATE UNIQUE INDEX IF NOT EXISTS idx_company_branch_all ON company_branch_mappings (company_id) WHERE (assignment_scope = 'ALL');
  CREATE UNIQUE INDEX IF NOT EXISTS idx_company_branch_specific ON company_branch_mappings (company_id, branch_id) WHERE (assignment_scope = 'SPECIFIC');
  CREATE UNIQUE INDEX IF NOT EXISTS idx_content_branch_all ON content_branch_mappings (content_id, content_type) WHERE (assignment_scope = 'ALL');
  CREATE UNIQUE INDEX IF NOT EXISTS idx_content_branch_specific ON content_branch_mappings (content_id, content_type, branch_id) WHERE (assignment_scope = 'SPECIFIC');
`;

/* ─── v7: Module Revision (Spaced Repetition) Migrations ──────────────── */
const v7Tables = `
  CREATE TABLE IF NOT EXISTS revision_modules (
    id VARCHAR(64) PRIMARY KEY,
    branch_id VARCHAR(64),
    subject_id VARCHAR(64),
    topic_id VARCHAR(64),
    title VARCHAR(255) NOT NULL,
    source_topic_id VARCHAR(64),
    source_module_ids JSONB DEFAULT '[]'::jsonb,
    mcq_count INT DEFAULT 50,
    selection_mode VARCHAR(32) DEFAULT 'random',
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_revision_modules_branch_id ON revision_modules(branch_id);
  CREATE INDEX IF NOT EXISTS idx_rev_mod_topic ON revision_modules(topic_id);
  CREATE INDEX IF NOT EXISTS idx_rev_mod_active ON revision_modules(is_active);

  CREATE TABLE IF NOT EXISTS user_revision_schedules (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    topic_id VARCHAR(64) NOT NULL,
    module_id VARCHAR(255) REFERENCES modules(id) ON DELETE SET NULL,
    completed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    day1_due_at TIMESTAMP WITH TIME ZONE NOT NULL,
    day1_status VARCHAR(32) DEFAULT 'pending',
    day3_due_at TIMESTAMP WITH TIME ZONE NOT NULL,
    day3_status VARCHAR(32) DEFAULT 'pending',
    day7_due_at TIMESTAMP WITH TIME ZONE NOT NULL,
    day7_status VARCHAR(32) DEFAULT 'pending',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_user_topic_schedule UNIQUE (user_id, topic_id)
  );

  CREATE INDEX IF NOT EXISTS idx_rev_sched_user ON user_revision_schedules(user_id);
  CREATE INDEX IF NOT EXISTS idx_user_rev_sched_module ON user_revision_schedules(module_id);
  CREATE INDEX IF NOT EXISTS idx_rev_sched_day1 ON user_revision_schedules(day1_status, day1_due_at);
  CREATE INDEX IF NOT EXISTS idx_rev_sched_day3 ON user_revision_schedules(day3_status, day3_due_at);
  CREATE INDEX IF NOT EXISTS idx_rev_sched_day7 ON user_revision_schedules(day7_status, day7_due_at);

  CREATE TABLE IF NOT EXISTS user_revision_attempts (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    revision_module_id VARCHAR(64) NOT NULL,
    topic_id VARCHAR(64),
    mcq_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    answers JSONB DEFAULT '{}'::jsonb,
    score NUMERIC(5,2) DEFAULT 0,
    total_questions INT DEFAULT 50,
    time_taken INT DEFAULT 0,
    attempted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_user_rev_attempts_user_topic
    ON user_revision_attempts(user_id, topic_id, revision_module_id);

  CREATE TABLE IF NOT EXISTS notifications (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(64) NOT NULL,
    topic_id VARCHAR(64),
    module_id VARCHAR(64),
    is_read BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_notif_user ON notifications(user_id);

  -- revision_sessions: one-time, server-side revision attempt sessions (SEC-009 / HG-006)
  CREATE TABLE IF NOT EXISTS revision_sessions (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    revision_module_id VARCHAR(64),
    topic_id VARCHAR(64),
    question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    stage VARCHAR(16) NOT NULL DEFAULT 'day1',
    status VARCHAR(16) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_revision_sessions_user ON revision_sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_revision_sessions_created ON revision_sessions(created_at);
`;

/* ─── v10–v15: Incremental Feature & Integrity Migrations ──────────────── */
const v10AllowedPlatforms = `
  ALTER TABLE content_managers ADD COLUMN IF NOT EXISTS allowed_platforms VARCHAR(20) NOT NULL DEFAULT 'all';
  ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS allowed_platforms VARCHAR(20) NOT NULL DEFAULT 'all';
`;

const v11PlatformCleanup = PLATFORM_TABLES.map(
  (table) => `
    ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS platform VARCHAR(10) NOT NULL DEFAULT 'web';
    ALTER TABLE ${table} ALTER COLUMN platform SET DEFAULT 'web';
    DO $$
    BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_${table}_platform') THEN
        ALTER TABLE ${table} ADD CONSTRAINT chk_${table}_platform CHECK (platform IN ('web', 'app', 'both'));
      END IF;
    END $$;
    CREATE INDEX IF NOT EXISTS idx_${table}_platform ON ${table}(platform);
    UPDATE ${table} SET platform = 'web' WHERE platform IS NULL OR BTRIM(platform) = '';
  `
).join("\n");

const v12NewsPosts = `
  CREATE TABLE IF NOT EXISTS news_posts (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    image_url TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'draft',
    platform VARCHAR(10) NOT NULL DEFAULT 'app',
    created_by VARCHAR(64),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    published_at TIMESTAMP WITH TIME ZONE
  );

  CREATE INDEX IF NOT EXISTS idx_news_posts_status ON news_posts(status);
  CREATE INDEX IF NOT EXISTS idx_news_posts_platform ON news_posts(platform);
  CREATE INDEX IF NOT EXISTS idx_news_posts_published_at ON news_posts(published_at DESC);
`;

const v13DataIntegrity = `
  ALTER TABLE leaderboard_job_runs ALTER COLUMN run_date TYPE TEXT USING run_date::TEXT;

  ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS submitted_at BIGINT;
  ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS score NUMERIC(5,2);

  ALTER TABLE access_requests ADD COLUMN IF NOT EXISTS user_name VARCHAR(255);
  ALTER TABLE access_requests ADD COLUMN IF NOT EXISTS user_email VARCHAR(255);
  ALTER TABLE access_requests ADD COLUMN IF NOT EXISTS item_id VARCHAR(255);
  ALTER TABLE access_requests ADD COLUMN IF NOT EXISTS item_type VARCHAR(100);
  ALTER TABLE access_requests ADD COLUMN IF NOT EXISTS item_name VARCHAR(255);

  ALTER TABLE payment_requests ADD COLUMN IF NOT EXISTS payment_method VARCHAR(100);
  ALTER TABLE payment_requests ADD COLUMN IF NOT EXISTS payment_proof_url TEXT;

  ALTER TABLE users ADD COLUMN IF NOT EXISTS college_name VARCHAR(255);
  ALTER TABLE users ADD COLUMN IF NOT EXISTS university_name VARCHAR(255);
  ALTER TABLE users ADD COLUMN IF NOT EXISTS graduation_year INTEGER;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS streak INTEGER DEFAULT 0;
  ALTER TABLE users ADD COLUMN IF NOT EXISTS last_exam_attempt_date TIMESTAMP;

  CREATE INDEX IF NOT EXISTS idx_payment_requests_user_status ON payment_requests(user_id, status);
  CREATE INDEX IF NOT EXISTS idx_access_requests_user_status ON access_requests(user_id, status);
  CREATE INDEX IF NOT EXISTS idx_device_requests_user_status ON device_requests(user_id, status);
`;

const v14RazorpayPayments = `
  ALTER TABLE payment_requests ADD COLUMN IF NOT EXISTS razorpay_order_id VARCHAR(255);
  ALTER TABLE payment_requests ADD COLUMN IF NOT EXISTS razorpay_payment_id VARCHAR(255);
  ALTER TABLE payment_requests ADD COLUMN IF NOT EXISTS razorpay_signature TEXT;
  ALTER TABLE payment_requests ADD COLUMN IF NOT EXISTS payment_gateway VARCHAR(50) DEFAULT 'manual';
  ALTER TABLE payment_requests ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

  CREATE INDEX IF NOT EXISTS idx_payment_requests_razorpay_order_id ON payment_requests(razorpay_order_id);
  CREATE INDEX IF NOT EXISTS idx_payment_requests_razorpay_payment_id ON payment_requests(razorpay_payment_id);
`;

const v15RevisionSessions = `
  CREATE TABLE IF NOT EXISTS revision_sessions (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    revision_module_id VARCHAR(64),
    topic_id VARCHAR(64),
    question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    stage VARCHAR(16) NOT NULL DEFAULT 'day1',
    status VARCHAR(16) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
  );

  ALTER TABLE revision_sessions ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'active';

  CREATE INDEX IF NOT EXISTS idx_revision_sessions_user ON revision_sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_revision_sessions_created ON revision_sessions(created_at);
`;

/* ─── v16: Non-destructive Reconciliation for Existing Databases ───────────
 * Safely upgrades databases initialized by either older `init.js` or `test_init.js`
 * without dropping tables or overwriting existing data.
 */
const v16SchemaReconciliation = `
  -- 1. Core & legacy tables that may be absent on old init.js DBs
  CREATE TABLE IF NOT EXISTS exams (
    id VARCHAR(255) PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    publication_status VARCHAR(50) DEFAULT 'PUBLISHED',
    platform VARCHAR(10) NOT NULL DEFAULT 'web',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS gate_branches (
    id VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL
  );

  CREATE TABLE IF NOT EXISTS gate_papers (
    id VARCHAR(255) PRIMARY KEY,
    title VARCHAR(255) NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    id VARCHAR(255) PRIMARY KEY,
    contact_number VARCHAR(100),
    whatsapp_number VARCHAR(100),
    upi_id VARCHAR(255),
    bank_details TEXT,
    instructions TEXT,
    qr_code TEXT,
    payment_number VARCHAR(255)
  );
  ALTER TABLE settings ADD COLUMN IF NOT EXISTS qr_code TEXT;
  ALTER TABLE settings ADD COLUMN IF NOT EXISTS payment_number VARCHAR(255);

  CREATE TABLE IF NOT EXISTS content_managers (
    id VARCHAR(255) PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(50) DEFAULT 'content_manager',
    name VARCHAR(255),
    allowed_platforms VARCHAR(20) NOT NULL DEFAULT 'all',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );
  ALTER TABLE content_managers ADD COLUMN IF NOT EXISTS allowed_platforms VARCHAR(20) NOT NULL DEFAULT 'all';
  ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS allowed_platforms VARCHAR(20) NOT NULL DEFAULT 'all';
  ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

  CREATE TABLE IF NOT EXISTS feedbacks (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    user_name VARCHAR(255),
    user_email VARCHAR(255),
    feedback_type VARCHAR(100),
    message TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );

  -- 2. Preserve token_version, audit_logs, and revision_sessions.status (missing from test_init.js)
  ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version VARCHAR(50) DEFAULT 'v1';

  CREATE TABLE IF NOT EXISTS audit_logs (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(255),
    details TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs(created_at DESC);

  CREATE TABLE IF NOT EXISTS revision_sessions (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL,
    revision_module_id VARCHAR(64),
    topic_id VARCHAR(64),
    question_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    stage VARCHAR(16) NOT NULL DEFAULT 'day1',
    status VARCHAR(16) NOT NULL DEFAULT 'active',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
  );
  ALTER TABLE revision_sessions ADD COLUMN IF NOT EXISTS status VARCHAR(16) NOT NULL DEFAULT 'active';
  CREATE INDEX IF NOT EXISTS idx_revision_sessions_user ON revision_sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_revision_sessions_created ON revision_sessions(created_at);

  -- 3. Fix modules.parent_id self-FK if created by older init.js (modules may reference companies/exams/hierarchy_nodes)
  ALTER TABLE modules DROP CONSTRAINT IF EXISTS modules_parent_id_fkey;
  ALTER TABLE modules ADD COLUMN IF NOT EXISTS questions JSONB DEFAULT '[]';
  ALTER TABLE modules ADD COLUMN IF NOT EXISTS category VARCHAR(255);
  ALTER TABLE modules ADD COLUMN IF NOT EXISTS publication_status VARCHAR(50) DEFAULT 'PUBLISHED';
  ALTER TABLE modules ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT TRUE;
  ALTER TABLE modules ADD COLUMN IF NOT EXISTS is_placement_mission BOOLEAN DEFAULT FALSE;
  ALTER TABLE modules ADD COLUMN IF NOT EXISTS cycle_id VARCHAR(255);
  ALTER TABLE modules ADD COLUMN IF NOT EXISTS start_time BIGINT;
  ALTER TABLE modules ADD COLUMN IF NOT EXISTS end_time BIGINT;

  ALTER TABLE companies ADD COLUMN IF NOT EXISTS publication_status VARCHAR(50) DEFAULT 'PUBLISHED';
  ALTER TABLE exams ADD COLUMN IF NOT EXISTS publication_status VARCHAR(50) DEFAULT 'PUBLISHED';
  ALTER TABLE hierarchy_nodes ADD COLUMN IF NOT EXISTS publication_status VARCHAR(50) DEFAULT 'PUBLISHED';

  -- 4. Reconcile questions columns (old init.js used question_text/option_a..d; active code uses question/options/svg_code/...)
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS question TEXT;
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS options JSONB DEFAULT '[]'::jsonb;
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS svg_code TEXT;
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS display_order INTEGER;
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS explanation TEXT;
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS difficulty VARCHAR(50) DEFAULT 'medium';
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'published';
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS created_by VARCHAR(255);
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS image_key TEXT;
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS explanation_image_key TEXT;
  ALTER TABLE questions ADD COLUMN IF NOT EXISTS positive_marks_override NUMERIC(10,2);

  DO $$
  BEGIN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'questions' AND column_name = 'question_text'
    ) THEN
      UPDATE questions SET question = question_text WHERE question IS NULL AND question_text IS NOT NULL;
    END IF;
  END $$;

  -- 5. Reconcile exam_attempts columns & legacy started_at type if needed
  DO $$
  BEGIN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'exam_attempts' AND column_name = 'started_at' AND data_type LIKE 'timestamp%'
    ) THEN
      ALTER TABLE exam_attempts
        ALTER COLUMN started_at TYPE BIGINT USING (EXTRACT(EPOCH FROM started_at) * 1000)::BIGINT;
    END IF;
  END $$;
  ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS expires_at BIGINT;
  ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS submitted_at BIGINT;
  ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS score NUMERIC(5,2);
  ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS violation_count INTEGER DEFAULT 0;
  ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS last_activity BIGINT;
  ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS answers JSONB DEFAULT '{}';
  ALTER TABLE exam_attempts ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

  -- 6. Reconcile exam_questions, purchases, payment_requests, plans, security_logs
  CREATE TABLE IF NOT EXISTS exam_questions (
    exam_id VARCHAR(255) NOT NULL,
    question_id VARCHAR(255) REFERENCES questions(id) ON DELETE CASCADE,
    question_order INTEGER,
    marks NUMERIC(10,2),
    negative_marks NUMERIC(10,2),
    PRIMARY KEY (exam_id, question_id)
  );
  ALTER TABLE exam_questions ADD COLUMN IF NOT EXISTS question_order INTEGER;
  ALTER TABLE exam_questions ADD COLUMN IF NOT EXISTS marks NUMERIC(10,2);
  ALTER TABLE exam_questions ADD COLUMN IF NOT EXISTS negative_marks NUMERIC(10,2);
  CREATE INDEX IF NOT EXISTS idx_exam_questions_exam_id ON exam_questions(exam_id);

  ALTER TABLE purchases ADD COLUMN IF NOT EXISTS item_id VARCHAR(255);
  ALTER TABLE purchases ADD COLUMN IF NOT EXISTS item_type VARCHAR(100);
  ALTER TABLE purchases ADD COLUMN IF NOT EXISTS amount NUMERIC(10, 2) DEFAULT 0;
  ALTER TABLE purchases ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;

  ALTER TABLE payment_requests ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
  ALTER TABLE payment_requests ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
  DO $$
  BEGIN
    IF EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'payment_requests' AND column_name = 'purchased_at'
    ) THEN
      UPDATE payment_requests SET created_at = purchased_at WHERE created_at IS NULL AND purchased_at IS NOT NULL;
    END IF;
  END $$;

  ALTER TABLE plans ADD COLUMN IF NOT EXISTS qr_code TEXT;
  ALTER TABLE plans ADD COLUMN IF NOT EXISTS payment_number VARCHAR(255);

  ALTER TABLE security_logs ADD COLUMN IF NOT EXISTS user_name VARCHAR(255);
  ALTER TABLE security_logs ADD COLUMN IF NOT EXISTS user_email VARCHAR(255);

  -- 7. Reconcile Placement Mission tables (if old init.js skipped test_init.js v2/v5)
  CREATE TABLE IF NOT EXISTS placement_mission_cycles (
    id VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    platform VARCHAR(10) NOT NULL DEFAULT 'web',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  );
  INSERT INTO placement_mission_cycles (id, name, is_active)
  SELECT 'cycle_1', 'Cycle 1', TRUE
  WHERE NOT EXISTS (SELECT 1 FROM placement_mission_cycles);

  CREATE TABLE IF NOT EXISTS placement_mission_attempts (
    id VARCHAR(255) PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    module_id VARCHAR(255) NOT NULL,
    cycle_id VARCHAR(255) NOT NULL,
    started_at BIGINT NOT NULL,
    expires_at BIGINT NOT NULL,
    submitted_at BIGINT,
    status VARCHAR(50) DEFAULT 'active',
    answers JSONB DEFAULT '{}',
    score NUMERIC(5,2),
    accuracy NUMERIC(5,2),
    completion_time INTEGER,
    xp_earned INTEGER DEFAULT 0,
    speed_bonus INTEGER DEFAULT 0,
    is_valid BOOLEAN DEFAULT TRUE,
    invalidated_by VARCHAR(255),
    invalidated_at TIMESTAMP,
    invalidated_reason TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_user_module_cycle UNIQUE (user_id, module_id, cycle_id)
  );
  CREATE INDEX IF NOT EXISTS idx_p_mission_attempts_user_id ON placement_mission_attempts(user_id);
  CREATE INDEX IF NOT EXISTS idx_p_mission_attempts_module_id ON placement_mission_attempts(module_id);
  CREATE INDEX IF NOT EXISTS idx_p_mission_attempts_cycle_id ON placement_mission_attempts(cycle_id);
  CREATE INDEX IF NOT EXISTS idx_p_mission_attempts_user_cycle ON placement_mission_attempts(user_id, cycle_id);
  CREATE INDEX IF NOT EXISTS idx_p_mission_attempts_cycle_status_valid ON placement_mission_attempts(cycle_id, status, is_valid);

  ALTER TABLE leaderboard_snapshots ADD COLUMN IF NOT EXISTS user_name VARCHAR(255);
  ALTER TABLE leaderboard_snapshots ADD COLUMN IF NOT EXISTS xp INTEGER DEFAULT 0;
  ALTER TABLE leaderboard_snapshots ADD COLUMN IF NOT EXISTS accuracy NUMERIC(5,2) DEFAULT 0;
  ALTER TABLE leaderboard_snapshots ADD COLUMN IF NOT EXISTS completion_time INTEGER DEFAULT 0;
  ALTER TABLE leaderboard_snapshots ADD COLUMN IF NOT EXISTS badge VARCHAR(100) DEFAULT '';
  ALTER TABLE leaderboard_snapshots ADD COLUMN IF NOT EXISTS calculated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP;
  CREATE INDEX IF NOT EXISTS idx_leaderboard_snapshots_cycle_id ON leaderboard_snapshots(cycle_id);

  CREATE TABLE IF NOT EXISTS leaderboard_job_runs (
    run_date TEXT PRIMARY KEY,
    executed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(50) DEFAULT 'success',
    logs TEXT
  );

  -- 8. Reconcile Revision & Notifications tables (if old init.js v7 ran earlier)
  ALTER TABLE revision_modules ADD COLUMN IF NOT EXISTS topic_id VARCHAR(64);
  ALTER TABLE revision_modules ADD COLUMN IF NOT EXISTS title VARCHAR(255) DEFAULT 'Revision';
  ALTER TABLE revision_modules ADD COLUMN IF NOT EXISTS source_topic_id VARCHAR(64);
  ALTER TABLE revision_modules ADD COLUMN IF NOT EXISTS source_module_ids JSONB DEFAULT '[]'::jsonb;
  ALTER TABLE revision_modules ADD COLUMN IF NOT EXISTS mcq_count INT DEFAULT 50;
  ALTER TABLE revision_modules ADD COLUMN IF NOT EXISTS selection_mode VARCHAR(32) DEFAULT 'random';
  ALTER TABLE revision_modules ADD COLUMN IF NOT EXISTS is_active BOOLEAN DEFAULT true;
  ALTER TABLE revision_modules ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
  CREATE INDEX IF NOT EXISTS idx_rev_mod_topic ON revision_modules(topic_id);
  CREATE INDEX IF NOT EXISTS idx_rev_mod_active ON revision_modules(is_active);

  ALTER TABLE user_revision_schedules ADD COLUMN IF NOT EXISTS topic_id VARCHAR(64);
  ALTER TABLE user_revision_schedules ADD COLUMN IF NOT EXISTS day1_due_at TIMESTAMP WITH TIME ZONE;
  ALTER TABLE user_revision_schedules ADD COLUMN IF NOT EXISTS day3_due_at TIMESTAMP WITH TIME ZONE;
  ALTER TABLE user_revision_schedules ADD COLUMN IF NOT EXISTS day7_due_at TIMESTAMP WITH TIME ZONE;
  ALTER TABLE user_revision_schedules ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_unique_user_topic_schedule
    ON user_revision_schedules(user_id, topic_id) WHERE topic_id IS NOT NULL;

  ALTER TABLE user_revision_attempts ADD COLUMN IF NOT EXISTS mcq_ids JSONB DEFAULT '[]'::jsonb;
  ALTER TABLE user_revision_attempts ADD COLUMN IF NOT EXISTS answers JSONB DEFAULT '{}'::jsonb;
  ALTER TABLE user_revision_attempts ADD COLUMN IF NOT EXISTS score NUMERIC(5,2) DEFAULT 0;
  ALTER TABLE user_revision_attempts ADD COLUMN IF NOT EXISTS time_taken INT DEFAULT 0;
  ALTER TABLE user_revision_attempts ADD COLUMN IF NOT EXISTS attempted_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

  ALTER TABLE notifications ADD COLUMN IF NOT EXISTS topic_id VARCHAR(64);
  ALTER TABLE notifications ADD COLUMN IF NOT EXISTS module_id VARCHAR(64);
  ALTER TABLE notifications ADD COLUMN IF NOT EXISTS is_read BOOLEAN DEFAULT false;

  -- 9. Reconcile platform columns, constraints & indexes across all 8 whitelisted tables without overwriting data
  ${v11PlatformCleanup}

  -- 10. Reconcile query-performance indexes
  CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
  CREATE INDEX IF NOT EXISTS idx_modules_type_parent ON modules(module_type, parent_id);
  CREATE INDEX IF NOT EXISTS idx_modules_pub_status ON modules(publication_status);
  CREATE INDEX IF NOT EXISTS idx_modules_time_range ON modules(start_time, end_time);
  CREATE INDEX IF NOT EXISTS idx_modules_placement_cycle ON modules(is_placement_mission, is_active, cycle_id);
  CREATE INDEX IF NOT EXISTS idx_modules_parent_pub ON modules(parent_id, publication_status);
  CREATE INDEX IF NOT EXISTS idx_modules_type_pub ON modules(module_type, publication_status);
  CREATE INDEX IF NOT EXISTS idx_companies_display_order ON companies(display_order);
  CREATE INDEX IF NOT EXISTS idx_companies_pub_status ON companies(publication_status);
  CREATE INDEX IF NOT EXISTS idx_exams_pub_status ON exams(publication_status);
  CREATE INDEX IF NOT EXISTS idx_hierarchy_nodes_parent_type ON hierarchy_nodes(parent_id, type);
  CREATE INDEX IF NOT EXISTS idx_hierarchy_nodes_pub_status ON hierarchy_nodes(publication_status);
  CREATE INDEX IF NOT EXISTS idx_hierarchy_nodes_parent_type_pub ON hierarchy_nodes(parent_id, type, publication_status);
  CREATE INDEX IF NOT EXISTS idx_questions_module_order ON questions(module_id, display_order);
  CREATE INDEX IF NOT EXISTS idx_questions_status ON questions(status);
  CREATE INDEX IF NOT EXISTS idx_payment_requests_user ON payment_requests(user_email);
  CREATE INDEX IF NOT EXISTS idx_payment_requests_item ON payment_requests(item_type, item_id);
  CREATE INDEX IF NOT EXISTS idx_payment_requests_amount ON payment_requests(amount);
`;

/* ─── File-based migration runner (DATA-003 / HG-027) ─────────────────────
 * Applies tracked .sql migrations from the migrations/ directory in name order.
 * Each migration file is executed once per version on a single dedicated client
 * and rolled back on failure.
 */
const ROOT_MIGRATIONS_DIR = path.join(__dirname, "..", "..", "..", "database", "migrations");
const LOCAL_MIGRATIONS_DIR = path.join(__dirname, "..", "..", "migrations");
const MIGRATIONS_DIR = fs.existsSync(ROOT_MIGRATIONS_DIR)
  ? ROOT_MIGRATIONS_DIR
  : LOCAL_MIGRATIONS_DIR;

async function listPendingMigrationFiles() {
  const applied = await pool.query(`SELECT version FROM schema_migrations`);
  const appliedVersions = new Set(applied.rows.map((r) => r.version));

  let files;
  try {
    files = fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith(".sql"));
  } catch {
    return [];
  }

  return files
    .filter((f) => f.startsWith("migration_"))
    .sort()
    .filter((f) => {
      const version = f.slice("migration_".length, -".sql".length);
      return !appliedVersions.has(version);
    });
}

async function runFileMigration(filename) {
  const filePath = path.join(MIGRATIONS_DIR, filename);
  const sql = fs.readFileSync(filePath, "utf8");
  const version = filename.slice("migration_".length, -".sql".length);
  const hasExplicitTx = /^\s*BEGIN\b/im.test(sql);

  console.log(`Running file-based migration: ${version} (${filename})`);
  const client = await pool.connect();
  try {
    if (!hasExplicitTx) {
      await client.query("BEGIN");
    }
    await client.query(sql);
    await client.query(
      `INSERT INTO schema_migrations (version) VALUES ($1) ON CONFLICT (version) DO NOTHING`,
      [version]
    );
    if (!hasExplicitTx) {
      await client.query("COMMIT");
    }
    console.log(`File-based migration ${version} completed.`);
  } catch (err) {
    await client.query("ROLLBACK").catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/* ─── Run migrations ──────────────────────────────────────────────────── */
async function initDb() {
  // Bootstrap migration tracking before querying schema_migrations (fresh DB safe)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version VARCHAR(255) PRIMARY KEY,
      run_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // v1: Initial schema + super-admin seed
  await ensureVersionedMigration("v1", "Initial schema", async (client) => {
    await client.query(v1Tables);
    await seedSuperAdmin(client);
  });

  // v2: Placement mission schema + initial cycle seed
  await ensureVersionedMigration("v2", "Placement Mission migrations", async (client) => {
    await client.query(v2Tables);
    await client.query(`
      INSERT INTO placement_mission_cycles (id, name, is_active)
      SELECT 'cycle_1', 'Cycle 1', TRUE
      WHERE NOT EXISTS (SELECT 1 FROM placement_mission_cycles)
    `);
  });

  // v3: Draft / Publish & plan payment columns
  await ensureVersionedMigration("v3", "Draft / Publish migrations", async (client) => {
    await client.query(v3Tables);
  });

  // v4: Performance indexes
  await ensureVersionedMigration("v4", "Performance Indexes migrations", async (client) => {
    await client.query(v4Tables);
  });

  // v5: Scale up (questions metadata + exam_questions + scale indexes)
  await ensureVersionedMigration("v5", "Scale Up migrations", async (client) => {
    await client.query(v5Tables);
  });

  // v6: Branch-Based Access System + general branch seed & mappings backfill
  await ensureVersionedMigration("v6", "Branch-Based Access System migrations", async (client) => {
    await client.query(v6Tables);

    const generalBranchCheck = await client.query(
      "SELECT id FROM branches WHERE is_general = TRUE LIMIT 1"
    );
    if (generalBranchCheck.rows.length === 0) {
      await client.query(
        `INSERT INTO branches (id, name, code, status, is_general, description, created_by)
         VALUES ($1, 'General', 'GENERAL', 'ACTIVE', TRUE, 'Default branch for general aptitude and safe system fallback.', 'system')
         ON CONFLICT DO NOTHING`,
        ["branch_general"]
      );
    }

    await client.query(`
      INSERT INTO company_branch_mappings (id, company_id, branch_id, assignment_scope, created_by)
      SELECT 'cbm_all_' || id, id, NULL, 'ALL', 'system'
      FROM companies
      ON CONFLICT DO NOTHING
    `);

    await client.query(`
      INSERT INTO content_branch_mappings (id, content_id, content_type, branch_id, assignment_scope, created_by)
      SELECT 'cobm_all_mod_' || id, id, 'module', NULL, 'ALL', 'system'
      FROM modules
      ON CONFLICT DO NOTHING
    `);

    await client.query(`
      INSERT INTO content_branch_mappings (id, content_id, content_type, branch_id, assignment_scope, created_by)
      SELECT 'cobm_all_hn_' || id, id, 'hierarchy_node', NULL, 'ALL', 'system'
      FROM hierarchy_nodes
      ON CONFLICT DO NOTHING
    `);
  });

  // v7: Module Revision (Spaced Repetition) + revision_sessions
  await ensureVersionedMigration("v7", "Module Revision (Spaced Repetition) migrations", async (client) => {
    await client.query(v7Tables);
  });

  // HG-027: Run tracked file-based SQL migrations from database/migrations/ (v8, v9, …)
  const pendingMigrations = await listPendingMigrationFiles();
  for (const filename of pendingMigrations) {
    await runFileMigration(filename);
  }
  if (pendingMigrations.length > 0) {
    console.log(`File-based migrations applied: ${pendingMigrations.join(", ")}`);
  } else {
    console.log("No pending file-based migrations.");
  }

  // v10–v15: Incremental feature, platform, and data-integrity migrations
  await ensureVersionedMigration("v10_allowed_platforms", "Allowed Platforms migrations", async (client) => {
    await client.query(v10AllowedPlatforms);
  });

  await ensureVersionedMigration("v11_platform_cleanup_done", "Platform cleanup & constraints", async (client) => {
    await client.query(v11PlatformCleanup);
  });

  await ensureVersionedMigration("v12_news_posts", "News Posts migrations", async (client) => {
    await client.query(v12NewsPosts);
  });

  await ensureVersionedMigration("v13_data_integrity", "Data Integrity migrations", async (client) => {
    await client.query(v13DataIntegrity);
  });

  await ensureVersionedMigration("v14_razorpay_payments", "Razorpay Payments migrations", async (client) => {
    await client.query(v14RazorpayPayments);
  });

  await ensureVersionedMigration("v15_revision_sessions", "Revision Sessions migrations", async (client) => {
    await client.query(v15RevisionSessions);
  });

  // v16: Non-destructive reconciliation for existing DBs initialized prior to this unified initializer
  await ensureVersionedMigration("v16_schema_reconciliation", "Schema Reconciliation migrations", async (client) => {
    await client.query(v16SchemaReconciliation);
  });

  // Ensure configured super-admin exists even if v1 ran before env vars were set
  await seedSuperAdmin(pool);
}

module.exports = { initDb, runMigration };
