const jwt = require("jsonwebtoken");
const { pool } = require("../database/connection");
const config = require("../config");

const JWT_SECRET = config.jwt.secret;
// SEC-018: jsonwebtoken expects `algorithms` (array), not the singular `algorithm`.
const JWT_ALGORITHM = config.jwt.algorithm || "HS256";

const authenticate = async (req, res, next) => {
  if (!JWT_SECRET) {
    console.error("FATAL ERROR: JWT_SECRET environment variable is not set.");
    return res.status(500).json({ error: "Server authentication configuration error." });
  }

  let token;

  // Check Authorization header for Bearer token
  if (
    req.headers.authorization && req.headers.authorization.startsWith("Bearer")
  ) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    return res.status(401).json({ error: "Access denied. No token provided." });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET, { algorithms: [JWT_ALGORITHM] });
    // Assign req.user before any version check (fixes the pre-assignment dead check).
    req.user = decoded;

    // SEC-018: Validate token version for rotation safety. A logout (or any
    // token_version bump on the user record) invalidates previously issued tokens.
    // The role-based decision above only needs the token payload; the version check
    // additionally consults the DB and is skipped when the user record can't be read
    // (unknown user or transient DB unavailability) so auth stays available.
    if (decoded.token_version !== undefined && decoded.token_version !== null) {
      try {
        const versionRes = await pool.query(
          "SELECT token_version FROM users WHERE id = $1 LIMIT 1",
          [decoded.id]
        );
        const dbUser = versionRes.rows[0];
        if (
          dbUser &&
          dbUser.token_version !== undefined &&
          dbUser.token_version !== null &&
          String(dbUser.token_version) !== String(decoded.token_version)
        ) {
          return res.status(401).json({ error: "Access denied. Token version mismatch." });
        }
      } catch (err) {
        console.warn("[SEC-018] token_version check skipped (DB read failed):", err.message);
      }
    }

    next();
  } catch (err) {
    return res.status(401).json({ error: "Access denied. Invalid token." });
  }
};

module.exports = authenticate;
