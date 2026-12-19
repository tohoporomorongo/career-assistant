import { fileURLToPath } from "node:url";
import { join } from "node:path";

export const HOST = process.env.API_HOST ?? "127.0.0.1";
export const AI_HOST = process.env.AI_HOST ?? "127.0.0.1";
export const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
export const DATA_DIR = join(ROOT, "data");
export const WEB_DIR = join(ROOT, "web");

export interface ServerOptions {
  aiPort: number;
}

function readPort(name: string, fallback: number): number {
  const value = Number(process.env[name] ?? fallback);

  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`${name} must be an integer between 1 and 65535`);
  }

  return value;
}

export function readConfig() {
  const withAI = process.argv.includes("--with-ai");
  const port = readPort("PORT", 3000);
  const aiPort = readPort("AI_PORT", 8000);

  if (port === aiPort) {
    throw new Error("PORT and AI_PORT must be different");
  }

  return { port, aiPort, withAI };
}
