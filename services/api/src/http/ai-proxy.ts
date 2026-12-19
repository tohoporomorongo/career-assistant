import { request } from "node:http";
import type { RequestHandler } from "express";
import { AI_HOST } from "../config.js";

export function forwardToAI(path: string, port: number): RequestHandler {
  return (req, res) => {
    const upstream = request({
      hostname: AI_HOST,
      port,
      path,
      method: "POST",
      headers: {
        "Content-Type": req.headers["content-type"] ?? "application/json",
      },
    });

    upstream.on("response", (response) => {
      res.writeHead(response.statusCode ?? 502, {
        "Content-Type": response.headers["content-type"] ?? "application/json",
      });

      // Keep SSE streaming and stop upstream work when the browser disconnects.
      response.on("error", () => res.destroy());
      response.pipe(res);
    });

    upstream.on("error", () => {
      if (!res.destroyed && !res.headersSent) {
        res.status(502).json({ detail: "AI service unavailable" });
      }
    });

    res.on("close", () => upstream.destroy());
    req.pipe(upstream);
  };
}
