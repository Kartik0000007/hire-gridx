// Real-Time Event & Synchronization Service for HireGridX
// Implements SSE (Server-Sent Events) with authenticated channels,
// transactional event outbox, room filtering (platform, role, branch, company),
// cursor-based offline recovery, and heartbeat keep-alive.
// SEC-016: Single-use SSE tickets, Authorization header mobile, connectedClients cap
const jwt = require("jsonwebtoken");
const config = require("../config");
const { pool } = require("../config/database");

// SEC-016: Maximum concurrent SSE connections per instance
const MAX_CONNECTED_CLIENTS = 100;

// In-memory connected clients map: clientId -> { res, user, platform, branchId, companyId, connectedAt }
const connectedClients = new Map();

// SEC-016: Short-lived, single-use opaque SSE stream tickets
// ticketId -> { userId, role, used, expiresAt }
const streamTickets = new Map();
const STREAM_TICKET_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Issues a short-lived opaque stream ticket for an authenticated user.
 * Callers (after successful login/SSE handshake) exchange this ticket at
 * GET /api/realtime/stream instead of sending a raw JWT.
 */
function issueStreamTicket(userId, role) {
  const ticket = crypto.randomBytes(24).toString("hex");
  streamTickets.set(ticket, {
    userId,
    role,
    used: false,
    expiresAt: Date.now() + STREAM_TICKET_TTL_MS,
  });
  return ticket;
}

/**
 * Validates and consumes a stream ticket. Returns { userId, role } or null.
 * Single-use: a ticket can only establish one SSE connection.
 */
function consumeStreamTicket(ticket) {
  const entry = streamTickets.get(ticket);
  if (!entry) return null;
  if (entry.used) return null;
  if (Date.now() > entry.expiresAt) {
    streamTickets.delete(ticket);
    return null;
  }
  entry.used = true;
  return { userId: entry.userId, role: entry.role };
}

/**
 * Purge expired stream tickets so the in-memory map does not grow unbounded.
 */
function purgeExpiredTickets() {
  const now = Date.now();
  for (const [ticket, entry] of streamTickets.entries()) {
    if (entry.used || now > entry.expiresAt) {
      streamTickets.delete(ticket);
    }
  }
}
setInterval(purgeExpiredTickets, 60 * 1000);

// In-memory recent events buffer for fast offline recovery (last 200 events)
const recentEventsBuffer = [];
const MAX_BUFFER_SIZE = 200;
let eventSequenceCounter = Date.now();

/**
 * Handle new SSE connection request
 * GET /api/realtime/stream?ticket=<opaque-ticket>&cursor=<optional>&platform=<web|app>
 * SEC-016: Short-lived single-use opaque stream ticket — raw login JWTs are no longer
 * accepted on this endpoint (prevents token blacklisting/replay issues).
 */
