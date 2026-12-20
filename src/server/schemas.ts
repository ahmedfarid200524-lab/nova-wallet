import { z } from "zod";
import { amountSchema } from "./lib/money";
import { normalizePhone, validateIban, validateNationalId } from "./lib/identifiers";

/** Request-body schemas, shared by the API routes. */

export const phoneField = z
  .string()
  .trim()
  .transform((v, ctx) => {
    const p = normalizePhone(v);
    if (!p) ctx.addIssue({ code: "custom", message: "Enter a valid Egyptian mobile number (e.g. 01012345678)." });
    return p ?? "";
  });

/** Same rules the sign-up form shows: 8+ characters with letters and numbers. */
export const passwordField = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(128, "Use at most 128 characters.")
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), "Use both letters and numbers.");

export const nationalIdField = z
  .string()
  .trim()
  .refine(validateNationalId, "Enter a valid 14-digit national ID (18+).");

/** Tokenised card from the payment provider. Raw PAN/CVV are never accepted. */
export const cardTokenSchema = z.object({
  token: z.string().trim().min(8).max(200),
  brand: z.string().trim().min(2).max(20),
  last4: z.string().regex(/^\d{4}$/, "last4 must be 4 digits"),
  expMonth: z.number().int().min(1).max(12),
  expYear: z.number().int().min(2000).max(2100),
  holderName: z.string().trim().min(2).max(80),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name.").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email.").max(120),
  phone: phoneField,
  password: passwordField,
  nationalId: nationalIdField,
  card: cardTokenSchema.optional(),
});

export const otpVerifySchema = z.object({
  challengeId: z.string().min(5).max(80),
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code."),
});

export const challengeSchema = z.object({ challengeId: z.string().min(5).max(80) });

export const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(120),
  password: z.string().min(1).max(128),
});

export const forgotPasswordSchema = z.object({ identifier: z.string().trim().min(3).max(120) });

export const resetPasswordSchema = z.object({
  challengeId: z.string().min(5).max(80),
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code."),
  newPassword: passwordField,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: passwordField,
});

export const profilePatchSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().toLowerCase().email().max(120),
    handle: z.string().trim().toLowerCase().max(20).nullable(),
    currentPassword: z.string().max(128),
  })
  .partial()
  .refine((v) => Object.keys(v).some((k) => k !== "currentPassword"), "Nothing to update.");

export const securityPatchSchema = z
  .object({
    twoFactorEnabled: z.boolean(),
    biometricEnabled: z.boolean(),
    paymentAlerts: z.boolean(),
    currentPassword: z.string().max(128),
  })
  .partial()
  .refine((v) => Object.keys(v).some((k) => k !== "currentPassword"), "Nothing to update.");

export const identitySchema = z.object({ nationalId: nationalIdField.optional() });

export const addMoneySchema = z.object({ amount: amountSchema, cardId: z.string().min(5).max(80) });

export const withdrawSchema = z.object({
  amount: amountSchema,
  iban: z.string().trim().refine(validateIban, "Enter a valid IBAN."),
  holderName: z.string().trim().min(2).max(80),
});

export const transferSchema = z.object({
  to: z.string().trim().min(3).max(60),
  amount: amountSchema,
  note: z.string().trim().max(140).optional(),
});

export const transferConfirmSchema = z.object({ code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code.") });

export const lookupSchema = z.object({ to: z.string().trim().min(3).max(60) });

export const historyQuerySchema = z.object({
  direction: z.enum(["in", "out"]).optional(),
  type: z.enum(["add_money", "withdraw", "transfer", "reversal"]).optional(),
  status: z.enum(["pending", "completed", "failed", "reversed"]).optional(),
  q: z.string().trim().max(60).optional(),
  from: z.string().max(40).optional(),
  to: z.string().max(40).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  cursor: z.string().max(200).optional(),
});

export const complaintSchema = z.object({
  kind: z.enum(["complaint", "refund_request"]).default("complaint"),
  transactionId: z.string().min(5).max(80).optional(),
  description: z.string().trim().min(10, "Please describe the problem (at least 10 characters).").max(2000),
});

export const markReadSchema = z.object({
  ids: z.union([z.literal("all"), z.array(z.string().min(5).max(80)).min(1).max(100)]),
});

export const adminStatusSchema = z.object({
  status: z.enum(["active", "suspended"]),
  reason: z.string().trim().max(300).optional(),
});

export const adminRoleSchema = z.object({ role: z.enum(["admin", "customer"]) });

export const adminIdentitySchema = z.object({
  approved: z.boolean(),
  note: z.string().trim().max(300).optional(),
});

export const adminComplaintReviewSchema = z.object({
  status: z.enum(["in_review", "resolved", "rejected"]),
  resolutionNote: z.string().trim().max(1000).optional(),
  reverseTransaction: z.boolean().optional(),
});

export const adminReverseSchema = z.object({ reason: z.string().trim().min(5, "Give a reason.").max(300) });

export const adminFlagReviewSchema = z.object({
  status: z.enum(["dismissed", "confirmed"]),
  note: z.string().trim().max(500).optional(),
});
