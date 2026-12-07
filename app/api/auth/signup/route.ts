import { Prisma } from "@/generated/prisma/client";
import { createSessionCookie } from "@/lib/auth/cookie";
import { hashPassword } from "@/lib/auth/password";
import { createSessionToken } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { logger } from "@/lib/logging/logger";
import {
  getRequestId,
  jsonWithRequestId,
} from "@/lib/logging/request-id";
import { signupSchema } from "@/lib/validation/auth";
import { z } from "zod";

export const runtime = "nodejs";

function isUniqueConstraintError(
  error: unknown,
): error is Prisma.PrismaClientKnownRequestError {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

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

  const parsed = signupSchema.safeParse(body);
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

  const { email, password, name } = parsed.data;

  try {
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: await hashPassword(password),
        name,
      },
      select: {
        id: true,
        email: true,
        name: true,
      },
    });
    const token = await createSessionToken(user.id);

    requestLogger.info(
      { event: "signup_success", userId: user.id },
      "signup_success",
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
    if (isUniqueConstraintError(error)) {
      requestLogger.info({ event: "signup_conflict" }, "signup_conflict");

      return jsonWithRequestId(
        { error: "Email already registered" },
        requestId,
        { status: 409 },
      );
    }

    requestLogger.error(
      {
        event: "signup_error",
        errorName: error instanceof Error ? error.name : "UnknownError",
      },
      "signup_error",
    );
    throw error;
  }
}
