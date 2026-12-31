const crypto = require("crypto");
const { pool: defaultPool } = require("../config/database");
const { ApiError } = require("../utils/ApiError");
const { checkItemPlatformAccess } = require("../utils/platformHelper");
const { dbCache } = require("./accessChecker.service");

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_PLAN_DAYS = 30;

// Package-style entitlements map to fixed user columns (allowlist, never interpolate user input).
const PACKAGE_GRANT_COLUMNS = Object.freeze({
  subject: "granted_subject_access",
  general_subject: "granted_subject_access",
  topic: "granted_topic_access",
  general_topic: "granted_topic_access",
  exam: "granted_exam_access",
  general_exam: "granted_exam_access",
  branch: "granted_exam_access",
  general_branch: "granted_exam_access",
  module: "granted_module_access",
  general_module: "granted_module_access",
});

function normalizeItemType(itemType) {
  return String(itemType || "plan").trim().toLowerCase();
}

function toPositiveAmount(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n * 100) / 100;
}

function isPrivilegedRole(userRole) {
  return userRole === "admin" || userRole === "content_manager";
}

async function resolvePlanCheckoutItem(itemId, platform, userRole, db) {
  if (!itemId) throw new ApiError(400, "planId is required.");

  const res = await db.query(
    "SELECT id, name, price, duration_days, is_active FROM plans WHERE id = $1",
    [itemId]
  );
  if (res.rows.length === 0) throw new ApiError(404, "Plan not found.");
  const plan = res.rows[0];

  if (plan.is_active === false) {
    throw new ApiError(400, "This plan is not available for purchase.");
  }

  if (platform && !isPrivilegedRole(userRole)) {
    const allowed = await checkItemPlatformAccess("plans", itemId, platform, userRole, db);
    if (!allowed) throw new ApiError(404, "Plan not found.");
  }

  const amountRupees = toPositiveAmount(plan.price);
  if (amountRupees <= 0) {
    throw new ApiError(400, "This plan does not require an online payment.");
  }

  const durationDays =
    Number(plan.duration_days) > 0 ? Math.floor(Number(plan.duration_days)) : DEFAULT_PLAN_DAYS;

  return {
    itemType: "plan",
    itemId: plan.id,
    itemName: plan.name,
    amountRupees,
    durationDays,
  };
}

async function resolveCompanyCheckoutItem(itemId, platform, userRole, db) {
  if (!itemId) throw new ApiError(400, "itemId is required.");

  const res = await db.query(
    "SELECT id, name, price, access_type, is_premium FROM companies WHERE id = $1",
    [itemId]
  );
  if (res.rows.length === 0) throw new ApiError(404, "Company not found.");
  const company = res.rows[0];

  if (platform && !isPrivilegedRole(userRole)) {
    const allowed = await checkItemPlatformAccess("companies", itemId, platform, userRole, db);
    if (!allowed) throw new ApiError(404, "Company not found.");
  }

  let amountRupees = toPositiveAmount(company.price);
  if (amountRupees <= 0) {
    // Mirror frontend pricing: a company without its own price inherits its matching
    // plan's price, otherwise any active paid plan's price.
    const planRes = await db.query(
      `SELECT price FROM plans
        WHERE COALESCE(is_active, TRUE) = TRUE
          AND price > 0
          AND (
            company_modules @> to_jsonb($1::text)
            OR learning_content @> to_jsonb($1::text)
            OR EXISTS (
              SELECT 1 FROM plan_mappings pm
              WHERE pm.plan_id = plans.id AND pm.company_id = $1
            )
          )
        ORDER BY price ASC
        LIMIT 1`,
      [itemId]
    );
    if (planRes.rows.length > 0) {
      amountRupees = toPositiveAmount(planRes.rows[0].price);
    } else {
      const fallbackRes = await db.query(
        `SELECT price FROM plans
          WHERE COALESCE(is_active, TRUE) = TRUE AND price > 0
          ORDER BY price DESC
          LIMIT 1`
      );
      if (fallbackRes.rows.length > 0) {
        amountRupees = toPositiveAmount(fallbackRes.rows[0].price);
      }
    }
  }

  if (amountRupees <= 0) {
    throw new ApiError(400, "This company is not available for online purchase.");
  }

  return {
    itemType: "company",
    itemId: company.id,
    itemName: company.name,
    amountRupees,
    durationDays: null,
  };
}

