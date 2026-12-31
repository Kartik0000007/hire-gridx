const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const authRepo = require("./auth.repository");
const config = require("../../config");
const { ApiError } = require("../../utils/ApiError");
const { formatUserResponse } = require("../../utils/helpers");
const otpService = require("../../services/otp.service");
const emailService = require("../../services/email.service");

class AuthService {
  generateToken(user) {
    const jwtSecret = config.jwt.secret;
    if (!jwtSecret) {
      throw new ApiError(500, "Server authentication error: JWT_SECRET not configured.");
    }
    return jwt.sign(
      { id: user.id, email: user.email, role: user.role, allowed_platforms: user.allowed_platforms || user.allowedPlatforms || "all", token_version: user.token_version || "v1" },
      jwtSecret,
      { expiresIn: config.jwt.expire }
    );
  }

  async signup({ name, email, password, branch, semester, specialization, branchId }) {
    if (!email || !password || !name) {
      throw new ApiError(400, "Name, email, and password are required.");
    }

    // SEC-001: Public signup is strictly student-only. Privileged roles (admin/content_manager)
    // can only be created by an authenticated admin via POST /api/admin_users.
    const role = "student";

    const emailTrimmed = email.trim().toLowerCase();
    const targetTable = "users";

    const exists = await authRepo.checkExistingEmail(targetTable, emailTrimmed);
    if (exists) {
      throw new ApiError(400, "User with this email already exists.");
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const userId = crypto.randomUUID();

    let user;
    user = await authRepo.createStudent({
      id: userId,
      email: emailTrimmed,
      password: hashedPassword,
      name,
      role,
      branch,
      semester,
      specialization,
      branchId: branchId || null
    });

    const token = this.generateToken(user);
    return {
      message: "Registration successful.",
      token,
      user: formatUserResponse(user)
    };
  }

  async validateAndRegisterDevice(user, deviceId, deviceName, bypassLimit = false) {
    if (!deviceId) return { allowed: true };
    if (bypassLimit) {
      return { allowed: true };
    }

    const maxDevices = user.max_devices !== undefined && user.max_devices !== null ? Number(user.max_devices) : 1;
    let allowedDevices = Array.isArray(user.allowed_devices)
      ? user.allowed_devices
      : typeof user.allowed_devices === "string"
      ? JSON.parse(user.allowed_devices || "[]")
      : [];

    const existingDeviceIndex = allowedDevices.findIndex((d) => d.id === deviceId || d.deviceId === deviceId);

    if (existingDeviceIndex !== -1) {
      allowedDevices[existingDeviceIndex].lastLoginAt = Date.now();
      if (deviceName) allowedDevices[existingDeviceIndex].name = deviceName;

      await authRepo.updateUserDevices(user.id, allowedDevices, deviceId);
      user.allowed_devices = allowedDevices;
      user.device_id = deviceId;
      return { allowed: true };
    }

    // If bypassLimit is true (mobile app), always allow and register without device limitation
    if (bypassLimit || allowedDevices.length < maxDevices) {
      const newDevObj = {
        id: deviceId,
        deviceId: deviceId,
        name: deviceName || (bypassLimit ? "App Session" : "Browser Session"),
        addedAt: Date.now(),
        lastLoginAt: Date.now(),
      };
      allowedDevices.push(newDevObj);

      await authRepo.updateUserDevices(user.id, allowedDevices, deviceId);
      user.allowed_devices = allowedDevices;
      user.device_id = deviceId;
      return { allowed: true };
    }

    const reqId = crypto.randomUUID();
    try {
      await authRepo.createDeviceRequest({
        id: reqId,
        userId: user.id,
        userName: user.name || "Student",
        userEmail: user.email,
        deviceId,
        deviceName: deviceName || "Unknown Device"
      });
    } catch (err) {
      console.error("Device request insert warning:", err.message);
    }

    return {
      allowed: false,
      maxDevices,
      currentCount: allowedDevices.length,
      message: `Login allowed on ${maxDevices} device(s) only. Device limit reached. Please contact Super Admin for multi-device permission.`,
    };
  }

  async login({ email, password, isAdminLogin = false, deviceId, deviceName, isTrustedApp = false, platform, isApp = false }) {
    if (!password || (!isAdminLogin && (!email || email.trim() === ""))) {
      throw new ApiError(400, isAdminLogin ? "Password is required." : "Email and password are required.");
    }

    let user = null;
    const emailTrimmed = email ? email.trim().toLowerCase() : "";

    // SEC-003: No hardcoded master password fallback — all logins require explicit email + bcrypt hash verification.
    // Admin login requires a non-empty email; no blank-email Super Admin backdoor.
    if (!emailTrimmed) {
      throw new ApiError(400, "Email and password are required.");
    }

    let foundUser = null;
    if (isAdminLogin) {
      foundUser = await authRepo.findStaffByEmail(emailTrimmed);
      if (!foundUser) {
        foundUser = await authRepo.findUserByEmail(emailTrimmed);
      }
    } else {
      foundUser = await authRepo.findUserByEmail(emailTrimmed);
      if (!foundUser) {
        foundUser = await authRepo.findStaffByEmail(emailTrimmed);
      }
    }

    if (!foundUser) {
      throw new ApiError(401, "Invalid email or password.");
    }

    if (foundUser.role === "student" && !foundUser.password && foundUser.google_id) {
      throw new ApiError(400, "This account is registered via Google. Please use 'Log in with Google'.");
    }

    if (!foundUser.password) {
      throw new ApiError(401, "Invalid email or password.");
    }

    let isMatch = false;
    if (foundUser.password) {
      isMatch = await bcrypt.compare(password, foundUser.password);
    }

    if (!isMatch) {
      throw new ApiError(401, "Invalid email or password.");
    }

    user = foundUser;

    // Device limitations: enforced for all students; bypass only via strict isTrustedApp
    const bypassDeviceLimit = isTrustedApp === true;
    if (user.role === "student" && !bypassDeviceLimit) {
      const deviceCheck = await this.validateAndRegisterDevice(user, deviceId, deviceName, false);
      if (!deviceCheck.allowed) {
        const err = new ApiError(403, deviceCheck.message);
        err.deviceLimitReached = true;
        err.maxDevices = deviceCheck.maxDevices;
        throw err;
      }
    } else if (user.role === "student" && bypassDeviceLimit) {
      if (deviceId) {
        await this.validateAndRegisterDevice(user, deviceId, deviceName, true);
      }
    }

    const token = this.generateToken(user);
    return {
      message: "Login successful.",
      token,
      user: formatUserResponse(user)
    };
  }

  async getMe(id, role) {
    let targetTable;
    if (role === "student") {
      targetTable = "users";
    } else if (role === "content_manager") {
      targetTable = "content_managers";
    } else {
      targetTable = "admin_users";
    }

    const user = await authRepo.findByIdInTable(targetTable, id);
    if (!user) {
      throw new ApiError(404, "User not found.");
    }
    return formatUserResponse(user);
  }

  async googleLogin({ credential, deviceId, deviceName, isTrustedApp = false, platform, isApp = false }) {
    if (!credential) {
      throw new ApiError(400, "Google credential is required.");
    }

    // SEC-006: Verify Google ID token claims (aud, iss, email_verified) before accepting.
    const googleClientId = process.env.GOOGLE_CLIENT_ID;
    if (!googleClientId) {
      throw new ApiError(500, "Google OAuth is not configured on the server.");
    }

    const googleVerifyRes = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`
    );

    if (!googleVerifyRes.ok) {
      throw new ApiError(401, "Google credential verification failed. Invalid signature.");
    }

    const payload = await googleVerifyRes.json();
    const { sub: googleId, email, name, picture, aud, iss, email_verified } = payload;

    // Validate audience (Client ID)
    if (!aud || aud !== googleClientId) {
      throw new ApiError(401, "Google token audience mismatch. Token issued for a different application.");
    }

    // Validate issuer
    if (!iss || (iss !== "accounts.google.com" && iss !== "https://accounts.google.com")) {
      throw new ApiError(401, "Google token issuer is not valid.");
    }

    // Validate email_verified
    if (email_verified !== true && email_verified !== "true") {
      throw new ApiError(401, "Google account email is not verified.");
    }

    if (!email || !googleId) {
      throw new ApiError(400, "Invalid Google token data.");
    }

    let user = await authRepo.findUserByGoogleIdOrEmail(googleId, email.toLowerCase());

    if (user) {
      if (!user.google_id) {
        await authRepo.linkGoogleAccount(user.id, googleId, picture);
        user.google_id = googleId;
        user.auth_provider = "google";
        user.profile_picture = picture;
      }
    } else {
      const userId = crypto.randomUUID();
      user = await authRepo.createGoogleStudent({
        id: userId,
        email: email.toLowerCase(),
        name: name || "Google User",
        googleId,
        picture
      });
    }

    // Device limitations: Never enforced for the mobile application
    // SEC-007: Only a cryptographically verified trusted app (isTrustedApp, set by platformMiddleware
    // from x-platform: app + valid x-app-key) bypasses device limits. Client-supplied
    // platform/isApp headers are spoofable and must NOT grant bypass.
    const bypassDeviceLimit = isTrustedApp === true;
    if (user.role === "student" && !bypassDeviceLimit) {
      const deviceCheck = await this.validateAndRegisterDevice(user, deviceId, deviceName, false);
      if (!deviceCheck.allowed) {
        const err = new ApiError(403, deviceCheck.message);
        err.deviceLimitReached = true;
        err.maxDevices = deviceCheck.maxDevices;
        throw err;
      }
    } else if (user.role === "student" && bypassDeviceLimit) {
      if (deviceId) {
        await this.validateAndRegisterDevice(user, deviceId, deviceName, true);
      }
    }

    const token = this.generateToken(user);
    return {
      message: "Google login successful.",
      token,
      user: formatUserResponse(user)
    };
  }

  async logout(userId, role) {
    const jwtSecret = config.jwt.secret;
    if (!jwtSecret) {
      throw new ApiError(500, "Server authentication error: JWT_SECRET not configured.");
    }
    // Invalidate the current token by rotating the token version
    // The client should discard the old token and obtain a new one
    // The server marks the current token version as revoked
    await authRepo.incrementTokenVersion(userId);
    return { success: true, message: "Logged out successfully. Token invalidated." };
  }

  async sendOtp(email) {
    if (!email) {
      throw new ApiError(400, "Email is required.");
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      throw new ApiError(400, "Invalid email format.");
    }

    const emailLower = email.trim().toLowerCase();
    const cooldownCheck = await otpService.checkOtpCooldown(emailLower);
    if (!cooldownCheck.allowed) {
      throw new ApiError(429, cooldownCheck.message);
    }

    const otp = otpService.generateOtp();
    await otpService.saveOtp(emailLower, otp);
    await emailService.sendOtpEmail(emailLower, otp, "Verification");

    return { message: "OTP sent successfully." };
  }

  async verifyOtp(email, otp) {
    if (!email || !otp) {
      throw new ApiError(400, "Email and OTP are required.");
    }

    const emailLower = email.trim().toLowerCase();
    // SEC-014: Uniform failure response prevents account enumeration and OTP-state leakage.
    const genericFailure = "Invalid or expired verification code. Please request a new one.";

    if (String(otp).length !== 6 || !/^\d{6}$/.test(String(otp))) {
      throw new ApiError(400, genericFailure);
    }

    const user = await authRepo.findUserByEmail(emailLower);
    if (!user) {
      throw new ApiError(400, genericFailure);
    }

    const verification = await otpService.verifyOtp(emailLower, String(otp));
    if (!verification.success) {
      throw new ApiError(400, genericFailure);
    }

    await authRepo.markEmailVerified(emailLower);
    return { message: "Email verified successfully." };
  }

  // FUNC-003 / SEC-014: Password reset via emailed, hashed, single-use OTP.
  async forgotPassword(email) {
    if (!email) {
      throw new ApiError(400, "Email is required.");
    }
    const emailLower = String(email).trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(emailLower)) {
      throw new ApiError(400, "Invalid email format.");
    }

    // Cooldown is keyed by email regardless of account existence, so it does not leak registration state.
    const cooldownCheck = await otpService.checkOtpCooldown(emailLower);
    if (!cooldownCheck.allowed) {
      throw new ApiError(429, cooldownCheck.message);
    }

    const genericResponse = {
      message: "If an account exists for that email, a password reset code has been sent.",
    };

    const user = await authRepo.findUserByEmail(emailLower);
    if (!user || !user.password) {
      return genericResponse;
    }

    const otp = otpService.generateOtp();
    await otpService.saveOtp(emailLower, otp);
    await emailService.sendOtpEmail(emailLower, otp, "Password Reset");
    return genericResponse;
  }

  async resetPassword(email, otp, newPassword) {
    if (!email || !otp || !newPassword) {
      throw new ApiError(400, "Email, OTP and new password are required.");
    }
    if (String(newPassword).length < 6) {
      throw new ApiError(400, "Password must be at least 6 characters.");
    }

    const emailLower = String(email).trim().toLowerCase();
    const invalidCode = "Invalid or expired reset code. Please request a new one.";

    if (!/^\d{6}$/.test(String(otp))) {
      throw new ApiError(400, invalidCode);
    }

    const user = await authRepo.findUserByEmail(emailLower);
    if (!user) {
      throw new ApiError(400, invalidCode);
    }

    const verification = await otpService.verifyOtp(emailLower, String(otp));
    if (!verification.success) {
      throw new ApiError(400, invalidCode);
    }

    const hashedPassword = await bcrypt.hash(String(newPassword), 10);
    await authRepo.updatePassword(emailLower, hashedPassword);
    return { message: "Password reset successfully. Please sign in with your new password." };
  }
}

module.exports = new AuthService();
