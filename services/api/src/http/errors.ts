import type { ErrorRequestHandler, RequestHandler } from "express";

export const notFound: RequestHandler = (req, res) => {
  if (req.method === "GET" || req.method === "HEAD") {
    res.status(404).json({ detail: "Not found" });
  } else {
    res.status(405).json({ detail: "Method not allowed" });
  }
};

export const handleError: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) return next(error);

  if (error.status === 400 || error.status === 413) {
    res.status(400).json({ detail: "Invalid vacancy data" });
  } else if (error.status === 415) {
    res.status(415).json({ detail: "Expected application/json" });
  } else if (error.code === "ENOENT") {
    res.status(404).json({ detail: "File not found" });
  } else {
    res.status(500).json({ detail: "Could not load application data" });
  }
};