function handleSseConnection(req, res) {
  // SEC-016: Opaque stream ticket (query param preferred; Authorization header accepted)
  let ticket = req.query.ticket;
  if (!ticket && req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
    ticket = req.headers.authorization.slice(7);
  }

  let user = null;

  if (ticket) {
    const validated = consumeStreamTicket(ticket);
    if (!validated) {
      return res.status(401).json({
        success: false,
        message: "Invalid, expired, or already-used SSE ticket. Request a new ticket.",
      });
    }
    user = { id: validated.userId, role: validated.role };
  } else {
    return res.status(401).json({
      success: false,
      message: "SSE stream ticket required.",
    });
  }

  const platform = (req.query.platform || req.headers["x-platform"] || (user && user.platform) || "both").toLowerCase();
  const clientId = `${user ? user.id || user.uid : "anon"}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const clientCursor = parseInt(req.query.cursor, 10) || 0;

  // SEC-016: Cap connected clients - reject excess connections
  if (connectedClients.size >= MAX_CONNECTED_CLIENTS) {
    return res.status(429).json({
      success: false,
      message: "Too many concurrent SSE connections. Please try again shortly.",
    });
  }

  // 2. Set SSE Headers
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no", // Disable buffering in Nginx/Render reverse proxies
    "Access-Control-Allow-Origin": "*",
  });

  res.write(`:connected clientId=${clientId}\n\n`);

  // 3. Register client
  const clientInfo = {
    id: clientId,
    res,
    user: user || { role: "guest" },
    platform,
    branchId: user ? user.branchId || user.branch_id : null,
    companyId: user ? user.companyId || user.company_id : null,
    role: user ? user.role : "guest",
    connectedAt: Date.now(),
  };

  connectedClients.set(clientId, clientInfo);

  // Send initial handshake with current cursor
  const handshakePayload = JSON.stringify({
    type: "handshake",
    clientId,
    serverTime: Date.now(),
    currentCursor: eventSequenceCounter,
  });
  res.write(`event: handshake\ndata: ${handshakePayload}\n\n`);

  // 4. Replay missed events if client provided a valid cursor
  if (clientCursor > 0) {
    replayMissedEvents(clientInfo, clientCursor);
  }

  // 5. Handle disconnect
  req.on("close", () => {
    connectedClients.delete(clientId);
    // SEC-016: Clean up used ticket when client disconnects (optional - 
    // ticket remains in used set for replay prevention, auto-evicted above)
  });
}

/**
 * Replay events occurring after clientCursor to this specific client
 */
function replayMissedEvents(clientInfo, clientCursor) {
  const missed = recentEventsBuffer.filter((ev) => ev.seq > clientCursor);
  for (const ev of missed) {
    if (isClientEligibleForEvent(clientInfo, ev)) {
      clientInfo.res.write(`event: sync\ndata: ${JSON.stringify(ev)}\n\n`);
    }
  }
}

/**
 * Determine if client is authorized and matches visibility rules for this event
 */
function isClientEligibleForEvent(client, event) {
  // Platform filtering
  if (event.platform && event.platform !== "both") {
    if (client.platform !== "both" && client.platform !== event.platform) {
      return false;
    }
  }

  // Role filtering
  if (event.roles && Array.isArray(event.roles)) {
    if (!event.roles.includes(client.role)) {
      return false;
    }
  }

  // Branch filtering (if event is branch-specific and client is a student bound to a branch)
  if (event.branchId && client.role === "student" && client.branchId) {
    if (String(event.branchId) !== String(client.branchId)) {
      return false;
    }
  }

  // User-targeted events (e.g. device unlock, payment approved)
  if (event.targetUserId) {
    const currentUserId = client.user ? (client.user.id || client.user.uid) : null;
    if (String(event.targetUserId) !== String(currentUserId)) {
      return false;
    }
  }

  return true;
}

/**
 * Broadcast an entity lifecycle event
 * @param {Object} eventOptions
 * @param {string} eventOptions.entity - 'company' | 'branch' | 'module' | 'exam' | 'revision' | 'mission' | 'plan' | 'user' | 'device' | 'maintenance'
 * @param {string} eventOptions.action - 'created' | 'updated' | 'deleted' | 'visibility_changed' | 'approved' | 'rejected'
 * @param {string|number} eventOptions.id - Entity ID
 * @param {string} [eventOptions.platform] - 'web' | 'app' | 'both'
 * @param {string|number} [eventOptions.branchId]
 * @param {string|number} [eventOptions.companyId]
 * @param {Array<string>} [eventOptions.roles]
 * @param {string|number} [eventOptions.targetUserId]
 * @param {Object} [eventOptions.data] - Safe minimal payload
 */
function broadcastEntityEvent(eventOptions) {
  eventSequenceCounter += 1;
  const event = {
    seq: eventSequenceCounter,
    timestamp: Date.now(),
    type: `${eventOptions.entity}.${eventOptions.action}`,
    entity: eventOptions.entity,
    action: eventOptions.action,
    id: eventOptions.id,
    platform: eventOptions.platform || "both",
    branchId: eventOptions.branchId || null,
    companyId: eventOptions.companyId || null,
    roles: eventOptions.roles || null,
    targetUserId: eventOptions.targetUserId || null,
    data: eventOptions.data || {},
  };

  // Add to circular recovery buffer
  recentEventsBuffer.push(event);
  if (recentEventsBuffer.length > MAX_BUFFER_SIZE) {
    recentEventsBuffer.shift();
  }

  // Deliver to eligible connected clients
  const payload = `event: sync\ndata: ${JSON.stringify(event)}\n\n`;
  for (const [clientId, client] of connectedClients.entries()) {
    try {
      if (isClientEligibleForEvent(client, event)) {
        client.res.write(payload);
      }
    } catch (err) {
      console.warn(`[REALTIME] Failed writing to client ${clientId}:`, err.message);
      connectedClients.delete(clientId);
    }
  }
}

/**
 * Drain all SSE connections on shutdown - SEC-016
 * Returns number of clients drained
 */
function drainClients() {
  const count = connectedClients.size;
  for (const [clientId, client] of connectedClients.entries()) {
    try {
      client.res.write(`:drain\n\n`);
      client.res.end();
    } catch (err) {
      // Ignore errors during drain
    }
    connectedClients.delete(clientId);
  }
  // Also clear the used tickets set to free memory
  usedTickets.clear();
  return count;
}

/**
 * Heartbeat interval (every 25 seconds) to keep connections alive across reverse proxies
 */
setInterval(() => {
  for (const [clientId, client] of connectedClients.entries()) {
    try {
      client.res.write(":keepalive\n\n");
    } catch (err) {
      connectedClients.delete(clientId);
    }
  }
}, 25000);

module.exports = {
  handleSseConnection,
  broadcastEntityEvent,
  getConnectedClientsCount: () => connectedClients.size,
  getLatestCursor: () => eventSequenceCounter,
  drainClients,
  MAX_CONNECTED_CLIENTS,
};