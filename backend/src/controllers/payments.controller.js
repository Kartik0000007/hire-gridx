const crypto = require("crypto");
const razorpayService = require("../services/razorpay.service");
const { resolveCheckoutItem, fulfillPaymentRequest } = require("../services/payment.service");
const { pool } = require("../config/database");
const { ApiError } = require("../utils/ApiError");

const MAX_RECEIPT_LENGTH = 40;
const MAX_ORDER_NOTE_KEYS = 12;

function sanitizeNotes(baseNotes, clientNotes) {
  const notes = {};
  const merged = { ...(baseNotes || {}) };
  if (clientNotes && typeof clientNotes === "object" && !Array.isArray(clientNotes)) {
    for (const [key, value] of Object.entries(clientNotes)) {
      if (Object.keys(merged).length >= MAX_ORDER_NOTE_KEYS) break;
      if (typeof key !== "string" || !key || typeof value !== "string") continue;
      merged[key] = value;
    }
  }
  for (const [key, value] of Object.entries(merged)) {
    notes[key] = String(value).slice(0, 256);
  }
  return notes;
}

function buildReceipt(paymentRequestId) {
  const candidate = `hg_${crypto.randomBytes(8).toString("hex")}`;
  return candidate.length <= MAX_RECEIPT_LENGTH ? candidate : candidate.slice(0, MAX_RECEIPT_LENGTH);
}

async function lockPaymentRequestByOrder(client, razorpayOrderId, userId = null) {
  const params = [razorpayOrderId];
  let sql = "SELECT * FROM payment_requests WHERE razorpay_order_id = $1";
  if (userId) {
    params.push(userId);
    sql += " AND user_id = $2";
  }
  sql += " FOR UPDATE";
  const res = await client.query(sql, params);
  return res.rows[0] || null;
}

/**
 * POST /api/payments/order
 * Creates a Razorpay order and a pending payment_requests row.
 * Amount, currency and duration are derived server-side — never trusted from the client.
 */
