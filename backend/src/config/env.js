require("dotenv").config();

// OPS-004: Enforce Cloudflare R2 (or other S3-compatible provider) in production.
// "local" disk storage is only allowed in development and test.
// In production (NODE_ENV !== "development" && !== "test"), STORAGE_PROVIDER must be "s3".
if (process.env.NODE_ENV !== "development" && process.env.NODE_ENV !== "test" && process.env.STORAGE_PROVIDER === "local") {
  throw new Error(
    "FATAL: OPS-004 - STORAGE_PROVIDER must be 's3' in production. " +
    "Set STORAGE_PROVIDER=s3 or NODE_ENV=development."
  );
}

// OPS-005: Encrypted off-site backup configuration
// In production, backup targets and encryption must be configured
let backupWarning = "";
if (process.env.NODE_ENV !== "development") {
  const backupMissing = [];
  if (process.env.BACKUP_ENABLED !== "true" && process.env.BACKUP_ENABLED !== undefined) {
    backupMissing.push("BACKUP_ENABLED (must be 'true' in production)");
  }
  if (!process.env.BACKUP_REMOTE_URL) {
    backupMissing.push("BACKUP_REMOTE_URL (backup destination URL)");
  }
  if (backupMissing.length > 0) {
    backupWarning = "[OPS-005] Production backup configuration incomplete: " + backupMissing.join(", ") +
      ". Set BACKUP_ENABLED=true and BACKUP_REMOTE_URL, or run in development mode.";
  }
}

const env = {
  PORT: process.env.PORT || 5000,
  NODE_ENV: process.env.NODE_ENV || "development",
  DATABASE_URL: process.env.DATABASE_URL,
  DB_HOST: process.env.DB_HOST || "localhost",
  DB_PORT: parseInt(process.env.DB_PORT, 10) || 5432,
  DB_NAME: process.env.DB_NAME || "hiregrid",
  DB_USER: process.env.DB_USER || "postgres",
  DB_PASSWORD: process.env.DB_PASSWORD || "postgres",
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_EXPIRE: process.env.JWT_EXPIRE || "2d",
  JWT_REFRESH_EXPIRE: process.env.JWT_REFRESH_EXPIRE || "30d",
  JWT_ALGORITHM: process.env.JWT_ALGORITHM || "HS256",
  JWT_TOKEN_VERSION: process.env.JWT_TOKEN_VERSION || "v1",
  EMAIL_USER: process.env.EMAIL_USER,
  EMAIL_PASS: process.env.EMAIL_PASS,
  CORS_ORIGIN: process.env.CORS_ORIGIN,
  FRONTEND_URL: process.env.FRONTEND_URL,
  ADMIN_EMAIL: process.env.ADMIN_EMAIL,
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD,
  ADMIN_NAME: process.env.ADMIN_NAME || "Admin",
  GEMINI_API_KEY: process.env.GEMINI_API_KEY,
  STORAGE_PROVIDER: process.env.STORAGE_PROVIDER || "local",

  R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
  R2_BUCKET_NAME: process.env.R2_BUCKET_NAME || "hiregrid-media",
  R2_PUBLIC_URL: process.env.R2_PUBLIC_URL,

  BACKUP_ENABLED: process.env.BACKUP_ENABLED === "true",
  BACKUP_SCHEDULE_CRON: process.env.BACKUP_SCHEDULE_CRON || "0 2 * * 0", // Weekly Sunday 2AM
  BACKUP_REMOTE_URL: process.env.BACKUP_REMOTE_URL, // e.g., s3://bucket/path or rsync@host:/path
  BACKUP_ENCRYPTION_KEY: process.env.BACKUP_ENCRYPTION_KEY, // 32-byte base64 key for AES-256
  BACKUP_RETENTION_DAYS: parseInt(process.env.BACKUP_RETENTION_DAYS || "30", 10),

  // Razorpay payment gateway
  RAZORPAY_MODE: process.env.RAZORPAY_MODE || "test",
  RAZORPAY_KEY_ID: process.env.RAZORPAY_KEY_ID,
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
  RAZORPAY_LIVE_KEY_ID: process.env.RAZORPAY_LIVE_KEY_ID,
  RAZORPAY_LIVE_KEY_SECRET: process.env.RAZORPAY_LIVE_KEY_SECRET,
  RAZORPAY_WEBHOOK_SECRET: process.env.RAZORPAY_WEBHOOK_SECRET,
};

// OPS-005: Production backup warning
if (backupWarning) {
  console.warn(backupWarning);
}

// SEC-003: Fail fast at boot when JWT_SECRET is missing or weak.
// A short/default secret allows token forgery; never fall back to a hardcoded value.
if (!env.JWT_SECRET || String(env.JWT_SECRET).length < 32) {
  throw new Error(
    "FATAL: JWT_SECRET must be set to a strong random value of at least 32 characters."
  );
}

module.exports = env;