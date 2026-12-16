"use client";

import { useRef } from "react";
import { newIdempotencyKey } from "./api";

/**
 * One Idempotency-Key per user intent. Retrying the SAME request (same
 * fingerprint, e.g. after a dropped connection) reuses the key so the server
 * can't process it twice; changing the amount/recipient gets a new key.
 * Call `reset()` after the request reached a final outcome.
 */
export function useIntentKey(fingerprint: string) {
  const ref = useRef<{ fp: string; key: string } | null>(null);
  return {
    get() {
      if (!ref.current || ref.current.fp !== fingerprint) ref.current = { fp: fingerprint, key: newIdempotencyKey() };
      return ref.current.key;
    },
    reset() {
      ref.current = null;
    },
  };
}
