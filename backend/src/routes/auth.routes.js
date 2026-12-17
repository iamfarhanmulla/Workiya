const express = require("express");
const { z } = require("zod");
const authController = require("../controllers/auth.controller");
const {
  authenticate, authenticateForPasswordChange, authenticateViewAsExit,
} = require("../middleware/authenticate");
const { validate } = require("../middleware/validate");
const {
  loginIpLimiter, loginLimiter, refreshIpLimiter, refreshLimiter,
  forgotIpLimiter, forgotLimiter, resetIpLimiter, resetLimiter,
  inviteIpLimiter, changePasswordLimiter,
} = require("../middleware/rateLimiters");
const { MIN_PASSWORD_LENGTH } = require("../services/password.service");

// Who is signing in: the company code (the company key, or the platform code for a Super
// Admin; any case) and their username or email.
const companyCodeField = z.string().trim().min(1, "Enter your company code.").max(100);
const loginField = z.string().trim().min(1, "Enter your username or email.").max(320);

const loginSchema = z.object({
  companyCode: companyCodeField,
  login: loginField,
  password: z.string().min(1).max(256),
  rememberMe: z.boolean().optional(),
});

const forgotPasswordSchema = z.object({ companyCode: companyCodeField, login: loginField });

const newPasswordField = z.string()
  .min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
  .max(256);

const resetPasswordSchema = z.object({
  companyCode: companyCodeField,
  login: loginField,
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from the email."),
  newPassword: newPasswordField,
});

// The secret from the invite link (after "#token=").
const inviteTokenField = z.string().trim().min(1).max(100);
const inviteDetailsSchema = z.object({ token: inviteTokenField });
const acceptInviteSchema = z.object({ token: inviteTokenField, newPassword: newPasswordField });

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(256),
  newPassword: newPasswordField,
});

const router = express.Router();

router.post("/login", loginIpLimiter, loginLimiter, validate(loginSchema), authController.login);
router.post("/refresh", refreshIpLimiter, refreshLimiter, authController.refresh);
router.post(
  "/forgot-password",
  forgotIpLimiter,
  forgotLimiter,
  validate(forgotPasswordSchema),
  authController.forgotPassword,
);
router.post(
  "/reset-password",
  resetIpLimiter,
  resetLimiter,
  validate(resetPasswordSchema),
  authController.resetPassword,
);
router.post(
  "/invite/details",
  inviteIpLimiter,
  validate(inviteDetailsSchema),
  authController.inviteDetails,
);
router.post(
  "/invite/accept",
  inviteIpLimiter,
  validate(acceptInviteSchema),
  authController.acceptInvite,
);
router.post(
  "/change-password",
  changePasswordLimiter,
  authenticateForPasswordChange,
  validate(changePasswordSchema),
  authController.changePassword,
);
router.post("/logout", authController.logout);
router.get("/me", authenticateForPasswordChange, authController.me);
// Ends "View as admin" (the one change allowed while viewing).
router.post("/view-as/exit", authenticateViewAsExit, authController.exitViewAs);
// Your own signed-in browsers, and signing out everywhere else (the refresh cookie is sent only
// to /auth, which is how "this browser" is known).
router.get("/sessions", authenticate, authController.sessions);
router.post("/sessions/revoke-others", authenticate, authController.revokeOtherSessions);

module.exports = router;
