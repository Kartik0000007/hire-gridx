import React, { useState, useEffect, useCallback, useRef } from "react";
import { ArrowLeft, ShieldAlert, IndianRupee, Send, Check } from "lucide-react";
import { motion } from "motion/react";
import { ProfileSkeleton } from "../loading/Skeletons";
import { RazorpayCheckout } from "../payment/RazorpayCheckout";

export function PremiumPurchaseView({
  itemId,
  itemName,
  itemType,
  price,
  durationMonths,
  onBack,
  currentUser,
  plan,
}) {
  const [loading, setLoading] = useState(true);
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [paymentError, setPaymentError] = useState(null);
  const [status, setStatus] = useState("idle"); // idle | success | error

  const razorpayRef = useRef(null);

  // Resolve plan details from props or fallback
  const planPrice = plan?.price ?? price ?? 0;
  const planDurationDays = plan?.duration_days ?? (durationMonths ? durationMonths * 30 : 30);
  const planName = plan?.name ?? itemName ?? "Premium Plan";

  useEffect(() => {
    setLoading(false);
  }, []);

  const handlePaymentSuccess = useCallback(() => {
    setPaymentLoading(false);
    setStatus("success");
    setPaymentError(null);
  }, []);

  const handlePaymentError = useCallback((err) => {
    setPaymentLoading(false);
    setPaymentError(err?.message || "Payment failed. Please try again.");
    setStatus("error");
  }, []);

  const startPayment = useCallback(() => {
    if (!currentUser || !currentUser.id) {
      setPaymentError("Please log in to purchase a plan.");
      return;
    }

    setPaymentLoading(true);
    setPaymentError(null);

    // Trigger Razorpay checkout via ref
    razorpayRef.current?.startPayment();
  }, [currentUser]);

  if (loading) {
    return <ProfileSkeleton />;
  }

  if (status === "success") {
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="max-w-2xl mx-auto text-center py-12"
      >
        <div className="w-20 h-20 bg-emerald-100 dark:bg-emerald-900/40 rounded-full flex items-center justify-center mx-auto mb-6">
          <Check className="w-10 h-10 text-emerald-600 dark:text-emerald-400 ml-1" />
        </div>
        <h2 className="text-3xl font-black text-slate-900 dark:text-white mb-4">
          Payment Successful
        </h2>
        <p className="text-slate-600 dark:text-slate-400 mb-8 max-w-md mx-auto">
          Your payment for <strong className="text-slate-900 dark:text-white">{planName}</strong> has been verified. Premium access has been granted to your account.
        </p>
        <button
          onClick={onBack}
          className="inline-flex items-center justify-center px-6 py-3 border border-slate-200 dark:border-slate-800 rounded-xl text-sm font-bold uppercase tracking-widest text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-900 transition-colors"
        >
          <ArrowLeft className="w-4 h-4 mr-2" /> Back to Dashboard
        </button>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-4xl mx-auto space-y-8"
    >
      <button
        onClick={onBack}
        className="inline-flex items-center px-3 py-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-900 rounded-lg transition-colors"
      >
        <ArrowLeft className="w-4 h-4 mr-2" /> Back
      </button>

      <div className="text-center mb-8">
        <h2 className="text-3xl md:text-4xl font-black tracking-tight text-slate-900 dark:text-white mb-4">
          Unlock Premium Access
        </h2>
        <p className="text-lg text-slate-600 dark:text-slate-400">
          Get complete access to{" "}
          <span className="font-semibold text-emerald-600 dark:text-emerald-400">{planName}</span>
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {/* Order Summary Side */}
        <div className="relative">
          <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-indigo-500/5 rounded-3xl -mx-4 -my-4 sm:mx-0 sm:my-0 lg:-mx-8 lg:-my-8 -z-10 blur-2xl"></div>

          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 shadow-sm h-full">
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-6 flex items-center">
              <ShieldAlert className="w-6 h-6 mr-2 text-emerald-500" />
              Order Summary
            </h3>

            <div className="mb-8">
              <div className="text-4xl font-black text-slate-900 dark:text-white mb-2">
                ₹{planPrice}
              </div>
              <p className="text-sm text-slate-500 uppercase tracking-widest font-mono">
                One-time payment • {planDurationDays} days access
              </p>
            </div>

            <div className="space-y-4">
              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl">
                <p className="text-[10px] font-bold text-slate-500 dark:text-slate-500 uppercase tracking-wider">
                  Plan
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-white mt-1">{planName}</p>
              </div>
              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl">
                <p className="text-[10px] font-bold text-slate-500 dark:text-slate-500 uppercase tracking-wider">
                  Duration
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-white mt-1">
                  {planDurationDays} Days
                </p>
              </div>
              <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl">
                <p className="text-[10px] font-bold text-slate-500 dark:text-slate-500 uppercase tracking-wider">
                  Payment Method
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-2">
                  <IndianRupee className="w-4 h-4 text-emerald-500" /> Razorpay (Card / UPI / Net Banking)
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-500 mt-6 text-center">
              Secure payment processed by Razorpay. Your card details are never stored on our servers.
            </p>
          </div>
        </div>

        {/* Payment Side */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 md:p-8 shadow-sm flex flex-col justify-center">
          <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">
            Secure Checkout
          </h3>
          <p className="text-sm text-slate-500 mb-6">
            Pay securely using Razorpay. You will be redirected to complete the payment.
          </p>

          {paymentError && (
            <div className="mb-6 p-4 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-100 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-sm">
              {paymentError}
            </div>
          )}

          <RazorpayCheckout
            ref={razorpayRef}
            amount={planPrice}
            planId={itemId}
            itemId={itemId}
            itemType={itemType || "plan"}
            notes={{
              userId: currentUser?.id || "",
              userName: currentUser?.name || "",
              userEmail: currentUser?.email || "",
            }}
            theme={{ color: "#14532D" }}
            prefill={{
              name: currentUser?.name || "",
              email: currentUser?.email || "",
            }}
            onSuccess={handlePaymentSuccess}
            onError={handlePaymentError}
          />

          <div className="pt-4">
            <button
              onClick={startPayment}
              disabled={paymentLoading || !currentUser?.id}
              className="w-full flex items-center justify-center space-x-2 bg-slate-900 hover:bg-slate-800 text-white dark:bg-emerald-600 dark:hover:bg-emerald-700 px-6 py-4 rounded-xl font-bold uppercase tracking-widest text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-emerald-500/20"
            >
              {paymentLoading ? (
                <div className="w-5 h-5 rounded-full border-t-2 border-white animate-spin"></div>
              ) : (
                <>
                  <span>Pay ₹{planPrice} via Razorpay</span>
                  <Send className="w-4 h-4 ml-2" />
                </>
              )}
            </button>
            {!currentUser?.id && (
              <p className="mt-3 text-sm text-slate-500 text-center">
                Please log in to complete the purchase.
              </p>
            )}
          </div>
        </div>
      </div>
    </motion.div>
  );
}