async function resolveModuleCheckoutItem(itemId, platform, userRole, db) {
  if (!itemId) throw new ApiError(400, "itemId is required.");

  const res = await db.query(
    "SELECT id, title, price, publication_status FROM modules WHERE id = $1",
    [itemId]
  );
  if (res.rows.length === 0) throw new ApiError(404, "Module not found.");
  const mod = res.rows[0];

  if (mod.publication_status && String(mod.publication_status).toUpperCase() === "DRAFT") {
    throw new ApiError(400, "This module is not available for purchase.");
  }

  if (platform && !isPrivilegedRole(userRole)) {
    const allowed = await checkItemPlatformAccess("modules", itemId, platform, userRole, db);
    if (!allowed) throw new ApiError(404, "Module not found.");
  }

  const amountRupees = toPositiveAmount(mod.price);
  if (amountRupees <= 0) {
    throw new ApiError(400, "This item does not require an online payment.");
  }

  return {
    itemType: "module",
    itemId: mod.id,
    itemName: mod.title,
    amountRupees,
    durationDays: null,
  };
}

/**
 * Resolve a purchasable item and derive its authoritative price server-side.
 * Never trusts client-supplied amounts.
 */
async function resolveCheckoutItem({
  itemType,
  itemId,
  platform = null,
  userRole = null,
  db = defaultPool,
}) {
  const type = normalizeItemType(itemType);
  if (type === "plan") return resolvePlanCheckoutItem(itemId, platform, userRole, db);
  if (type === "company") return resolveCompanyCheckoutItem(itemId, platform, userRole, db);
  if (type === "module" || type === "general_module") {
    return resolveModuleCheckoutItem(itemId, platform, userRole, db);
  }
  if (["subject", "general_subject", "topic", "general_topic", "exam", "general_exam", "branch", "general_branch"].includes(type)) {
    // Hierarchy-node packages: resolve against hierarchy_nodes so the purchasable types
    // match what the frontend (PackagePreviewView) can offer. Entitlement is granted
    // through grantPackageEntitlement in fulfillPaymentRequest.
    const nodeRes = await db.query("SELECT id, name, access_type FROM hierarchy_nodes WHERE id = $1", [itemId]);
    if (nodeRes.rows.length === 0) throw new ApiError(404, "Content not found.");
    const node = nodeRes.rows[0];
    return {
      itemType: type,
      itemId: node.id,
      itemName: node.name,
      amountRupees: 0,
      durationDays: null,
    };
  }
  throw new ApiError(400, "This item is not available for online payment.");
}

async function lockUser(client, userId) {
  const res = await client.query(
    `SELECT id, has_full_premium, active_plan_id, plan_expiry
       FROM users
      WHERE id = $1
      FOR UPDATE`,
    [userId]
  );
  if (res.rows.length === 0) throw new ApiError(404, "User not found for this payment.");
  return res.rows[0];
}

async function grantPlanEntitlement(client, user, planId, durationDays) {
  const now = Date.now();
  const existingExpiry = user.plan_expiry ? Number(user.plan_expiry) : 0;
  // Renewing the same plan before expiry extends from the current expiry date.
  const base = user.active_plan_id === planId && existingExpiry > now ? existingExpiry : now;
  const days = Number(durationDays) > 0 ? Number(durationDays) : DEFAULT_PLAN_DAYS;
  const expiry = base + days * DAY_MS;

  await client.query(
    `UPDATE users
        SET has_full_premium = TRUE,
            active_plan_id = $1,
            plan_expiry = $2,
            updated_at = CURRENT_TIMESTAMP
      WHERE id = $3`,
    [planId, expiry, user.id]
  );
}

