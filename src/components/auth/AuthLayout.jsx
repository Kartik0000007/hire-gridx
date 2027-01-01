import React, { useState, useEffect } from "react";
import { api } from "../../lib/api";
import "./auth.css";

/**
 * AuthLayout — Page shell for all 3 auth pages.
 *
 * Provides: dark background, grid pattern, sticky navbar, footer.
 *
 * Props:
 *   variant       {string}     'student' | 'operator'
 *   navRight      {ReactNode}  Optional right slot in the navbar
 *   children      {ReactNode}  Page body (main split content)
 */
export default function AuthLayout({ variant = "student", navRight, children }) {
  const [backendOnline, setBackendOnline] = useState(null); // null = checking

  useEffect(() => {
    let cancelled = false;
    const checkHealth = async () => {
      try {
        const res = await api.get("/health");
        if (!cancelled) setBackendOnline(res && res.status === "ok");
      } catch {
        if (!cancelled) setBackendOnline(false);
      }
    };
    checkHealth();
    const timer = setInterval(checkHealth, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const statusText = backendOnline === null ? "CONNECTING…" : backendOnline ? "SYSTEM ONLINE" : "SYSTEM OFFLINE";
  const statusVariant = backendOnline === null ? "auth-nav-badge--checking" : backendOnline ? "auth-nav-badge--online" : "auth-nav-badge--offline";

  return (
    <div className="auth-page">
      {/* ── Navbar ── */}
      <nav className="auth-nav">
        <img
          src="/dark_logo.png"
          alt="HireGridX"
          className="auth-nav-logo"
        />
        <div className={`auth-nav-badge ${statusVariant}`}>
          {navRight}
          <span className="auth-nav-badge-dot" />
          <span>{statusText}</span>
        </div>
      </nav>

      {/* ── Main body ── */}
      <main
        className={`auth-main ${
          variant === "operator" ? "auth-main--operator" : "auth-main--student"
        }`}
      >
        {children}
      </main>

      {/* ── Footer ── */}
      <footer className="auth-footer">
        <span>© HIREGRIDX · EXAM · LEARN · CONNECT · GROW</span>
        <span className={`auth-footer-status ${statusVariant}`}>
          <span className="auth-footer-dot" />
          {statusText}
        </span>
      </footer>
    </div>
  );
}


