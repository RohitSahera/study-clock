import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../src/worker.js";
import { LocalFileBucket, getDefaultDataDir } from "./local-bucket.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(REPO_ROOT, "public");

export const DEFAULT_PORT = Number(process.env.STUDY_CLOCK_PORT || 47831);
export const DEFAULT_HOST = "127.0.0.1";

const MIME_MAP = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".md": "text/markdown; charset=utf-8",
  ".woff2": "font/woff2",
};

function createLocalAssetsBinding(publicDir) {
  const root = path.resolve(publicDir);
  const rootWithSep = root.endsWith(path.sep) ? root : root + path.sep;

  return {
    async fetch(request) {
      const url = new URL(request.url);
      let reqPath = decodeURIComponent(url.pathname);
      if (reqPath === "/") reqPath = "/index.html";

      const cleanParts = reqPath.replace(/^\/+/, "").split("/").filter(Boolean);
      if (cleanParts.some((p) => p === ".." || p === ".")) {
        return new Response("Forbidden", { status: 403 });
      }

      let filePath = path.resolve(root, ...cleanParts);
      if (filePath !== root && !filePath.startsWith(rootWithSep)) {
        return new Response("Forbidden", { status: 403 });
      }

      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, "index.html");
      }

      // Single-page application fallback (mirrors wrangler.jsonc)
      if (!fs.existsSync(filePath)) {
        if (!path.extname(reqPath)) {
          filePath = path.join(root, "index.html");
        } else {
          return new Response("Not found", { status: 404 });
        }
      }

      if (!fs.existsSync(filePath)) {
        return new Response("Not found", { status: 404 });
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_MAP[ext] || "application/octet-stream";
      let body = fs.readFileSync(filePath);

      // In local desktop mode, hide the unnecessary cloud "Synced" badge and
      // replace the Cloudflare R2 copy with accurate local-storage copy.
      if (ext === ".html" && path.basename(filePath).toLowerCase() === "index.html") {
        let html = body.toString("utf8");
        html = html.replace(
          "</head>",
          '  <style id="desktop-mode-overrides">#sync-badge { display: none !important; }</style>\n</head>'
        );
        html = html.replace(
          "All sessions live in your Cloudflare R2 bucket.",
          "All sessions are stored locally on this computer."
        );
        body = Buffer.from(html, "utf8");
      }

      return new Response(body, {
        status: 200,
        headers: {
          "Content-Type": contentType,
          "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600",
        },
      });
    },
  };
}

function readNodeRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

export function createDesktopServer(options = {}) {
  const dataDir = options.dataDir || getDefaultDataDir();
  const publicDir = options.publicDir || PUBLIC_DIR;
  const bucket = new LocalFileBucket(dataDir);
  const assets = createLocalAssetsBinding(publicDir);
  const env = {
    DATA: bucket,
    ASSETS: assets,
  };

  let server;
  const onQuit = options.onQuit || (() => {
    if (server) server.close(() => process.exit(0));
  });

  server = http.createServer(async (req, res) => {
    const host = req.headers.host || `${DEFAULT_HOST}:${DEFAULT_PORT}`;
    const urlStr = `http://${host}${req.url || "/"}`;
    const url = new URL(urlStr);

    try {
      // Desktop runtime health check
      if (req.method === "GET" && url.pathname === "/_desktop/health") {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
        res.end(JSON.stringify({ ok: true, mode: "desktop-local", dataDir, pid: process.pid }));
        return;
      }

      // Local-only shutdown endpoint triggered by system tray "Quit"
      if (req.method === "POST" && url.pathname === "/_desktop/quit") {
        res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: true, shuttingDown: true }));
        setTimeout(() => onQuit(), 80);
        return;
      }

      const method = (req.method || "GET").toUpperCase();
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (v === undefined) continue;
        if (Array.isArray(v)) {
          for (const item of v) headers.append(k, item);
        } else {
          headers.set(k, v);
        }
      }

      const body = method === "GET" || method === "HEAD" ? undefined : await readNodeRequestBody(req);
      const webReq = new Request(urlStr, {
        method,
        headers,
        body: body && body.length > 0 ? body : undefined,
      });

      const webRes = await worker.fetch(webReq, env);

      const resHeaders = {};
      webRes.headers.forEach((value, key) => {
        if (key.toLowerCase() === "set-cookie") {
          const existing = resHeaders["set-cookie"];
          resHeaders["set-cookie"] = existing
            ? Array.isArray(existing) ? [...existing, value] : [existing, value]
            : value;
        } else {
          resHeaders[key] = value;
        }
      });

      res.writeHead(webRes.status, resHeaders);
      const outBuf = Buffer.from(await webRes.arrayBuffer());
      res.end(outBuf);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      res.writeHead(500, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: msg }));
    }
  });

  return { server, dataDir, bucket };
}

async function isAlreadyRunning(port) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 800);
    const res = await fetch(`http://${DEFAULT_HOST}:${port}/_desktop/health`, {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return false;
    const data = await res.json();
    return Boolean(data && data.ok && data.mode === "desktop-local");
  } catch {
    return false;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const already = await isAlreadyRunning(DEFAULT_PORT);
  if (already) {
    console.log(`Study Clock desktop server already running at http://${DEFAULT_HOST}:${DEFAULT_PORT}`);
    process.exit(0);
  }

  const { server, dataDir } = createDesktopServer();
  server.listen(DEFAULT_PORT, DEFAULT_HOST, () => {
    console.log(`Study Clock desktop server listening on http://${DEFAULT_HOST}:${DEFAULT_PORT}`);
    console.log(`Local data directory: ${dataDir}`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}
