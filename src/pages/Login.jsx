import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { apiErrorMessage } from "../api/client";
import * as authApi from "../api/auth";
import { sanitizeOtp, validatePasswordReset } from "../utils/passwordReset";
import {
  GraduationCap,
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowLeft,
} from "lucide-react";

const ROLE_HOME = {
  parent: "/parent/home",
  teacher: "/teacher/dashboard",
  admin: "/admin/dashboard",
  subadmin: "/admin/dashboard",
  pilot: "/pilot/current-status",
  master: "/master/schools",
  submaster: "/master/schools",
  staff: "/staff/broadcast",
};

export default function Login() {
  const [step, setStep] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittingOtp, setSubmittingOtp] = useState(false);
  const [identifier, setIdentifier] = useState("");
  const [otp, setOtp] = useState(Array(6).fill(""));
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetMessage, setResetMessage] = useState("");
  const [resetSubmitting, setResetSubmitting] = useState(false);
  const recoveryOperation = useRef(0);
  const { login } = useAuth();
  const navigate = useNavigate();

  // ---- Login ----
  function openForgotPassword() {
    setError(null);
    setStep("forgot");
  }
  function backToLogin() {
    recoveryOperation.current += 1;
    setSubmittingOtp(false);
    setResetSubmitting(false);
    setError(null);
    setStep("login");
  }
  async function handleLogin(e) {
    e.preventDefault();
    setError(null);
    if (!username.trim() || !password) {
      setError("Please enter your username and password.");
      return;
    }
    setSubmitting(true);
    try {
      const user = await login(username.trim(), password);
      navigate(ROLE_HOME[user.role] || "/login");
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  // ---- Forgot password (identifier) ----
  async function handleContinue(e) {
    e.preventDefault();
    setError(null);
    setResetMessage("");
    if (!identifier.trim()) {
      setError("Please enter your username or email address.");
      return;
    }
    const operation = ++recoveryOperation.current;
    const normalizedIdentifier = identifier.trim();
    setSubmittingOtp(true);
    try {
      const result = await authApi.checkForgotPasswordIdentifier(normalizedIdentifier);
      if (operation !== recoveryOperation.current) return;
      setIdentifier(result.identifier || normalizedIdentifier);
      setResetMessage(
        "An OTP has been sent to the email on file. Enter it below to set a new password."
      );
      setStep("otp");
    } catch {
      if (operation !== recoveryOperation.current) return;
      setIdentifier(normalizedIdentifier);
      // Never reveal whether the identifier exists.
      setResetMessage(
        "If an account exists for this username or email, a 6-digit OTP has been sent to the email on file."
      );
      setStep("otp");
    } finally {
      if (operation === recoveryOperation.current) setSubmittingOtp(false);
    }
  }

  // ---- OTP + reset password ----
  async function handleResetPassword(e) {
    e.preventDefault();
    setError(null);
    const validationError = validatePasswordReset(otp.join(""), newPassword, confirmPassword);
    if (validationError) {
      setError(validationError);
      return;
    }
    const operation = recoveryOperation.current;
    setResetSubmitting(true);
    try {
      const result = await authApi.resetForgotPassword(identifier, otp.join(""), newPassword);
      if (operation !== recoveryOperation.current) return;
      setResetMessage(result.message || "Your password has been reset successfully.");
      setStep("success");
    } catch (err) {
      if (operation !== recoveryOperation.current) return;
      setError(apiErrorMessage(err));
    } finally {
      if (operation === recoveryOperation.current) setResetSubmitting(false);
    }
  }

  function resendOtp() {
    const operation = recoveryOperation.current;
    setError(null);
    setResetMessage("");
    setSubmittingOtp(true);
    authApi
      .checkForgotPasswordIdentifier(identifier.trim())
      .then(() => {
        if (operation !== recoveryOperation.current) return;
        setResetMessage("A new OTP has been sent to the email on file.");
      })
      .catch(() => {
        if (operation !== recoveryOperation.current) return;
        setResetMessage("A new OTP has been sent to the email on file, if an account exists.");
      })
      .finally(() => {
        if (operation === recoveryOperation.current) setSubmittingOtp(false);
      });
  }

  function backToSignIn() {
    backToLogin();
    setIdentifier("");
    setOtp(Array(6).fill(""));
    setNewPassword("");
    setConfirmPassword("");
  }

  // ---- Render helpers ----
  const fieldError = error;

  return (
    <div className="auth-root">
      <main className="auth-main">
        {/* ================= Screen 1: Login ================= */}
        {step === "login" && (
          <section className="auth-card">
            <div className="auth-brand">
              <GraduationCap className="brand-icon" />
              <span className="brand-name">Schoolers</span>
            </div>
            <h2 className="login-title">Schoolers Sign In</h2>
            <p className="login-subtitle">
              Parent &middot; Teacher &middot; School Admin &middot; Staff &middot; Pilot &middot; Master Admin
            </p>
            {error && (
              <div className="auth-banner auth-banner-error" role="alert">
                <AlertCircle size={16} className="banner-icon" aria-hidden="true" />
                {fieldError}
              </div>
            )}
            <form onSubmit={handleLogin} className="auth-form">
              <div className="field">
                <label className="field-label" htmlFor="login-username">Username</label>
                <div className="field-input-wrap">
                  <User size={16} className="field-icon" aria-hidden="true" />
                  <input
                    id="login-username"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. admin1"
                    disabled={submitting}
                  />
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="login-password">Password</label>
                <div className="field-input-wrap">
                  <Lock size={16} className="field-icon" aria-hidden="true" />
                  <input
                    id="login-password"
                    autoComplete="current-password"
                    type={passwordVisible ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    className="field-toggle"
                    onClick={() => setPasswordVisible(!passwordVisible)}
                    aria-label={passwordVisible ? "Hide password" : "Show password"}
                    disabled={submitting}
                  >
                    {passwordVisible ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
              <div className="field field-remember">
                <a href="#" className="forgot-link" onClick={(e) => { e.preventDefault(); openForgotPassword(); }}>
                  Forgot password?
                </a>
              </div>
              <button
                type="submit"
                className="btn-primary block"
                disabled={submitting}
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="spinner" /> Signing in…
                  </>
                ) : (
                  "Log In"
                )}
              </button>
            </form>
          </section>
        )}

        {/* ================= Screen 2: Forgot Password (identifier) ================= */}
        {step === "forgot" && (
          <section className="auth-card">
            <button
              type="button"
              className="auth-back"
              onClick={backToLogin}
              aria-label="Back to sign in"
            >
              <ArrowLeft size={16} /> Back to sign in
            </button>
            <div className="auth-brand">
              <GraduationCap className="brand-icon" />
              <span className="brand-name">Schoolers</span>
            </div>
            <h1 className="auth-title">Reset Password</h1>
            <p className="auth-subtitle">
              Use the username or email address linked to your active Schoolers account.
            </p>
            {fieldError && (
              <div className="auth-banner auth-banner-error" role="alert">
                <AlertCircle size={16} className="banner-icon" aria-hidden="true" />
                {fieldError}
              </div>
            )}
            <form onSubmit={handleContinue} className="auth-form">
              <div className="field">
                <label className="field-label" htmlFor="recovery-identifier">Username or email address</label>
                <div className="field-input-wrap">
                  <Mail size={16} className="field-icon" aria-hidden="true" />
                  <input
                    id="recovery-identifier"
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. teacher1 or you@example.com"
                    disabled={submittingOtp}
                  />
                </div>
              </div>
              <button
                type="submit"
                className="btn-primary block"
                disabled={submittingOtp}
              >
                {submittingOtp ? <span>Sending OTP…</span> : <span>Continue</span>}
              </button>
              <button type="button" className="auth-secondary-link" onClick={backToLogin}>
                Back to sign in
              </button>
            </form>
          </section>
        )}

        {/* ================= Screen 3: OTP + Reset Password ================= */}
        {step === "otp" && (
          <section className="auth-card">
            <button
              type="button"
              className="auth-back"
              onClick={backToLogin}
              aria-label="Back to sign in"
            >
              <ArrowLeft size={16} /> Back to sign in
            </button>
            <div className="auth-brand">
              <GraduationCap className="brand-icon" />
              <span className="brand-name">Schoolers</span>
            </div>
            <h1 className="auth-title">Reset Password</h1>
            <p className="auth-subtitle">
              Use the username or email address linked to your active Schoolers account.
            </p>
            <div className="otp-sent">
              <Mail size={18} className="otp-icon" aria-hidden="true" />
              <span>{resetMessage || "An OTP has been sent to the email on file."}</span>
            </div>
            {identifier && (
              <div className="otp-user">
                <User size={15} className="otp-user-icon" aria-hidden="true" />
                <span>{identifier}</span>
              </div>
            )}
            {fieldError && (
              <div className="auth-banner auth-banner-error" role="alert">
                <AlertCircle size={16} className="banner-icon" aria-hidden="true" />
                {fieldError}
              </div>
            )}
            <form onSubmit={handleResetPassword} className="auth-form">
              <div className="field otp-field">
                <label className="field-label">OTP</label>
                <div className="otp-inputs" role="region" aria-label="One-time password">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <input
                      key={i}
                      aria-label={`OTP digit ${i + 1}`}
                      type="text"
                      inputMode="numeric"
                      maxLength="1"
                      autoComplete="one-time-code"
                      value={otp[i] ?? ""}
                      onChange={(e) => {
                        const v = sanitizeOtp(e.target.value).slice(0, 1);
                        setOtp((prev) => prev.map((digit, index) => index === i ? v : digit));
                        if (v && i < 5) e.target.nextElementSibling?.focus();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Backspace" && !e.target.value && i > 0) {
                          e.target.previousElementSibling?.focus();
                        }
                      }}
                      onPaste={(e) => {
                        e.preventDefault();
                        const paste = (e.clipboardData?.getData("text") ?? "").replace(/[^0-9]/g, "").slice(0, 6);
                        setOtp(Array.from({ length: 6 }, (_, index) => paste[index] || ""));
                      }}
                      disabled={resetSubmitting}
                    />
                  ))}
                </div>
                <p className="login-hint">
                  Didn't get the OTP?
                  <button type="button" className="otp-resend" onClick={resendOtp} disabled={submittingOtp}>
                    {submittingOtp ? "Sending…" : "Resend OTP"}
                  </button>
                </p>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="recovery-password">New password</label>
                <div className="field-input-wrap">
                  <Lock size={16} className="field-icon" aria-hidden="true" />
                  <input
                    id="recovery-password"
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    disabled={resetSubmitting}
                  />
                </div>
              </div>
              <div className="field">
                <label className="field-label" htmlFor="recovery-confirm-password">Confirm new password</label>
                <div className="field-input-wrap">
                  <Lock size={16} className="field-icon" aria-hidden="true" />
                  <input
                    id="recovery-confirm-password"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    disabled={resetSubmitting}
                  />
                </div>
              </div>
              <div className="password-policy">
                <CheckCircle2 size={14} className="policy-icon" aria-hidden="true" />
                Minimum 8 characters
              </div>
              <div className="password-policy">
                <CheckCircle2 size={14} className="policy-icon" aria-hidden="true" />
                Include a letter and a number
              </div>
              <div className="password-policy">
                <CheckCircle2 size={14} className="policy-icon" aria-hidden="true" />
                New password must be different from current password
              </div>
              <button
                type="submit"
                className="btn-primary block"
                disabled={resetSubmitting}
              >
                {resetSubmitting ? <span>Updating…</span> : <span>Update Password</span>}
              </button>
              <button type="button" className="auth-secondary-link" onClick={backToLogin}>
                Back to sign in
              </button>
            </form>
          </section>
        )}

        {/* ================= Screen 4: Success ================= */}
        {step === "success" && (
          <section className="auth-card auth-card-success">
            <div className="auth-brand">
              <GraduationCap className="brand-icon" />
              <span className="brand-name">Schoolers</span>
            </div>
            <div className="success-check">
              <CheckCircle2 size={48} className="success-icon" />
            </div>
            <h1 className="auth-title">Password Updated</h1>
            <p className="auth-subtitle">
              Your password has been reset successfully. You can now sign in with your new password.
            </p>
            <button type="button" className="btn-primary block" onClick={backToSignIn}>
              Back to Sign In
            </button>
          </section>
        )}
      </main>
    </div>
  );
}