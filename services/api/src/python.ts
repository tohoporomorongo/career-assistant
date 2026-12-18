import { spawn } from "node:child_process";
import type { Server } from "node:http";

import { ROOT } from "./config.js";

export function startPython(port: number, server: Server): void {
  const args = [
    "run",
    "--directory",
    "services/ai",
    "--locked",
    "uvicorn",
    "app.main:app",
    "--port",
    String(port),
  ];
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("API is not listening");
  const python = spawn("uv", args, {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, CAREER_API_PORT: String(address.port) },
  });

  python.on("error", (error) => console.error(error.message));
  python.on("close", (code) => {
    process.exitCode = code ?? 0;
    server.close();
  });

  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.once(signal, () => python.kill(signal));
  }
}
