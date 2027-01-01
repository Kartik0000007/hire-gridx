const env = require("./env");

// SEC-015: Production CORS Origins - no localhost in production
const productionOrigins = [
  "https://hire-grid-chi.vercel.app",
  "https://hire-grid-web-version.vercel.app",
  "https://hire-grid-web-version-qwva.vercel.app",
];

const defaultOrigins = env.NODE_ENV !== "development"
  ? productionOrigins
  : [
      "http://localhost:5173",
      "http://localhost:3000",
      ...productionOrigins,
    ];

const allowedOrigins = env.CORS_ORIGIN
  ? env.CORS_ORIGIN.split(",").map((o) => o.trim())
  : defaultOrigins;

// SEC-015: If FRONTEND_URL is set, validate and add origins (but never add localhost in prod)
if (env.FRONTEND_URL) {
  const urls = env.FRONTEND_URL.split(",").map((u) => u.trim()).filter((u) => {
    // In production, filter out localhost URLs
    if (env.NODE_ENV === "production" && u.startsWith("http://localhost")) {
      console.warn(
        "[SEC-015] Ignoring localhost FRONTEND_URL in production:",
        u
      );
      return false;
    }
    return true;
  });
  urls.forEach((url) => {
    if (!allowedOrigins.includes(url)) {
      allowedOrigins.push(url);
    }
  });
}

// SEC-015: Static allowed headers - do NOT dynamically reflect all requested headers.
// Explicit list only. No "X-*" wildlists. No user-controlled header reflection.
const staticAllowedHeaders = [
  "Origin",
  "X-Requested-With",
  "Content-Type",
  "Accept",
  "Authorization",
  "x-platform",
  "X-Platform",
  "x-app-key",
  "X-App-Key",
  "x-client-platform",
  "X-Client-Platform",
  "x-app-version",
  "X-App-Version",
  "x-device-id",
  "X-Device-Id",
  "x-access-token",
  "X-Access-Token",
  // SEC-015: Whitelisted debug headers only in development
  ...(env.NODE_ENV === "development"
    ? ["X-Debug-Mode", "X-Trace-Id"]
    : []), // No debug headers in production
];

// SEC-015: CORS options configuration
// Key security decisions:
// - credentials: true only when origin is specific (not *)
// - origin: function that gates localhost to development only
// - allowedHeaders: static list only - no dynamic reflection
// - expose only non-sensitive headers
const corsOptions = (req, callback) => {
  const origin = req.header("Origin");

  let originAllowed = false;

  // Allow requests with no origin (like native mobile apps, curl, server-to-server)
  if (!origin) {
    originAllowed = true;
  } else if (env.NODE_ENV === "production") {
    // Production: only allow explicitly listed origins, NO localhost, NO "*"
    originAllowed = allowedOrigins.includes(origin);
  } else {
    // Development: allow localhost and listed origins
    originAllowed =
      allowedOrigins.includes(origin) ||
      origin.startsWith("http://localhost:") ||
      origin.startsWith("http://127.0.0.1:");
  }

  // SEC-015: If origin is "*", MUST not send credentials
  // Since we gate "*" via the origin check above, this is safe:
  // - If origin is "*" in production, originAllowed will be false (no "*" in allowedOrigins)
  // - If origin is "*" in dev, originAllowed will be true but we still set credentials carefully

  // Build headers set from the static list only (no dynamic reflection)
  const headersSet = new Set(staticAllowedHeaders);

  const options = {
    origin: originAllowed ? origin : false, // Specific origin or false to reject
    // SEC-015: credentials: true only when origin is explicitly allowed (not "*")
    // When origin is specific and allowed, credentials is safe.
    // When origin is ambiguous or "*", we default to false.
    credentials: originAllowed ? true : false,
    allowedHeaders: Array.from(headersSet),
    exposedHeaders: ["x-platform", "X-Cache-Status", "Vary"],
  };

  callback(null, options);
};

module.exports = {
  corsOptions,
  allowedOrigins,
  staticAllowedHeaders,
};