async function grantCompanyEntitlement(client, userId, companyId) {
  await client.query(
    `UPDATE users
        SET purchased_companies = CASE
              WHEN COALESCE(purchased_companies, '[]'::jsonb) @> to_jsonb($1::text)
                THEN COALESCE(purchased_companies, '[]'::jsonb)
              ELSE COALESCE(purchased_companies, '[]'::jsonb) || to_jsonb($1::text)
            END,
            updated_at = CURRENT_TIMESTAMP
      WHERE id = $2`,
    [companyId, userId]
  );
}

async function grantPackageEntitlement(client, userId, itemType, itemId) {
  const column = PACKAGE_GRANT_COLUMNS[itemType];
  if (!column) return false;
  await client.query(
    `UPDATE users
        SET ${column} = jsonb_set(COALESCE(${column}, '{}'::jsonb), ARRAY[$1], 'null'::jsonb, TRUE),
            updated_at = CURRENT_TIMESTAMP
      WHERE id = $2`,
    [itemId, userId]
  );
  return true;
}

/**
 * Mark a payment request approved and grant the purchased entitlement.
 * MUST be called inside an open transaction with the payment request row locked
 * (SELECT ... FOR UPDATE). Idempotent when the request is already approved.
 */
async function fulfillPaymentRequest(client, paymentReq, gateway = {}) {
  if (!paymentReq) throw new ApiError(400, "Payment request is required.");
  if (paymentReq.status === "approved") return { alreadyProcessed: true };

  const itemType = normalizeItemType(paymentReq.item_type);
  const itemId = paymentReq.item_id || null;
  const userId = paymentReq.user_id;

  if (!userId) throw new ApiError(400, "Payment request is missing a user.");

  const user = await lockUser(client, userId);

  await client.query(
    `UPDATE payment_requests
        SET status = 'approved',
            razorpay_payment_id = COALESCE($2, razorpay_payment_id),
            razorpay_signature = COALESCE($3, razorpay_signature),
            updated_at = CURRENT_TIMESTAMP
      WHERE id = $1`,
    [paymentReq.id, gateway.paymentId || null, gateway.signature || null]
  );

  await client.query(
    `INSERT INTO purchases (id, user_id, item_id, item_type, amount, created_at)
     VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP)`,
    [
      `pur_${crypto.randomUUID()}`,
      userId,
      itemId || paymentReq.id,
      itemType,
      Number(paymentReq.amount) || 0,
    ]
  );

  if (itemType === "plan") {
    if (!itemId) throw new ApiError(400, "Payment request is missing a plan id.");
    let durationDays = paymentReq.duration != null ? Number(paymentReq.duration) : null;
    if (!durationDays || durationDays <= 0) {
      const planRes = await client.query("SELECT duration_days FROM plans WHERE id = $1", [itemId]);
      durationDays = planRes.rows[0] ? planRes.rows[0].duration_days : null;
    }
    await grantPlanEntitlement(client, user, itemId, durationDays);
  } else if (itemType === "company") {
    if (!itemId) throw new ApiError(400, "Payment request is missing a company id.");
    await grantCompanyEntitlement(client, userId, itemId);
  } else if (itemType === "full_premium") {
    const days = Number(paymentReq.duration) > 0 ? Number(paymentReq.duration) : DEFAULT_PLAN_DAYS;
    const now = Date.now();
    const existingExpiry = user.plan_expiry ? Number(user.plan_expiry) : 0;
    const expiry = Math.max(now, existingExpiry) + days * DAY_MS;
    await client.query(
      `UPDATE users
          SET has_full_premium = TRUE,
              plan_expiry = $1,
              updated_at = CURRENT_TIMESTAMP
        WHERE id = $2`,
      [expiry, userId]
    );
  } else {
    const granted = await grantPackageEntitlement(client, userId, itemType, itemId);
    if (!granted) {
      throw new ApiError(400, `Unsupported payment item type: ${paymentReq.item_type}`);
    }
  }

  dbCache.delete(`user:${userId}`);
  return { alreadyProcessed: false, userId, itemType, itemId };
}

module.exports = {
  resolveCheckoutItem,
  fulfillPaymentRequest,
  normalizeItemType,
  DEFAULT_PLAN_DAYS,
};
