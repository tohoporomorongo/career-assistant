import type { ServerResponse } from "node:http";

export function sendJson(
  res: ServerResponse,
  body: unknown,
  status = 200,
): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}

export function sendError(
  res: ServerResponse,
  status: number,
  detail: string,
): void {
  sendJson(res, { detail }, status);
}
