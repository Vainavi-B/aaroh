import { clearSessionCookie } from "@/lib/auth/cookie";
import {
  getRequestId,
  REQUEST_ID_HEADER,
} from "@/lib/logging/request-id";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const headers = new Headers({
    "set-cookie": clearSessionCookie(),
  });
  headers.set(REQUEST_ID_HEADER, getRequestId(request));

  return new Response(null, { status: 204, headers });
}
