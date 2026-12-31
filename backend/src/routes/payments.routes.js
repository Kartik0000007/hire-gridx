const express = require("express");
const router = express.Router();
const authenticate = require("../middlewares/auth.middleware");
const { sensitiveActionRateLimiter } = require("../middlewares/rateLimit.middleware");
const paymentsController = require("../controllers/payments.controller");

// Create Razorpay order (authenticated)
router.post("/order", authenticate, sensitiveActionRateLimiter, paymentsController.createRazorpayOrder);

// Verify Razorpay payment signature & grant entitlements (authenticated)
router.post("/verify", authenticate, sensitiveActionRateLimiter, paymentsController.verifyRazorpayPayment);

// Razorpay webhook (public — Razorpay calls this directly; verified via HMAC over raw body)
router.post("/webhook", paymentsController.razorpayWebhook);

module.exports = router;
