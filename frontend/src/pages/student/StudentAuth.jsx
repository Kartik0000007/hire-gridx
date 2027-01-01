import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Mail,
  Lock,
  User,
  CheckCircle,
  ArrowRight,
  KeyRound,
} from "lucide-react";
import { api, getDeviceId, getDeviceName } from "../../lib/api";
import { signupSchema, loginSchema } from "../../lib/schemas/auth";
import AuthLayout from "../../components/auth/AuthLayout";
import AuthCard from "../../components/auth/AuthCard";
import AuthInput from "../../components/auth/AuthInput";
import PasswordInput from "../../components/auth/PasswordInput";

/* ─────────────────────────────────────────────────────────────
   StudentAuth
   Student Login, Sign-Up and Forgot/Reset Password (FUNC-003/004).
   The legacy 2FA OTP login flow was removed because /auth/login
   authenticates directly and /auth/login/* endpoints no longer exist.
───────────────────────────────────────────────────────────── */
const FALLBACK_BRANCHES = [
  { id: "", name: "Mechanical Engineering" },
  { id: "", name: "Electrical Engineering" },
  { id: "", name: "Civil Engineering" },
  { id: "", name: "Chemical Engineering" },
  { id: "", name: "Computer Engineering/IT" },
  { id: "", name: "Electronics & Communication" },
  { id: "", name: "Instrumentation & Control" },
];

