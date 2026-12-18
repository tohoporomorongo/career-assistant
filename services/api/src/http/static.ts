import { readFile } from "node:fs/promises";
import type { ServerResponse } from "node:http";
import { join } from "node:path";

import { WEB_DIR } from "../config.js";
import { sendError } from "./response.js";

const assets = new Map([
  ["/", { file: "index.html", type: "text/html" }],
  ["/index.html", { file: "index.html", type: "text/html" }],
  ["/style.css", { file: "style.css", type: "text/css" }],
  ["/app.js", { file: "app.js", type: "text/javascript" }],
]);

export async function serveAsset(
  res: ServerResponse,
  path: string,
  preview: boolean,
): Promise<void> {
  const asset = assets.get(path);
  if (!asset) {
    return sendError(res, 404, "Not found");
  }

  let body = await readFile(join(WEB_DIR, asset.file), "utf8");
  if (preview && asset.file === "index.html") {
    body = body.replace("<html ", "<html data-preview ");
  }

  res.writeHead(200, { "Content-Type": `${asset.type}; charset=utf-8` });
  res.end(body);
}
