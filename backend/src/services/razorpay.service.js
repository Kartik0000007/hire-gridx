const crypto = require("crypto");
const Razorpay = require("razorpay");
const config = require("../config");

/**
 * Razorpay Service
 * Handles order creation, payment signature verification, and webhook validation.
 *
 * Mode selection:
 * - "test"  -> uses RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET
 * - "live"  -> uses RAZORPAY_LIVE_KEY_ID / RAZORPAY_LIVE_KEY_SECRET
 *
 * The Razorpay client is created lazily so the server can boot (and non-payment
 * endpoints keep working) when payment keys are not configured yet.
 */

function getRazorpayConfig() {
  const rzp = config.razorpay || {};
  const mode = String(rzp.mode || "test").toLowerCase() === "live" ? "live" : "test";
  if (mode === "live") {
    return { mode, key_id: rzp.liveKeyId, key_secret: rzp.liveKeySecret };
  }
  return { mode, key_id: rzp.keyId, key_secret: rzp.keySecret };
}

function isConfigured() {
  const { key_id, key_secret } = getRazorpayConfig();
  return Boolean(key_id && key_secret);
}

function getPublicKeyId() {
  return getRazorpayConfig().key_id || null;
}

let razorpayClient = null;
let razorpayClientSignature = null;

function getClient() {
  if (!isConfigured()) {
    const err = new Error("Online payments are not configured on the server.");
    err.statusCode = 503;
    throw err;
  }
  const cfg = getRazorpayConfig();
  const signature = `${cfg.mode}:${cfg.key_id}`;
  if (!razorpayClient || razorpayClientSignature !== signature) {
    razorpayClient = new Razorpay({ key_id: cfg.key_id, key_secret: cfg.key_secret });
    razorpayClientSignature = signature;
  }
  return razorpayClient;
}

/**
 * Constant-time comparison of two hex signatures.
 */
function safeEqualHex(expectedHex, providedHex) {
  if (typeof expectedHex !== "string" || typeof providedHex !== "string") return false;
  const expected = Buffer.from(expectedHex, "hex");
  const provided = Buffer.from(providedHex, "hex");
  if (expected.length === 0 || expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(expected, provided);
}

/**
 * Create a Razorpay Order.
 * @param {object} params
 * @param {number} params.amountInRupees - Amount in INR (e.g., 199)
 * @param {string} params.receipt - Unique receipt ID (max 40 chars)
 * @param {object} [params.notes] - Optional metadata
 * @returns {Promise<object>} Razorpay order object
 */
const createOrder = async ({ amountInRupees, receipt, notes = {} }) => {
  const amount = Number(amountInRupees);
  if (!Number.isFinite(amount) || amount <= 0) {
    const err = new Error("Invalid amount for Razorpay order.");
    err.statusCode = 400;
    throw err;
  }

  const order = await getClient().orders.create({
    amount: Math.round(amount * 100), // Razorpay expects paise (smallest currency unit)
    currency: "INR",
    receipt,
    notes,
  });

  return order;
};

/**
 * Verify Razorpay Payment Signature (checkout handler response).
 * @returns {boolean} true if signature is valid
 */
const verifySignature = (razorpayOrderId, razorpayPaymentId, razorpaySignature) => {
  const { key_secret } = getRazorpayConfig();
  if (!key_secret || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return false;
  }
  const body = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expectedSignature = crypto.createHmac("sha256", key_secret).update(body).digest("hex");
  return safeEqualHex(expectedSignature, razorpaySignature);
};

/**
 * Verify Razorpay Webhook Signature.
 * @param {string} rawBody - Raw request body string (exactly as sent by Razorpay)
 * @param {string} signature - X-Razorpay-Signature header
 * @returns {boolean} true if signature is valid
 */
const verifyWebhookSignature = (rawBody, signature) => {
  const webhookSecret = (config.razorpay || {}).webhookSecret;
  if (!webhookSecret || !rawBody || !signature) return false;
  const expectedSignature = crypto
    .createHmac("sha256", webhookSecret)
    .update(rawBody)
    .digest("hex");
  return safeEqualHex(expectedSignature, signature);
};

module.exports = {
  getRazorpayConfig,
  isConfigured,
  getPublicKeyId,
  getClient,
  createOrder,
  verifySignature,
  verifyWebhookSignature,
  safeEqualHex,
};