async function createRazorpayOrder(req, res, next) {
  try {
    const userId = req.user?.id;
    const { planId, itemId, itemType, receipt, notes } = req.body || {};

    if (!userId) {
      throw new ApiError(401, "Authentication required.");
    }

    const resolvedItemId = itemId || planId;
    const resolvedType = itemType || "plan";
    if (!resolvedItemId) {
      throw new ApiError(400, "planId is required.");
    }

    if (!razorpayService.isConfigured()) {
      throw new ApiError(503, "Online payments are temporarily unavailable.");
    }

    const item = await resolveCheckoutItem({
      itemType: resolvedType,
      itemId: resolvedItemId,
      platform: req.platform,
      userRole: req.user?.role,
    });

    const paymentRequestId = `pay_${crypto.randomUUID()}`;
    const orderReceipt =
      typeof receipt === "string" && receipt.trim()
        ? receipt.trim().slice(0, MAX_RECEIPT_LENGTH)
        : buildReceipt(paymentRequestId);

    const orderNotes = sanitizeNotes(
      {
        userId: String(userId),
        itemId: String(item.itemId),
        itemType: String(item.itemType),
      },
      notes
    );

    const order = await razorpayService.createOrder({
      amountInRupees: item.amountRupees,
      receipt: orderReceipt,
      notes: orderNotes,
    });

    await pool.query(
      `INSERT INTO payment_requests (
        id, user_id, item_id, item_type, item_name, amount, status, duration,
        razorpay_order_id, payment_gateway, created_at
       ) VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7, $8, 'razorpay', CURRENT_TIMESTAMP)`,
      [
        paymentRequestId,
        userId,
        item.itemId,
        item.itemType,
        item.itemName || (item.itemType === "plan" ? "Plan" : "Package"),
        item.amountRupees,
        item.durationDays || null,
        order.id,
      ]
    );

    return res.json({
      success: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency || "INR",
      key: razorpayService.getPublicKeyId(),
      paymentRequestId,
      planId: item.itemId,
      itemId: item.itemId,
      itemType: item.itemType,
      planName: item.itemName || "Plan",
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/payments/verify
 * Verifies the Razorpay checkout signature server-side and grants the entitlement exactly once.
 */
async function verifyRazorpayPayment(req, res, next) {
  try {
    const userId = req.user?.id;
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature, paymentRequestId } =
      req.body || {};

    if (!userId) {
      throw new ApiError(401, "Authentication required.");
    }
    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      throw new ApiError(400, "Missing Razorpay payment details.");
    }
    if (!razorpayService.isConfigured()) {
      throw new ApiError(503, "Online payments are temporarily unavailable.");
    }

    const isValid = razorpayService.verifySignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature
    );
    if (!isValid) {
      throw new ApiError(400, "Invalid payment signature.");
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const paymentReq = await lockPaymentRequestByOrder(client, razorpay_order_id, userId);
      if (!paymentReq) {
        await client.query("ROLLBACK");
        throw new ApiError(404, "Payment request not found.");
      }

      if (paymentRequestId && paymentReq.id !== paymentRequestId) {
        await client.query("ROLLBACK");
        throw new ApiError(400, "Payment request does not match this order.");
      }

      if (paymentReq.status === "approved") {
        await client.query("COMMIT");
        return res.json({ success: true, alreadyProcessed: true, paymentId: razorpay_payment_id });
      }
      if (paymentReq.status !== "pending") {
        await client.query("ROLLBACK");
        throw new ApiError(409, "Payment request can no longer be completed.");
      }

      const result = await fulfillPaymentRequest(client, paymentReq, {
        paymentId: razorpay_payment_id,
        signature: razorpay_signature,
      });

      await client.query("COMMIT");

      return res.json({
        success: true,
        message: "Payment verified and entitlement granted.",
        paymentId: razorpay_payment_id,
        alreadyProcessed: result.alreadyProcessed === true,
      });
    } catch (err) {
      try {
        await client.query("ROLLBACK");
      } catch (_) {
        // transaction already closed
      }
      throw err;
    } finally {
      client.release();
    }
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/payments/webhook
 * Razorpay webhook endpoint — server-to-server source of truth for captured payments.
 * Requires a valid X-Razorpay-Signature computed over the raw request body.
 */
async function razorpayWebhook(req, res, next) {
  try {
    const signature = req.headers["x-razorpay-signature"];
    const rawBody = req.rawBody;

    const webhookSecret = (require("../config").razorpay || {}).webhookSecret;
    if (!webhookSecret) {
      return res.status(503).json({ error: "Webhook not configured." });
    }
    if (typeof rawBody !== "string" || !rawBody) {
      return res.status(400).json({ error: "Raw request body unavailable." });
    }
    if (!signature) {
      return res.status(400).json({ error: "Missing webhook signature." });
    }

    const isValid = razorpayService.verifyWebhookSignature(rawBody, signature);
    if (!isValid) {
      return res.status(400).json({ error: "Invalid webhook signature." });
    }

    const body = req.body || {};
    const event = body.event;
    const payload = body.payload || {};

    if (event !== "payment.captured" && event !== "order.paid") {
      return res.status(200).json({ status: "ignored" });
    }

    const paymentEntity = payload.payment?.entity || {};
    const orderEntity = payload.order?.entity || {};
    const razorpayOrderId = paymentEntity.order_id || orderEntity.id || null;
    const razorpayPaymentId = paymentEntity.id || null;

    if (!razorpayOrderId) {
      return res.status(200).json({ status: "ignored" });
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const paymentReq = await lockPaymentRequestByOrder(client, razorpayOrderId);
      if (!paymentReq) {
        await client.query("COMMIT");
        return res.status(200).json({ status: "ignored" });
      }

      const expectedPaise = Math.round(Number(paymentReq.amount || 0) * 100);
      const paidPaise =
        paymentEntity.amount != null ? Number(paymentEntity.amount) : Number(orderEntity.amount_paid);
      const currency = paymentEntity.currency || orderEntity.currency || "INR";

      if (
        !Number.isFinite(paidPaise) ||
        expectedPaise <= 0 ||
        paidPaise !== expectedPaise ||
        String(currency).toUpperCase() !== "INR"
      ) {
        console.error(
          `[payments.webhook] Amount/currency mismatch for order ${razorpayOrderId}: expected ${expectedPaise} INR, got ${paidPaise} ${currency}`
        );
        await client.query("COMMIT");
        return res.status(200).json({ status: "ignored" });
      }

      if (paymentReq.status === "approved") {
        await client.query("COMMIT");
        return res.status(200).json({ status: "ok", alreadyProcessed: true });
      }
      if (paymentReq.status !== "pending") {
        await client.query("COMMIT");
        return res.status(200).json({ status: "ignored" });
      }

      await fulfillPaymentRequest(client, paymentReq, {
        paymentId: razorpayPaymentId,
        signature: null,
      });

      await client.query("COMMIT");
    } catch (err) {
      try {
        await client.query("ROLLBACK");
      } catch (_) {
        // transaction already closed
      }
      throw err;
    } finally {
      client.release();
    }

    return res.status(200).json({ status: "ok" });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createRazorpayOrder,
  verifyRazorpayPayment,
  razorpayWebhook,
};
