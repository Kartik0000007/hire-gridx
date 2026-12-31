import React, { useEffect, useState, useCallback, useImperativeHandle, forwardRef } from "react";
import { createRazorpayOrder, verifyRazorpayPayment } from "../../lib/api";

/**
 * RazorpayCheckout - Razorpay payment gateway integration for HireGridX web.
 *
 * Props:
 *   amount         (number)  - Amount in INR (e.g., 199)
 *   planId         (string)  - Plan ID (legacy alias for itemId)
 *   itemId         (string)  - Purchasable item ID (plan, company, module)
 *   itemType       (string)  - "plan" | "company" | "module" (default "plan")
 *   receipt        (string)  - Optional custom receipt ID
 *   notes          (object)  - Optional metadata passed to Razorpay order
 *   razorpayKeyId  (string)  - Optional override for Razorpay key ID (public key only)
 *   prefill        (object)  - Optional customer prefill {name, email, contact}
 *   theme          (object)  - Optional theme {color}
 *   onSuccess      (func)    - Callback on successful payment & verification
 *   onError        (func)    - Callback on payment failure
 *
 * Exposes via ref:
 *   startPayment() - Programmatically initiate the Razorpay checkout flow
 *   loading        - Boolean: order creation / payment in progress
 *   error          - String | null: last error message
 *   isReady        - Boolean: Razorpay SDK loaded
 */
const RazorpayCheckout = forwardRef(
  (
    {
      amount,
      planId,
      itemId,
      itemType = "plan",
      receipt,
      notes = {},
      razorpayKeyId,
      prefill = {},
      theme = { color: "#14532D" },
      onSuccess,
      onError,
    },
    ref
  ) => {
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [razorpay, setRazorpay] = useState(null);
    const resolvedItemId = itemId || planId;

    // Load Razorpay script from CDN
    useEffect(() => {
      const scriptId = "razorpay-sdk";
      if (document.getElementById(scriptId)) {
        setRazorpay(window.Razorpay);
        return;
      }

      const script = document.createElement("script");
      script.id = scriptId;
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.onload = () => {
        setRazorpay(window.Razorpay);
      };
      script.onerror = () => {
        setError("Failed to load Razorpay SDK.");
      };
      document.head.appendChild(script);

      return () => {
        // Keep script mounted; other checkouts may need it
      };
    }, []);

    const startPayment = useCallback(async () => {
      if (!razorpay) {
        setError("Razorpay SDK not loaded.");
        return;
      }
      if (!amount || amount <= 0) {
        setError("Invalid payment amount.");
        return;
      }

      if (!resolvedItemId) {
        setError("Invalid product selected for payment.");
        return;
      }

      setLoading(true);
      setError(null);

      try {
        // 1. Create order on backend (amount derived server-side from the database)
        const orderRes = await createRazorpayOrder(resolvedItemId, receipt, notes, itemType);
        if (!orderRes || !orderRes.orderId) {
          throw new Error(orderRes?.error || "Failed to create payment order.");
        }

        const options = {
          key: razorpayKeyId || orderRes.key || import.meta.env.VITE_RAZORPAY_KEY_ID || "",
          amount: orderRes.amount, // in paise
          currency: orderRes.currency || "INR",
          name: "HireGridX",
          description: `Premium Access - ${orderRes.planName || resolvedItemId}`,
          order_id: orderRes.orderId,
          receipt: orderRes.receipt || receipt,
          notes: {
            userId: notes.userId || "",
            planId: resolvedItemId || "",
            ...notes,
          },
          theme,
          prefill: {
            name: prefill.name || "",
            email: prefill.email || "",
            contact: prefill.contact || "",
            ...prefill,
          },
          handler: async (response) => {
            // 2. Verify payment signature with backend
            try {
              const verifyRes = await verifyRazorpayPayment(
                response.razorpay_order_id,
                response.razorpay_payment_id,
                response.razorpay_signature,
                orderRes.paymentRequestId
              );

              if (verifyRes.success) {
                setLoading(false);
                onSuccess?.({
                  razorpayOrderId: response.razorpay_order_id,
                  razorpayPaymentId: response.razorpay_payment_id,
                  razorpaySignature: response.razorpay_signature,
                  paymentRequestId: orderRes.paymentRequestId,
                  ...verifyRes,
                });
              } else {
                throw new Error("Payment verification failed on server.");
              }
            } catch (verifyErr) {
              setLoading(false);
              setError(verifyErr.message || "Payment verification failed.");
              onError?.(verifyErr);
            }
          },
          modal: {
            ondismiss: () => {
              setLoading(false);
              setError("Payment cancelled by user.");
              onError?.(new Error("Payment cancelled by user."));
            },
          },
        };

        const rzp = new razorpay(options);
        rzp.open();
      } catch {
        setLoading(false);
        setError(err.message || "Failed to start payment.");
        onError?.(err);
      }
    }, [razorpay, amount, resolvedItemId, itemType, receipt, notes, razorpayKeyId, prefill, theme, onSuccess, onError]);

    // Expose imperative handle to parent
    useImperativeHandle(
      ref,
      () => ({
        startPayment,
        loading,
        error,
        isReady: !!razorpay,
      }),
      [startPayment, loading, error, razorpay]
    );

    // Component renders nothing — it's a headless payment trigger
    return null;
  }
);

RazorpayCheckout.displayName = "RazorpayCheckout";

export { RazorpayCheckout };
export default RazorpayCheckout;


