import { SESSION_COOKIE_NAME } from "@/lib/auth/cookie";
import { verifySessionToken } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import {
  getRequestId,
  jsonWithRequestId,
} from "@/lib/logging/request-id";
import type { NextRequest } from "next/server";

export type CurrentUser = {
  id: string;
  email: string;
  name: string;
  timezone: string;
};

type RequireUserResult =
  | { user: CurrentUser; response: null }
  | { user: null; response: Response };

export async function getCurrentUser(
  request: NextRequest,
): Promise<CurrentUser | null> {
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }

  const userId = await verifySessionToken(token);
  if (!userId) {
    return null;
  }

  return prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      name: true,
      timezone: true,
    },
  });
}

export async function requireUser(
  request: NextRequest,
): Promise<RequireUserResult> {
  const user = await getCurrentUser(request);
  if (!user) {
    return {
      user: null,
      response: jsonWithRequestId(
        { error: "Unauthorized" },
        getRequestId(request),
        { status: 401 },
      ),
    };
  }

  return { user, response: null };
}
