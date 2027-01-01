/**
 * Shared PostgreSQL / Neon Serverless pool configuration & connection helpers.
 * Pure JS (no external npm dependencies) so it can be shared across backend and tooling.
 */

const RETRY_DELAYS = [300, 700, 1500];

const DEFAULT_POOL_OPTIONS = {
  max: 10,
  idleTimeoutMillis: 15000,
  connectionTimeoutMillis: 20000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
};

function normalizeNeonConnectionString(connectionString) {
  if (
    connectionString &&
    connectionString.includes("neon.tech") &&
    !connectionString.includes("-pooler")
  ) {
    return connectionString.replace(".neon.tech", "-pooler.neon.tech");
  }
  return connectionString;
}

function buildPoolConfig(env) {
  const connectionString = normalizeNeonConnectionString(env.DATABASE_URL);
  if (connectionString) {
    return {
      connectionString,
      ssl: {
        rejectUnauthorized: true,
      },
      ...DEFAULT_POOL_OPTIONS,
    };
  }

  return {
    host: env.DB_HOST,
    port: env.DB_PORT,
    database: env.DB_NAME,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    ssl:
      env.DB_HOST && env.DB_HOST.includes("neon.tech")
        ? { rejectUnauthorized: true }
        : false,
    max: DEFAULT_POOL_OPTIONS.max,
    idleTimeoutMillis: DEFAULT_POOL_OPTIONS.idleTimeoutMillis,
    connectionTimeoutMillis: DEFAULT_POOL_OPTIONS.connectionTimeoutMillis,
  };
}

function isDbConnectionError(err) {
  if (!err) return false;
  const msg = (err.message || "").toLowerCase();
  const code = (err.code || "").toString().toUpperCase();
  return (
    code === "ECONNRESET" ||
    code === "EPIPE" ||
    code === "ETIMEDOUT" ||
    code === "57P01" || // admin_shutdown
    code === "57P02" || // crash_shutdown
    code === "57P03" || // cannot_connect_now
    msg.includes("econnreset") ||
    msg.includes("connection terminated unexpectedly") ||
    msg.includes("terminated due to administrator command") ||
    msg.includes("socket") ||
    msg.includes("read") ||
    msg.includes("connection timeout") ||
    msg.includes("server closed the connection")
  );
}

module.exports = {
  RETRY_DELAYS,
  DEFAULT_POOL_OPTIONS,
  normalizeNeonConnectionString,
  buildPoolConfig,
  isDbConnectionError,
};
