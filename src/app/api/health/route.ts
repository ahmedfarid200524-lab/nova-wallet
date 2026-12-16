import { NextResponse } from "next/server";
import { db } from "@/server/db";

/** Liveness + DB check for uptime monitoring (NFR-04). */
export function GET() {
  try {
    db().prepare("SELECT 1").get();
    return NextResponse.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ status: "unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