export default function StudentAuth() {
  const navigate = useNavigate();

  // mode: "login" | "signup" | "forgot"
  const [mode, setMode] = useState("login");
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    branch: "",
    branchId: "",
    semester: "1",
  });

  // Forgot / Reset password state
  const [resetSent, setResetSent] = useState(false);
  const [resetData, setResetData] = useState({ otp: "", newPassword: "", confirmPassword: "" });

  // Active branches fetched from public endpoint (FUNC-004 / UX-003)
  const [branches, setBranches] = useState(FALLBACK_BRANCHES);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await api.get("/branches/active");
        const list = Array.isArray(res?.branches) ? res.branches : [];
        if (!cancelled && list.length > 0) {
          setBranches(list);
        }
      } catch {
        // Keep fallback static list when the endpoint is unavailable
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Auto-redirect if already logged in as student
  useEffect(() => {
    const token = localStorage.getItem("token");
    const userStr = localStorage.getItem("user");
    if (token && userStr) {
      try {
        const user = JSON.parse(userStr);
        if (user && user.role === "student") {
          navigate("/student-dashboard", { replace: true });
        }
      } catch {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
      }
    }
  }, [navigate]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError("");
    setSuccessMessage("");
    setResetSent(false);
    setResetData({ otp: "", newPassword: "", confirmPassword: "" });
    setFormData({
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
      branch: "",
      branchId: "",
      semester: "1",
    });
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    if (name === "branch") {
      const selected = branches.find((b) => b.name === value);
      setFormData((prev) => ({ ...prev, branch: value, branchId: selected?.id || "" }));
      return;
    }
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setSuccessMessage("");

    try {
      const isSignUp = mode === "signup";

      if (isSignUp) {
        const result = signupSchema.safeParse({
          name: formData.name,
          email: formData.email,
          password: formData.password,
          branch: formData.branch,
          branchId: formData.branchId,
          semester: formData.semester,
        });

        if (!result.success) {
          setError(result.error.errors[0].message);
          return;
        }

        const res = await api.post("/auth/signup", {
          name: result.data.name,
          email: result.data.email,
          password: result.data.password,
          branch: result.data.branch,
          branchId: result.data.branchId,
          semester: result.data.semester,
          role: "student",
        });

        localStorage.setItem("token", res.token);
        localStorage.setItem("user", JSON.stringify(res.user));
        navigate("/student-dashboard", { state: { user: res.user } });
      } else {
        const result = loginSchema.safeParse({
          email: formData.email,
          password: formData.password,
        });

        if (!result.success) {
          setError(result.error.errors[0].message);
          return;
        }

        const res = await api.post("/auth/login", {
          email: result.data.email,
          password: result.data.password,
          isAdminLogin: false,
          deviceId: getDeviceId(),
          deviceName: getDeviceName(),
        });

        localStorage.setItem("token", res.token);
        localStorage.setItem("user", JSON.stringify(res.user));
        navigate("/student-dashboard", { state: { user: res.user } });
      }
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  // FUNC-003: Request password reset OTP
  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    if (!formData.email) {
      setError("Please enter your registered email address.");
      return;
    }
    setLoading(true);
    setError("");
    setSuccessMessage("");
    try {
      const res = await api.post("/auth/forgot-password", { email: formData.email.trim() });
      setResetSent(true);
      setSuccessMessage(res.message || "Password reset code sent to your email.");
    } catch (err) {
      setError(err.message || "Failed to send reset code.");
    } finally {
      setLoading(false);
    }
  };

  // FUNC-003: Verify OTP + set new password
  const handleResetSubmit = async (e) => {
    e.preventDefault();
    if (!resetData.otp || resetData.otp.length !== 6) {
      setError("Please enter the 6-digit reset code.");
      return;
    }
    if (!resetData.newPassword || resetData.newPassword.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (resetData.newPassword !== resetData.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await api.post("/auth/reset-password", {
        email: formData.email.trim(),
        otp: resetData.otp,
        newPassword: resetData.newPassword,
      });
      switchMode("login");
      setSuccessMessage("Password reset successfully. Please sign in with your new password.");
    } catch (err) {
      setError(err.message || "Failed to reset password.");
    } finally {
      setLoading(false);
    }
  };

  const isSignUp = mode === "signup";

  return (
    <AuthLayout>
      <AuthCard>
        <h1 className="auth-card-heading">
          {mode === "forgot" ? "Reset Password" : isSignUp ? "Create Student Account" : "Student Sign In"}
        </h1>
        <p className="auth-card-sub">
          {mode === "forgot"
            ? "Enter your email to receive a 6-digit reset code."
            : isSignUp
              ? "Fill in your details to get started."
              : "Welcome back! Please sign in to continue."}
        </p>

        {error && (
          <div className="auth-alert auth-alert--error" role="alert">
            {error}
          </div>
        )}
        {successMessage && (
          <div className="auth-alert auth-alert--success" role="status">
            <CheckCircle size={15} strokeWidth={2.5} style={{ flexShrink: 0, marginTop: 1 }} />
            {successMessage}
          </div>
        )}

        {mode === "forgot" ? (
          <form
            onSubmit={resetSent ? handleResetSubmit : handleForgotSubmit}
            style={{ display: "flex", flexDirection: "column", gap: "18px", marginTop: "18px" }}
            noValidate
          >
            <AuthInput
              label="Email Address"
              icon={<Mail size={16} strokeWidth={2} />}
              type="email"
              name="email"
              required
              autoComplete="email"
              placeholder="Enter your registered email"
              value={formData.email}
              onChange={handleInputChange}
            />

            {resetSent && (
              <>
                <AuthInput
                  label="6-Digit Reset Code"
                  icon={<KeyRound size={16} strokeWidth={2} />}
                  type="text"
                  name="otp"
                  required
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Enter code from email"
                  value={resetData.otp}
                  onChange={(e) =>
                    setResetData((prev) => ({ ...prev, otp: e.target.value.replace(/\D/g, "").slice(0, 6) }))
                  }
                />
                <PasswordInput
                  label="New Password"
                  icon={<Lock size={16} strokeWidth={2} />}
                  name="newPassword"
                  required
                  autoComplete="new-password"
                  placeholder="Enter a new password"
                  value={resetData.newPassword}
                  onChange={(e) => setResetData((prev) => ({ ...prev, newPassword: e.target.value }))}
                />
                <PasswordInput
                  label="Confirm New Password"
                  icon={<Lock size={16} strokeWidth={2} />}
                  name="confirmPassword"
                  required
                  autoComplete="new-password"
                  placeholder="Confirm new password"
                  value={resetData.confirmPassword}
                  onChange={(e) => setResetData((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                />
              </>
            )}

            <button type="submit" disabled={loading} className="auth-btn auth-btn--student" style={{ marginTop: "4px" }}>
              {loading ? (
                <>
                  <span className="auth-spinner" />
                  Processing...
                </>
              ) : (
                <>
                  {resetSent ? "Reset Password" : "Send Reset Code"}
                  <ArrowRight size={16} strokeWidth={2.5} className="auth-btn-arrow" />
                </>
              )}
            </button>

            <button
              type="button"
              className="auth-switch-link"
              style={{ background: "none", border: "none", cursor: "pointer" }}
              onClick={() => switchMode("login")}
            >
              Back to Sign In
            </button>
          </form>
        ) : (
          <>
            <form
              onSubmit={handleSubmit}
              style={{ display: "flex", flexDirection: "column", gap: "18px", marginTop: error || successMessage ? "18px" : "0" }}
              noValidate
            >
              {isSignUp && (
                <>
                  <AuthInput
                    label="Full Name"
                    icon={<User size={16} strokeWidth={2} />}
                    type="text"
                    name="name"
                    required
                    autoComplete="name"
                    placeholder="Enter your full name"
                    value={formData.name}
                    onChange={handleInputChange}
                  />

                  <div className="auth-field">
                    <label className="auth-label">Academic Branch</label>
                    <select
                      name="branch"
                      value={formData.branch}
                      onChange={handleInputChange}
                      required
                      className="auth-select"
                    >
                      <option value="">Select Branch...</option>
                      {branches.map((b) => (
                        <option key={b.id || b.name} value={b.name}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="auth-field">
                    <label className="auth-label">Semester</label>
                    <select
                      name="semester"
                      value={formData.semester}
                      onChange={handleInputChange}
                      className="auth-select"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                        <option key={s} value={s.toString()}>
                          Semester {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <AuthInput
                label="Email Address"
                icon={<Mail size={16} strokeWidth={2} />}
                type="email"
                name="email"
                required
                autoComplete="email"
                placeholder="Enter your email"
                value={formData.email}
                onChange={handleInputChange}
              />

              <PasswordInput
                label="Password"
                icon={<Lock size={16} strokeWidth={2} />}
                name="password"
                required
                autoComplete={isSignUp ? "new-password" : "current-password"}
                placeholder={isSignUp ? "Create a password" : "Enter your password"}
                value={formData.password}
                onChange={handleInputChange}
              />

              {isSignUp && (
                <PasswordInput
                  label="Confirm Password"
                  icon={<Lock size={16} strokeWidth={2} />}
                  name="confirmPassword"
                  required
                  autoComplete="new-password"
                  placeholder="Confirm your password"
                  value={formData.confirmPassword}
                  onChange={handleInputChange}
                />
              )}

              {!isSignUp && (
                <div className="auth-forgot">
                  <button
                    type="button"
                    className="auth-forgot-link"
                    style={{ background: "none", border: "none", cursor: "pointer", padding: 0 }}
                    onClick={() => switchMode("forgot")}
                  >
                    Forgot Password?
                  </button>
                </div>
              )}

              <button type="submit" disabled={loading} className="auth-btn auth-btn--student" style={{ marginTop: "4px" }}>
                {loading ? (
                  <>
                    <span className="auth-spinner" />
                    Processing...
                  </>
                ) : (
                  <>
                    {isSignUp ? "Create Account" : "Sign In"}
                    <ArrowRight size={16} strokeWidth={2.5} className="auth-btn-arrow" />
                  </>
                )}
              </button>
            </form>

            <div style={{ marginTop: "24px" }}>
              <div className="auth-divider" style={{ marginBottom: "20px" }} />
              <p className="auth-switch">
                {isSignUp ? (
                  <>
                    Already have an account?{" "}
                    <button type="button" className="auth-switch-link" onClick={() => switchMode("login")}>
                      Sign In
                    </button>
                  </>
                ) : (
                  <>
                    New here?{" "}
                    <button type="button" className="auth-switch-link" onClick={() => switchMode("signup")}>
                      Create your account
                    </button>
                  </>
                )}
              </p>
            </div>
          </>
        )}
      </AuthCard>
    </AuthLayout>
  );
}


