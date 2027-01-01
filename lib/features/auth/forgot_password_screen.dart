import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter_animate/flutter_animate.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../providers/app_providers.dart';
import '../../core/theme/app_colors.dart';
import '../../core/theme/text_styles.dart';
import '../../shared/widgets/app_buttons.dart';
import '../../shared/widgets/app_text_field.dart';

/// FUNC-003: Full OTP-backed password reset flow.
/// Step 1: request a reset code (POST /auth/forgot-password).
/// Step 2: submit code + new password (POST /auth/reset-password).
class ForgotPasswordScreen extends ConsumerStatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  ConsumerState<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends ConsumerState<ForgotPasswordScreen> {
  final _emailController = TextEditingController();
  final _otpController = TextEditingController();
  final _passwordController = TextEditingController();
  final _confirmController = TextEditingController();
  bool _isSent = false;
  bool _isLoading = false;
  String? _error;

  @override
  void dispose() {
    _emailController.dispose();
    _otpController.dispose();
    _passwordController.dispose();
    _confirmController.dispose();
    super.dispose();
  }

  void _sendResetCode() async {
    final email = _emailController.text.trim();
    if (email.isEmpty) {
      setState(() => _error = 'Please enter your email address.');
      return;
    }

    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final success = await ref.read(authRepositoryProvider).sendPasswordReset(email);
      if (mounted) {
        setState(() {
          _isLoading = false;
          _isSent = success;
          if (!success) _error = 'Failed to send reset code. Please try again.';
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _isLoading = false;
          _error = e.toString();
        });
      }
    }
  }

  void _resetPassword() async {
    final email = _emailController.text.trim();
    final otp = _otpController.text.trim();
    final newPassword = _passwordController.text;
    final confirm = _confirmController.text;

    if (otp.length != 6) {
      setState(() => _error = 'Please enter the 6-digit code sent to your email.');
      return;
    }
    if (newPassword.length < 6) {
      setState(() => _error = 'Password must be at least 6 characters.');
      return;
    }
    if (newPassword != confirm) {
      setState(() => _error = 'Passwords do not match.');
      return;
    }

    setState(() {
      _isLoading = true;
      _error = null;
    });
    try {
      final success = await ref.read(authRepositoryProvider).resetPassword(email, otp, newPassword);
      if (!mounted) return;
      if (success) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Password reset successfully. Please sign in.')),
        );
        context.go('/login');
      } else {
        setState(() {
          _isLoading = false;
          _error = 'Failed to reset password. Please try again.';
        });
      }
    } catch (e) {
      if (mounted) {
        setState(() {
          _isLoading = false;
          _error = e.toString();
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(
          icon: const Icon(Icons.arrow_back_ios_rounded, size: 20),
          onPressed: () => context.pop(),
        ),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(_isSent ? 'Enter Reset Code' : 'Forgot Password?', style: AppTextStyles.displayLg)
                  .animate()
                  .fadeIn()
                  .slideY(begin: 0.1, end: 0),
              const SizedBox(height: 8),
              Text(
                _isSent
                    ? 'Enter the 6-digit code sent to your email and choose a new password.'
                    : 'Enter your registered email address to receive a 6-digit password reset code.',
                style: AppTextStyles.bodyMd,
              ).animate().fadeIn(delay: 100.ms),
              const SizedBox(height: 28),
              if (_error != null) ...[
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: AppColors.danger.withOpacity(0.1),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppColors.danger.withOpacity(0.3)),
                  ),
                  child: Text(_error!, style: AppTextStyles.bodySm.copyWith(color: AppColors.danger)),
                ),
                const SizedBox(height: 16),
              ],
              AppTextField(
                label: 'Email Address',
                hintText: 'john@example.com',
                controller: _emailController,
                keyboardType: TextInputType.emailAddress,
                prefixIcon: const Icon(Icons.email_outlined, color: AppColors.textMuted, size: 20),
              ).animate().fadeIn(delay: 150.ms),
              if (_isSent) ...[
                const SizedBox(height: 16),
                AppTextField(
                  label: '6-Digit Reset Code',
                  hintText: '123456',
                  controller: _otpController,
                  keyboardType: TextInputType.number,
                  prefixIcon: const Icon(Icons.pin_outlined, color: AppColors.textMuted, size: 20),
                ),
                const SizedBox(height: 16),
                AppTextField(
                  label: 'New Password',
                  hintText: 'At least 6 characters',
                  controller: _passwordController,
                  isPassword: true,
                  prefixIcon: const Icon(Icons.lock_outline, color: AppColors.textMuted, size: 20),
                ),
                const SizedBox(height: 16),
                AppTextField(
                  label: 'Confirm New Password',
                  hintText: 'Re-enter new password',
                  controller: _confirmController,
                  isPassword: true,
                  prefixIcon: const Icon(Icons.lock_outline, color: AppColors.textMuted, size: 20),
                ),
              ],
              const SizedBox(height: 28),
              PrimaryButton(
                text: _isSent ? 'Reset Password' : 'Send Reset Code',
                isLoading: _isLoading,
                onPressed: _isSent ? _resetPassword : _sendResetCode,
              ).animate().fadeIn(delay: 200.ms),
              const SizedBox(height: 12),
              if (_isSent)
                Center(
                  child: TextButton(
                    onPressed: _isLoading ? null : () => setState(() => _isSent = false),
                    child: const Text('Change email'),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
