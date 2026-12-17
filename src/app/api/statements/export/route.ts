import { NextResponse } from "next/server";
import { z } from "zod";
import { query, route } from "@/server/http";
import { statementCsv } from "@/server/services/statements";

const q = z.object({
  month: z.string().regex(/^\d{4}-\d{2}$/).optional(),
  from: z.string().max(40).optional(),
  to: z.string().max(40).optional(),
});

/** CSV download for a month (?month=2026-12) or a custom range (?from=2026-12-01&to=2026-12-15). */
export const GET = route("user", async ({ req, wallet }) => {
  const { filename, csv } = await statementCsv(wallet.id, query(req, q));
  return new NextResponse("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
});
