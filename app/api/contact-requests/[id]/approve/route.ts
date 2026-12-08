import { handleRespond } from "@/lib/contact/respond-handler";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

type Context = { params: Promise<{ id: string }> };

// POST /api/contact-requests/[id]/approve
export async function POST(request: NextRequest, context: Context) {
  return handleRespond(request, context, "approve");
}
