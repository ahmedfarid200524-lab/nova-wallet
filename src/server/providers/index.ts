import { env } from "../env";
import { E } from "../lib/errors";

/**
 * Boundaries to the external systems in your context diagram:
 *   Authentication (2FA/OTP) -> OtpSender
 *   Payment gateway          -> PaymentGateway
 *   Banking system           -> BankingGateway
 *   ID verification system   -> IdVerificationProvider
 *
 * Each has a SIMULATED implementation for development/tests. To go live,
 * implement the interface with your vendor (Twilio/Vonage for SMS, Paymob/
 * Fawry/Stripe for payments, your bank's API, an eKYC vendor) and return it
 * from the matching getter below. Simulated providers are refused in production.
 */

/* ------------------------------ OTP delivery ------------------------------ */

export interface OtpSender {
  send(args: { phone: string; code: string; purpose: string }): Promise<void>;
}

/* ----------------------------- payment gateway ---------------------------- */

export interface PaymentGateway {
  /** Charge a tokenised card. Must be idempotent on `reference`. */
  charge(args: {
    cardToken: string;
    amountMinor: number;
    currency: string;
    reference: string;
  }): Promise<
    | { status: "approved"; providerRef: string }
    | { status: "declined"; reason: string }
  >;
}

/* ------------------------------ banking system ---------------------------- */

export interface BankingGateway {
  /** Send money from the platform's settlement account to a customer's bank account. */
  payout(args: {
    iban: string;
    holderName: string;
    amountMinor: number;
    currency: string;
    reference: string;
  }): Promise<
    | { status: "sent"; providerRef: string }
    | { status: "failed"; reason: string }
  >;
}

/* --------------------------- ID verification system ------------------------- */

export interface IdVerificationProvider {
  verify(args: {
    nationalId: string;
    fullName: string;
  }): Promise<
    | { status: "approved"; providerRef: string }
    | { status: "rejected"; reason: string }
    | { status: "pending"; providerRef: string }
  >;
}

/* ------------------------------- simulations ------------------------------- */

function simulated<T>(impl: () => Promise<T>): Promise<T> {
  if (!env().simulateProviders) {
    throw E.unavailable(
      "provider_not_configured",
      "This service is not available right now. Please try again later.",
    );
  }
  return impl();
}

const simSms: OtpSender = {
  async send({ phone, code, purpose }) {
    await simulated(async () => {
      // Dev only: this is the "SMS". Real providers must never log codes.
      console.log(`[sim-sms] ${purpose} code for ${phone}: ${code}`);
    });
  },
};

const simPayments: PaymentGateway = {
  async charge({ cardToken, reference }) {
    return simulated(async () => {
      // Test tokens: tok_decline* => declined, tok_insufficient* => insufficient funds
      if (cardToken.startsWith("tok_decline"))
        return { status: "declined" as const, reason: "card_declined" };
      if (cardToken.startsWith("tok_insufficient"))
        return { status: "declined" as const, reason: "insufficient_funds" };
      return { status: "approved" as const, providerRef: `sim_ch_${reference}` };
    });
  },
};

const simBank: BankingGateway = {
  async payout({ iban, reference }) {
    return simulated(async () => {
      // Test IBANs ending in 0000 fail so the failure/auto-reversal path can be exercised.
      if (iban.replace(/\s+/g, "").endsWith("0000"))
        return { status: "failed" as const, reason: "bank_rejected" };
      return { status: "sent" as const, providerRef: `sim_po_${reference}` };
    });
  },
};

const simId: IdVerificationProvider = {
  async verify({ nationalId }) {
    return simulated(async () => {
      // Test IDs whose last digit is 0 are rejected; others approved instantly.
      if (nationalId.endsWith("0"))
        return { status: "rejected" as const, reason: "id_mismatch" };
      return { status: "approved" as const, providerRef: `sim_kyc_${nationalId.slice(-4)}` };
    });
  },
};

export const getOtpSender = (): OtpSender => simSms;
export const getPaymentGateway = (): PaymentGateway => simPayments;
export const getBankingGateway = (): BankingGateway => simBank;
export const getIdVerification = (): IdVerificationProvider => simId;
