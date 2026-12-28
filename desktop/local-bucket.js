import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

/**
 * Local filesystem bucket implementing the subset of Cloudflare R2 API used by
 * study-clock's storage layer (get, head, put, delete, list) with atomic writes
 * and SHA-256 ETags for optimistic concurrency.
 */
export class LocalFileBucket {
  constructor(rootDir) {
    if (!rootDir || typeof rootDir !== "string") {
      throw new Error("LocalFileBucket requires a rootDir path");
    }
    this.rootDir = path.resolve(rootDir);
    fs.mkdirSync(this.rootDir, { recursive: true });
  }

  _safePath(key) {
    if (typeof key !== "string" || !key || key.includes("\0")) {
      throw new Error("Invalid storage key");
    }
    const normalized = key.replace(/\\/g, "/").replace(/^\/+/, "");
    const parts = normalized.split("/").filter(Boolean);
    if (parts.some((p) => p === ".." || p === ".")) {
      throw new Error(`Unsafe storage key: ${key}`);
    }
    const full = path.resolve(this.rootDir, ...parts);
    const rootWithSep = this.rootDir.endsWith(path.sep)
      ? this.rootDir
      : this.rootDir + path.sep;
    if (full !== this.rootDir && !full.startsWith(rootWithSep)) {
      throw new Error(`Storage key escapes root directory: ${key}`);
    }
    return full;
  }

  _metaPath(filePath) {
    return `${filePath}.meta.json`;
  }

  _etagFor(buffer) {
    return crypto.createHash("sha256").update(buffer).digest("hex").slice(0, 32);
  }

  _readMeta(filePath, buffer) {
    let httpMetadata = { contentType: "application/json; charset=utf-8" };
    try {
      const metaRaw = fs.readFileSync(this._metaPath(filePath), "utf8");
      const parsed = JSON.parse(metaRaw);
      if (parsed && typeof parsed.httpMetadata === "object") {
        httpMetadata = parsed.httpMetadata;
      }
    } catch {
      // Fallback default metadata
    }
    const stat = fs.statSync(filePath);
    const etag = this._etagFor(buffer);
    return {
      etag,
      size: buffer.length,
      uploaded: stat.mtime,
      httpMetadata,
    };
  }

  _atomicWrite(filePath, data) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const tmp = `${filePath}.${process.pid}.${crypto.randomBytes(6).toString("hex")}.tmp`;
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, filePath);
  }

  async head(key) {
    const filePath = this._safePath(key);
    if (!fs.existsSync(filePath)) return null;
    const buffer = fs.readFileSync(filePath);
    const meta = this._readMeta(filePath, buffer);
    return {
      key,
      etag: meta.etag,
      size: meta.size,
      uploaded: meta.uploaded,
      httpMetadata: meta.httpMetadata,
    };
  }

  async get(key) {
    const filePath = this._safePath(key);
    if (!fs.existsSync(filePath)) return null;
    const buffer = fs.readFileSync(filePath);
    const meta = this._readMeta(filePath, buffer);
    return {
      key,
      etag: meta.etag,
      size: meta.size,
      uploaded: meta.uploaded,
      httpMetadata: meta.httpMetadata,
      arrayBuffer: async () => buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength),
      text: async () => buffer.toString("utf8"),
      json: async () => JSON.parse(buffer.toString("utf8")),
    };
  }

  async put(key, value, options = {}) {
    const filePath = this._safePath(key);
    const exists = fs.existsSync(filePath);
    const currentEtag = exists ? this._etagFor(fs.readFileSync(filePath)) : null;

    if (options.onlyIf) {
      if (options.onlyIf.etagMatches !== undefined && options.onlyIf.etagMatches !== currentEtag) {
        return null;
      }
      if (options.onlyIf.etagDoesNotMatch === "*" && exists) {
        return null;
      }
      if (
        options.onlyIf.etagDoesNotMatch &&
        options.onlyIf.etagDoesNotMatch !== "*" &&
        options.onlyIf.etagDoesNotMatch === currentEtag
      ) {
        return null;
      }
    }

    const buffer =
      typeof value === "string"
        ? Buffer.from(value, "utf8")
        : Buffer.isBuffer(value)
          ? value
          : Buffer.from(value);

    this._atomicWrite(filePath, buffer);

    if (options.httpMetadata) {
      this._atomicWrite(
        this._metaPath(filePath),
        Buffer.from(JSON.stringify({ httpMetadata: options.httpMetadata }), "utf8")
      );
    }

    const etag = this._etagFor(buffer);
    return {
      key,
      etag,
      size: buffer.length,
      uploaded: new Date(),
      httpMetadata: options.httpMetadata || { contentType: "application/json; charset=utf-8" },
    };
  }

  async delete(key) {
    const keys = Array.isArray(key) ? key : [key];
    for (const k of keys) {
      const filePath = this._safePath(k);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      const meta = this._metaPath(filePath);
      if (fs.existsSync(meta)) fs.unlinkSync(meta);
    }
  }

  async list(options = {}) {
    const prefix = (options.prefix || "").replace(/\\/g, "/").replace(/^\/+/, "");
    const limit = Number(options.limit) || 1000;
    const objects = [];

    const walk = (dir) => {
      if (!fs.existsSync(dir)) return;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile() && !entry.name.endsWith(".meta.json") && !entry.name.endsWith(".tmp")) {
          const rel = path.relative(this.rootDir, full).replace(/\\/g, "/");
          if (!prefix || rel.startsWith(prefix)) {
            const buffer = fs.readFileSync(full);
            const meta = this._readMeta(full, buffer);
            objects.push({
              key: rel,
              etag: meta.etag,
              size: meta.size,
              uploaded: meta.uploaded,
              httpMetadata: meta.httpMetadata,
            });
          }
        }
      }
    };

    walk(this.rootDir);
    objects.sort((a, b) => a.key.localeCompare(b.key));
    const sliced = objects.slice(0, limit);
    return {
      objects: sliced,
      truncated: objects.length > limit,
      cursor: undefined,
    };
  }
}

export function getDefaultDataDir() {
  if (process.env.STUDY_CLOCK_DATA_DIR) {
    return path.resolve(process.env.STUDY_CLOCK_DATA_DIR);
  }
  if (fs.existsSync("D:\\")) {
    return path.join("D:\\", "StudyClock", "data");
  }
  const localAppData = process.env.LOCALAPPDATA;
  if (localAppData) {
    return path.join(localAppData, "StudyClock", "data");
  }
  const home = process.env.USERPROFILE || process.env.HOME || process.cwd();
  return path.join(home, ".study-clock", "data");
}
