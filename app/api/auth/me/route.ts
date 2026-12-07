import { requireUser } from "@/lib/auth/current-user";
import {
  getRequestId,
  jsonWithRequestId,
} from "@/lib/logging/request-id";
import type { NextRequest } from "next/server";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const result = await requireUser(request);
  if (result.response) {
    return result.response;
  }

  return jsonWithRequestId(result.user, getRequestId(request));
}
