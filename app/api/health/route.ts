import { prisma } from "@/lib/db/prisma";
import { logger } from "@/lib/logging/logger";
import { getRequestId, REQUEST_ID_HEADER } from "@/lib/logging/request-id";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const requestId = getRequestId(request);
  const requestLogger = logger.child({ requestId });
  const uptimeSeconds = process.uptime();

  try {
    await prisma.$queryRaw`SELECT 1`;

    return Response.json(
      {
        status: "ok",
        uptimeSeconds,
        database: "up",
        requestId,
      },
      {
        headers: { [REQUEST_ID_HEADER]: requestId },
      },
    );
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    requestLogger.error(
      { errorName },
      "Health check could not reach the database",
    );

    return Response.json(
      {
        status: "error",
        uptimeSeconds,
        database: "down",
        requestId,
      },
      {
        status: 503,
        headers: { [REQUEST_ID_HEADER]: requestId },
      },
    );
  }
}
