import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { sanitizeOtp, validatePasswordReset } from "../src/utils/passwordReset.js";

const root = path.resolve(".");

function source(file) {
  return fs.readFileSync(path.join(root, file), "utf8");
}

test("sanitizeOtp keeps only digits and caps at six", () => {
  assert.equal(sanitizeOtp("123456"), "123456");
  assert.equal(sanitizeOtp("12ab34"), "1234");
  assert.equal(sanitizeOtp("123 456!"), "123456");
  assert.equal(sanitizeOtp("1234567890"), "123456");
  assert.equal(sanitizeOtp(""), "");
  assert.equal(sanitizeOtp(null), "");
  assert.equal(sanitizeOtp(undefined), "");
});

test("validatePasswordReset accepts a valid OTP + matching, 8-72 char password", () => {
  assert.equal(validatePasswordReset("123456", "newpass123", "newpass123"), null);
  assert.equal(validatePasswordReset("000000", "asecurenewpassword", "asecurenewpassword"), null);
});

test("validatePasswordReset rejects malformed OTPs", () => {
  assert.equal(validatePasswordReset("", "newpass123", "newpass123"), "Enter the 6-digit OTP sent to your email.");
  assert.equal(validatePasswordReset("123", "newpass123", "newpass123"), "Enter the 6-digit OTP sent to your email.");
  assert.equal(validatePasswordReset("12345a", "newpass123", "newpass123"), "Enter the 6-digit OTP sent to your email.");
  assert.equal(validatePasswordReset("1234567", "newpass123", "newpass123"), "Enter the 6-digit OTP sent to your email.");
});

test("validatePasswordReset rejects too-short, too-long, and mismatched passwords", () => {
  assert.equal(validatePasswordReset("123456", "short", "short"), "Password must be 8–72 characters.");
  assert.equal(validatePasswordReset("123456", "x".repeat(73), "x".repeat(73)), "Password must be 8–72 characters.");
  assert.equal(validatePasswordReset("123456", "newpass123", "different"), "Passwords do not match.");
});

