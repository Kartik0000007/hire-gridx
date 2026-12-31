import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:razorpay_flutter/razorpay_flutter.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/text_styles.dart';
import '../../shared/widgets/app_buttons.dart';
import '../../shared/widgets/app_text_field.dart';
import '../../shared/widgets/utility_widgets.dart';
import '../../providers/app_providers.dart';

class PaymentMethodScreen extends ConsumerStatefulWidget {
  final String planId;

  const PaymentMethodScreen({super.key, required this.planId});

  @override
  ConsumerState<PaymentMethodScreen> createState() => _PaymentMethodScreenState();
}

class _PaymentMethodScreenState extends ConsumerState<PaymentMethodScreen> {
  late Razorpay _razorpay;
  bool _isLoading = false;
  String? _orderId;
  String? _razorpayKey;
  int _amountInPaise = 0;
  String? _paymentRequestId;
  String _planName = 'Premium Plan';

  @override
  void initState() {
    super.initState();
    _razorpay = Razorpay();
    _razorpay.on(Razorpay.EVENT_PAYMENT_SUCCESS, _handlePaymentSuccess);
    _razorpay.on(Razorpay.EVENT_PAYMENT_ERROR, _handlePaymentError);
    _razorpay.on(Razorpay.EVENT_EXTERNAL_WALLET, _handleExternalWallet);
    _loadPlanAndCreateOrder();
  }

  @override
  void dispose() {
    _razorpay.clear();
    super.dispose();
  }

  Future<void> _loadPlanAndCreateOrder() async {
    setState(() => _isLoading = true);
    try {
      // 1. Create Razorpay order via backend (amount derived server-side from plans table)
      final orderResult = await ref
          .read(planRepositoryProvider)
          .createRazorpayOrder(planId: widget.planId);

      if (orderResult['success'] == true) {
        setState(() {
          _orderId = orderResult['orderId'];
          _razorpayKey = orderResult['key'];
          _amountInPaise = orderResult['amount'] ?? 0;
          _paymentRequestId = orderResult['paymentRequestId'];
          _planName = orderResult['planName'] ?? 'Premium Plan';
        });
      } else {
        throw Exception(orderResult['error'] ?? 'Failed to create payment order');
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Error: $e', style: AppTextStyles.bodySm),
            backgroundColor: AppColors.danger,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  void _openRazorpayCheckout() {
    if (_razorpayKey == null || _orderId == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Payment order not ready. Please try again.'),
          backgroundColor: AppColors.danger,
        ),
      );
      return;
    }

    final options = {
      'key': _razorpayKey,
      'amount': _amountInPaise, // in paise (₹1 = 100 paise)
      'currency': 'INR',
      'name': 'HireGridX',
      'description': 'Premium Access - $_planName',
      'order_id': _orderId,
      'prefill': {
        'name': '',
        'email': '',
        'contact': '',
      },
      'theme': {'color': '#14532D'},
    };

    try {
      _razorpay.open(options);
    } catch (e) {
      setState(() => _isLoading = false);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Error opening payment: $e', style: AppTextStyles.bodySm),
          backgroundColor: AppColors.danger,
        ),
      );
    }
  }

  void _handlePaymentSuccess(PaymentSuccessResponse response) async {
    setState(() => _isLoading = true);
    try {
      // 2. Verify payment signature with backend
      final verifyResult = await ref.read(planRepositoryProvider).verifyRazorpayPayment(
        razorpayOrderId: response.orderId!,
        razorpayPaymentId: response.paymentId!,
        razorpaySignature: response.signature!,
        paymentRequestId: _paymentRequestId ?? '',
      );

      if (verifyResult['success'] == true) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Payment successful! Premium access granted.'),
              backgroundColor: AppColors.primaryGreen,
            ),
          );
          context.push('/plans/status?planId=${widget.planId}&status=success');
        }
      } else {
        throw Exception(verifyResult['error'] ?? 'Payment verification failed');
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Verification failed: $e', style: AppTextStyles.bodySm),
            backgroundColor: AppColors.danger,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  void _handlePaymentError(PaymentFailureResponse response) {
    setState(() => _isLoading = false);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('Payment failed: ${response.message ?? "Unknown error"}', style: AppTextStyles.bodySm),
        backgroundColor: AppColors.danger,
      ),
    );
  }

  void _handleExternalWallet(ExternalWalletResponse response) {
    setState(() => _isLoading = false);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text('External wallet: ${response.walletName}', style: AppTextStyles.bodySm),
        backgroundColor: AppColors.warning,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final amountInRupees = (_amountInPaise / 100).toStringAsFixed(0);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Secure Payment'),
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios_rounded, size: 20),
          onPressed: () => context.pop(),
        ),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Order Summary
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: context.cardColor,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: context.borderColor),
                ),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('$_planName', style: AppTextStyles.h3),
                        const SizedBox(height: 2),
                        Text('One-time payment • Secure checkout via Razorpay',
                            style: AppTextStyles.bodySm.copyWith(color: context.textSecondary)),
                      ],
                    ),
                    Text('₹$amountInRupees', style: AppTextStyles.h2.copyWith(color: AppColors.primaryGreen, fontWeight: FontWeight.w800)),
                  ],
                ),
              ).animate().fadeIn(duration: 400.ms),
              const SizedBox(height: 20),

              // Payment Button
              Center(
                child: PrimaryButton(
                  text: _isLoading ? 'Creating order...' : 'Pay ₹$amountInRupees via Razorpay',
                  isLoading: _isLoading,
                  onPressed: _isLoading ? null : _openRazorpayCheckout,
                ),
              ),
              const SizedBox(height: 24),

              // Info Card
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: context.cardColorElevated,
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: context.borderColor),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Payment Methods', style: AppTextStyles.h3),
                    const SizedBox(height: 12),
                    _buildMethodRow(Icons.credit_card, 'Credit / Debit Card', 'Visa, MasterCard, RuPay'),
                    _buildMethodRow(Icons.qr_code_2_rounded, 'UPI', 'Google Pay, PhonePe, Paytm, BHIM'),
                    _buildMethodRow(Icons.account_balance_rounded, 'Net Banking', 'All Major Indian Banks'),
                    const SizedBox(height: 16),
                    Text(
                      'Your payment is processed securely by Razorpay. Card details are never stored on our servers.',
                      style: AppTextStyles.bodySm.copyWith(color: context.textSecondary),
                    ),
                  ],
                ),
              ).animate().fadeIn(duration: 600.ms),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildMethodRow(IconData icon, String title, String subtitle) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        children: [
          Container(
            padding: const EdgeInsets.all(10),
            decoration: BoxDecoration(
              color: AppColors.primaryGreen.withOpacity(0.1),
              borderRadius: BorderRadius.circular(12),
            ),
            child: Icon(icon, color: AppColors.primaryGreen, size: 24),
          ),
          const SizedBox(width: 16),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title, style: AppTextStyles.bodyMd.copyWith(fontWeight: FontWeight.w600)),
                Text(subtitle, style: AppTextStyles.bodySm.copyWith(color: context.textSecondary)),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
