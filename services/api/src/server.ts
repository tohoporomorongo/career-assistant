import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";

import type { ServerOptions } from "./config.js";
import { forwardToAI } from "./http/ai-proxy.js";
import { sendError, sendJson } from "./http/response.js";
import { serveAsset } from "./http/static.js";
import { getResume } from "./resume.js";
import { findVacancy, listVacancies } from "./vacancies/catalog.js";

const aiRoutes = new Set(["/api/chat", "/api/vacancies/analyze"]);

async function route(
  req: IncomingMessage,
  res: ServerResponse,
  options: ServerOptions,
) {
  const path = req.url?.split("?")[0] ?? "/";

  if (!options.preview && req.method === "POST" && aiRoutes.has(path)) {
    return forwardToAI(req, res, path, options.aiPort);
  }

  if (req.method !== "GET") {
    return sendError(res, 405, "Method not allowed");
  }

  if (path === "/api/resume") {
    return sendJson(res, await getResume());
  }

  if (path === "/api/vacancies") {
    return sendJson(res, await listVacancies());
  }

  const match = path.match(/^\/api\/vacancies\/(-?\d+)$/);
  if (match) {
    const job = await findVacancy(Number(match[1]));
    if (!job) {
      return sendError(res, 404, "Vacancy not found");
    }
    return sendJson(res, job);
  }

  return serveAsset(res, path, options.preview);
}

export function createApp({
  preview = false,
  aiPort = 8000,
}: Partial<ServerOptions> = {}) {
  return createServer(async (req, res) => {
    try {
      await route(req, res, { preview, aiPort });
    } catch (error) {
      if (
        error instanceof Error &&
        "code" in error &&
        error.code === "ENOENT"
      ) {
        return sendError(res, 404, "File not found");
      }
      sendError(res, 500, "Could not load application data");
    }
  });
}