test("Login uses the reset validators and no longer calls a separate verify step", () => {
  const login = source("src/pages/Login.jsx");
  assert.match(login, /sanitizeOtp/);
  assert.match(login, /validatePasswordReset/);
  assert.match(login, /checkForgotPasswordIdentifier\(/);
  assert.match(login, /resetForgotPassword/);
  assert.doesNotMatch(login, /verifyForgotPasswordIdentifier/);
  assert.doesNotMatch(login, /forgot-password\/verify/);
});

test("resetForgotPassword posts the identifier, otp and new_password to the reset endpoint", () => {
  const auth = source("src/api/auth.js");
  assert.match(auth, /\/auth\/forgot-password\/reset/);
  assert.match(auth, /new_password: newPassword/);
  assert.match(auth, /otp,/);
  assert.doesNotMatch(auth, /forgot-password\/verify/);
});
test("login card establishes readable dark text on its light surface", () => {
  // The page background is dark navy with near-white body text; without an
  // explicit card color the heading inherits it and vanishes on the card.
  const login = source("src/pages/Login.jsx");
  const css = source("src/styles/global.css");
  assert.match(css, /\.login-card\s*\{[^}]*color:\s*var\(--ink\)/s);
  assert.match(css, /\.login-title\s*\{[^}]*color:\s*var\(--ink\)/s);
  assert.match(css, /\.login-subtitle\s*\{[^}]*color:\s*var\(--ink-soft\)/s);
  assert.match(login, /<h2 className="login-title">Schoolers Sign In<\/h2>/);
  assert.match(login, /<p className="login-subtitle">/);
  assert.doesNotMatch(login, /style=\{\{/);
});

test("login form controls keep visible keyboard focus indicators", () => {
  const css = source("src/styles/global.css");
  assert.match(css, /\.field input:focus-visible,\s*\.field textarea:focus-visible\s*\{[^}]*outline:\s*3px solid/s);
  assert.match(css, /outline-offset:\s*1px/);
});

test("login hint text uses the muted token for readable contrast", () => {
  const css = source("src/styles/global.css");
  assert.match(css, /\.login-hint\s*\{[^}]*color:\s*var\(--ink-soft\)/s);
  const login = source("src/pages/Login.jsx");
  assert.match(login, /className="login-hint"/);
});

test("the login form exposes a password visibility toggle and six OTP boxes", () => {
  const login = source("src/pages/Login.jsx");
  // Password visibility toggle flips the input type without a second field.
  assert.match(login, /passwordVisible \? "text" : "password"/);
  assert.match(login, /Show password|Hide password/);
  // The OTP step renders exactly six single-character inputs.
  assert.match(login, /Array\.from\(\{ length: 6 \}\)/);
  assert.match(login, /maxLength="1"/);
  // Authentication currently supports persistent sessions only.
  assert.doesNotMatch(login, /rememberMe|Remember me/);
});

// Execute the component's handlers with deferred API calls so request completion
// order is deterministic, without a server or JSX renderer.
function recoveryHarness() {
  const state = { step: "otp", identifier: "user-a", otp: [..."123456"],
    newPassword: "newpass123", confirmPassword: "newpass123",
    error: null, resetMessage: "", submittingOtp: false, resetSubmitting: false };
  const pending = { lookup: [], reset: [] };
  function defer(queue) {
    return new Promise((resolve, reject) => queue.push({ resolve, reject }));
  }
  const scope = { recoveryOperation: { current: 1 }, validatePasswordReset,
    apiErrorMessage: (err) => err.message,
    authApi: {
      checkForgotPasswordIdentifier: () => defer(pending.lookup),
      resetForgotPassword: () => defer(pending.reset),
    } };
  for (const key of Object.keys(state)) {
    Object.defineProperty(scope, key, { get: () => state[key], enumerable: true });
    scope[`set${key[0].toUpperCase()}${key.slice(1)}`] = (value) => { state[key] = value; };
  }
  const login = source("src/pages/Login.jsx");
  const handlers = login.slice(login.indexOf("  // ---- Login ----"), login.indexOf("  // ---- Render helpers ----"));
  // A with scope keeps handler reads tied to the latest simulated render state.
  const createHandlers = new Function("scope", `with (scope) { ${handlers}
    return { resendOtp, handleContinue, handleResetPassword, backToLogin, backToSignIn, openForgotPassword };
  }`);
  return { state, pending, ...createHandlers(scope) };
}

const submitEvent = { preventDefault() {} };
const flushCallbacks = () => new Promise((resolve) => setImmediate(resolve));

for (const outcome of ["resolve", "reject"]) {
  test(`abandoned resend ${outcome} preserves lookup B's state`, async () => {
    const flow = recoveryHarness();
    flow.resendOtp();
    flow.backToLogin();
    assert.equal(flow.state.submittingOtp, false);
    flow.openForgotPassword();
    flow.state.identifier = "user-b";
    const lookupB = flow.handleContinue(submitEvent);
    const before = { ...flow.state };
    flow.pending.lookup[0][outcome](new Error("old resend"));
    await flushCallbacks();
    assert.deepEqual(flow.state, before);
    assert.equal(flow.state.submittingOtp, true);
    flow.pending.lookup[1].resolve({ identifier: "user-b" });
    await lookupB;
    assert.equal(flow.state.submittingOtp, false);
    assert.equal(flow.state.step, "otp");
  });

  test(`current resend ${outcome} shows its message and releases loading`, async () => {
    const flow = recoveryHarness();
    flow.resendOtp();
    assert.equal(flow.state.submittingOtp, true);
    flow.pending.lookup[0][outcome](new Error("resend failed"));
    await flushCallbacks();
    assert.equal(flow.state.submittingOtp, false);
    assert.match(flow.state.resetMessage, /A new OTP has been sent/);
  });

  test(`abandoned reset ${outcome} cannot update sign in or reset B`, async () => {
    const flow = recoveryHarness();
    const resetA = flow.handleResetPassword(submitEvent);
    assert.equal(flow.state.resetSubmitting, true);
    flow.backToLogin();
    assert.equal(flow.state.resetSubmitting, false);
    const signIn = { ...flow.state };
    // Start another recovery before A settles, including its own pending reset.
    flow.openForgotPassword();
    const lookupB = flow.handleContinue(submitEvent);
    flow.pending.lookup[0].resolve({ identifier: "user-b" });
    await lookupB;
    const resetB = flow.handleResetPassword(submitEvent);
    const before = { ...flow.state };
    flow.pending.reset[0][outcome](new Error("old reset"));
    await resetA;
    assert.deepEqual(flow.state, before);
    assert.equal(flow.state.resetSubmitting, true);
    flow.pending.reset[1].resolve({ message: "Reset B complete" });
    await resetB;
    assert.equal(flow.state.resetSubmitting, false);
    assert.equal(flow.state.step, "success");
    assert.equal(flow.state.resetMessage, "Reset B complete");
    assert.equal(signIn.step, "login");
  });

  test(`abandoned reset ${outcome} leaves sign in unchanged`, async () => {
    const flow = recoveryHarness();
    const reset = flow.handleResetPassword(submitEvent);
    flow.backToLogin();
    const before = { ...flow.state };
    flow.pending.reset[0][outcome](new Error("old reset"));
    await reset;
    assert.deepEqual(flow.state, before);
  });

  test(`current reset ${outcome} releases loading and updates its UI`, async () => {
    const flow = recoveryHarness();
    const reset = flow.handleResetPassword(submitEvent);
    flow.pending.reset[0][outcome](outcome === "resolve" ? { message: "Done" } : new Error("Invalid OTP"));
    await reset;
    assert.equal(flow.state.resetSubmitting, false);
    assert.equal(flow.state.step, outcome === "resolve" ? "success" : "otp");
    assert.equal(flow.state.error, outcome === "resolve" ? null : "Invalid OTP");
  });
}

test("success screen navigation invalidates a pending resend", async () => {
  const flow = recoveryHarness();
  flow.resendOtp();
  const reset = flow.handleResetPassword(submitEvent);
  flow.pending.reset[0].resolve({ message: "Done" });
  await reset;
  flow.backToSignIn();
  const before = { ...flow.state };
  flow.pending.lookup[0].resolve({});
  await flushCallbacks();
  assert.deepEqual(flow.state, before);
  assert.equal(flow.state.submittingOtp, false);
});
