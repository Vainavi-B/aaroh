import { randomUUID } from "node:crypto";

export const REQUEST_ID_HEADER = "x-request-id";

const validRequestId = /^[A-Za-z0-9._-]{1,128}$/;

export function getRequestId(request: Request): string {
  const incomingId = request.headers.get(REQUEST_ID_HEADER);

  return incomingId && validRequestId.test(incomingId)
    ? incomingId
    : randomUUID();
}

export function jsonWithRequestId(
  body: unknown,
  requestId: string,
  init: ResponseInit = {},
): Response {
  const headers = new Headers(init.headers);
  headers.set(REQUEST_ID_HEADER, requestId);

  return Response.json(body, { ...init, headers });
}
