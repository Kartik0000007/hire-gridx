// Security headers configuration (HG-038)
const helmet = require("helmet");

const helmetConfig = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "https://apis.google.com"],
      styleSrc: ["'self'", "https://fonts.googleapis.com"],
      styleSrcElem: ["'self'", "https://fonts.googleapis.com"],
      imgSrc: ["'self'", "data:", "https://lh3.googleusercontent.com"],
      connectSrc: ["'self'", "https://oauth2.googleapis.com", "https://*.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      frameAncestors: ["'none'"],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: [],
    },
  },
  crossOriginEmbedderPolicy: false,
  crossOriginResourcePolicy: { policy: "cross-origin" },
  hsts: {
    // SEC-012: Disable HSTS in development; enforce in production only
    // This prevents cleartext HTTP redirects and ensures HTTPS-only
    maxAge: process.env.NODE_ENV === "production" ? 31536000 : 0,
    includeSubDomains: process.env.NODE_ENV === "production",
    preload: process.env.NODE_ENV === "production",
  },
  // Additional security headers
  crossOriginOpenerPolicy: { policy: "same-origin" },
  referrerPolicy: { policy: "strict-origin-when-cross-origin" },
});

module.exports = { helmetConfig };