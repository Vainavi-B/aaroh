import { createSessionCookie } from "@/lib/auth/cookie";
import { clearFailedLogins, checkLoginRateLimit, getClientIpAddress, recordFailedLogin } from "@/lib/auth/login-rate-limit";
import { getDummyPasswordHash, verifyPassword } from "@/lib/auth/password";
import { createSessionToken } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { logger } from "@/lib/logging/logger";
import {
  getRequestId,
  jsonWithRequestId,
} from "@/lib/logging/request-id";
import { loginSchema } from "@/lib/validation/auth";
import { z } from "zod";

export const runtime = "nodejs";

const INVALID_CREDENTIALS = { error: "Invalid email or password" };

export async function POST(request: Request) {
  const requestId = getRequestId(request);
  const requestLogger = logger.child({ requestId });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonWithRequestId(
      { error: "Malformed JSON" },
      requestId,
      { status: 400 },
    );
  }

  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    return jsonWithRequestId(
      {
        error: "Invalid input",
        fieldErrors: z.flattenError(parsed.error).fieldErrors,
      },
      requestId,
      { status: 400 },
    );
  }

  const { email, password } = parsed.data;
  const ipAddress = getClientIpAddress(request);
  const rateLimit = checkLoginRateLimit(ipAddress, email);

  if (rateLimit.limited) {
    requestLogger.warn({ event: "login_rate_limited" }, "login_rate_limited");

    return jsonWithRequestId(INVALID_CREDENTIALS, requestId, {
      status: 429,
      headers: {
        "retry-after": String(rateLimit.retryAfterSeconds),
      },
    });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        passwordHash: true,
      },
    });
    const passwordMatches = await verifyPassword(
      password,
      user?.passwordHash ?? getDummyPasswordHash(),
    );

    if (!user || !passwordMatches) {
      recordFailedLogin(ipAddress, email);
      requestLogger.warn(
        {
          event: "login_failed",
          ...(user ? { userId: user.id } : {}),
        },
        "login_failed",
      );

      return jsonWithRequestId(INVALID_CREDENTIALS, requestId, {
        status: 401,
      });
    }

    clearFailedLogins(ipAddress, email);
    const token = await createSessionToken(user.id);

    requestLogger.info(
      { event: "login_success", userId: user.id },
      "login_success",
    );

    return jsonWithRequestId(
      { id: user.id, email: user.email, name: user.name },
      requestId,
      {
        headers: {
          "set-cookie": createSessionCookie(token),
        },
      },
    );
  } catch (error) {
    requestLogger.error(
      {
        event: "login_error",
        errorName: error instanceof Error ? error.name : "UnknownError",
      },
      "login_error",
    );
    throw error;
  }
}
