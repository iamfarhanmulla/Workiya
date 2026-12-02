const express = require("express");
const { z } = require("zod");
const authController = require("../controllers/auth.controller");
const { authenticate } = require("../middleware/authenticate");
const { validate } = require("../middleware/validate");
const {
  loginIpLimiter, loginLimiter, refreshIpLimiter, refreshLimiter,
  forgotIpLimiter, forgotLimiter, resetIpLimiter, resetLimiter,
} = require("../middleware/rateLimiters");
const { MIN_PASSWORD_LENGTH } = require("../services/password.service");

const emailField = z.string().trim().max(320).pipe(z.email());

const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1).max(256),
  rememberMe: z.boolean().optional(),
});

const forgotPasswordSchema = z.object({ email: emailField });

const resetPasswordSchema = z.object({
  email: emailField,
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code from the email."),
  newPassword: z.string()
    .min(MIN_PASSWORD_LENGTH, `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
    .max(256),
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
router.post("/logout", authController.logout);
router.get("/me", authenticate, authController.me);

module.exports = router;
