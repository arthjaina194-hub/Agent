import { createReadStream, existsSync } from "node:fs";
import { createServer as createHttpServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { timingSafeEqual } from "node:crypto";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MAX_BODY_BYTES = 32 * 1024;
const MAX_MESSAGE_LENGTH = 2_000;
const REQUESTS_PER_MINUTE = 30;
const CONTENT_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".manifest", "application/manifest+json"],
  [".png", "image/png"],
  [".svg", "image/svg+xml"],
  [".webmanifest", "application/manifest+json"]
]);

export function safeEqual(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function json(response, status, value, headers = {}) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...headers
  });
  response.end(JSON.stringify(value));
}

function allowedOrigins(env) {
  return new Set((env.ALLOWED_ORIGINS || "http://localhost:3000,http://127.0.0.1:3000")
    .split(",").map((origin) => origin.trim()).filter(Boolean));
}

function applyCors(request, response, env) {
  const origin = request.headers.origin;
  if (!origin) return true;
  if (!allowedOrigins(env).has(origin)) return false;
  response.setHeader("access-control-allow-origin", origin);
  response.setHeader("vary", "Origin");
  response.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
  response.setHeader("access-control-allow-headers", "authorization, content-type");
  return true;
}

function rateLimited(request, now, windows) {
  const key = request.socket.remoteAddress || "unknown";
  const windowStart = now - 60_000;
  const timestamps = (windows.get(key) || []).filter((time) => time > windowStart);
  if (timestamps.length >= REQUESTS_PER_MINUTE) {
    windows.set(key, timestamps);
    return true;
  }
  timestamps.push(now);
  windows.set(key, timestamps);
  return false;
}

async function readJson(request) {
  let size = 0;
  const chunks = [];
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error("Request is too large."), { status: 413 });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw Object.assign(new Error("Request body must be valid JSON."), { status: 400 });
  }
}

async function handleChat(request, response, env, fetchImpl, windows, now) {
  const accessToken = env.ARTH_ACCESS_TOKEN || "";
  const providerKey = env.ANTHROPIC_API_KEY || "";
  if (accessToken.length < 32) {
    json(response, 503, { error: "Backend access token is not configured. Set a random token with at least 32 characters." });
    return;
  }
  const authorization = request.headers.authorization || "";
  const supplied = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!safeEqual(supplied, accessToken)) {
    json(response, 401, { error: "Backend access token is missing or invalid." });
    return;
  }
  if (rateLimited(request, now, windows)) {
    json(response, 429, { error: "Too many requests. Wait a minute and try again." }, { "retry-after": "60" });
    return;
  }
  if (!providerKey) {
    json(response, 503, { error: "AI provider is not configured on the backend." });
    return;
  }

  let body;
  try {
    body = await readJson(request);
  } catch (error) {
    json(response, error.status || 400, { error: error.message || "Invalid request." });
    return;
  }
  if (typeof body.message !== "string" || !body.message.trim() || body.message.length > MAX_MESSAGE_LENGTH) {
    json(response, 400, { error: `message must be a non-empty string of at most ${MAX_MESSAGE_LENGTH} characters.` });
    return;
  }
  const language = typeof body.language === "string" ? body.language.slice(0, 24) : "auto";
  try {
    const upstream = await fetchImpl("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": providerKey,
        "anthropic-version": "2023-06-01"
      },
      body: JSON.stringify({
        model: env.CLAUDE_MODEL || "claude-haiku-4-5-20251001",
        max_tokens: 900,
        system: `You are ARTH AI, a helpful personal assistant. Reply in the language the user uses (${language} is a hint, detect automatically if needed). You may explain and plan, but you have no access to the user's phone and cannot perform actions. Never claim that you opened an app, made a call, sent a message, accessed notifications, or changed device settings. Keep responses practical and concise.`,
        messages: [{ role: "user", content: body.message }]
      })
    });
    if (!upstream.ok) {
      json(response, 502, { error: "AI provider request failed. Check your backend key, model access, and provider account." });
      return;
    }
    const data = await upstream.json();
    const reply = Array.isArray(data.content)
      ? data.content.filter((part) => part?.type === "text").map((part) => part.text).join("\n").trim()
      : "";
    if (!reply) {
      json(response, 502, { error: "AI provider returned no text." });
      return;
    }
    json(response, 200, { reply });
  } catch {
    json(response, 502, { error: "Could not reach the AI provider. Check the backend network and try again." });
  }
}

function resolveStaticPath(urlPath, root) {
  const relative = urlPath.replace(/^\/+/, "");
  const resolved = path.resolve(root, relative);
  return resolved === root || resolved.startsWith(`${root}${path.sep}`) ? resolved : null;
}

function serveStatic(request, response, pathname) {
  let file;
  let pwa = false;
  if (pathname === "/" || pathname === "/index.html") {
    file = path.join(ROOT, "web", "index.html");
  } else if (pathname === "/pwa" || pathname === "/pwa/") {
    pwa = true;
    file = path.join(ROOT, "web", "index.html");
  } else if (pathname.startsWith("/pwa/")) {
    pwa = true;
    const relative = pathname.slice("/pwa/".length);
    const pwaFile = resolveStaticPath(relative, path.join(ROOT, "pwa"));
    const webFile = resolveStaticPath(relative, path.join(ROOT, "web"));
    file = (pwaFile && existsSync(pwaFile) ? pwaFile : webFile);
  } else {
    file = resolveStaticPath(pathname, path.join(ROOT, "web"));
    if (file && !existsSync(file)) {
      file = resolveStaticPath(pathname, path.join(ROOT, "pwa"));
    }
  }
  if (!file || !existsSync(file)) {
    json(response, 404, { error: "Not found." });
    return;
  }
  const contentType = CONTENT_TYPES.get(path.extname(file)) || "application/octet-stream";
  response.writeHead(200, {
    "content-type": contentType,
    "x-content-type-options": "nosniff",
    "cache-control": path.basename(file) === "sw.js" ? "no-cache" : "no-store"
  });
  createReadStream(file).pipe(response);
}

export function createArthServer({
  env = process.env,
  fetchImpl = globalThis.fetch,
  clock = Date.now
} = {}) {
  const windows = new Map();
  return createHttpServer(async (request, response) => {
    if (!applyCors(request, response, env)) {
      json(response, 403, { error: "This origin is not allowed. Configure ALLOWED_ORIGINS on the backend." });
      return;
    }
    if (request.method === "OPTIONS") {
      response.writeHead(204);
      response.end();
      return;
    }
    const url = new URL(request.url || "/", "http://arth.local");
    if (request.method === "GET" && url.pathname === "/api/health") {
      json(response, 200, {
        service: "ARTH AI backend",
        ready: Boolean((env.ARTH_ACCESS_TOKEN || "").length >= 32 && env.ANTHROPIC_API_KEY),
        provider: "Anthropic Messages API"
      });
      return;
    }
    if (request.method === "POST" && url.pathname === "/api/chat") {
      await handleChat(request, response, env, fetchImpl, windows, clock());
      return;
    }
    if (request.method === "GET" && url.pathname === "/pwa") {
      response.writeHead(308, { location: "/pwa/", "cache-control": "no-store" });
      response.end();
      return;
    }
    if (request.method === "GET" && !url.pathname.startsWith("/api/")) {
      serveStatic(request, response, url.pathname);
      return;
    }
    json(response, 404, { error: "Not found." });
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createArthServer();
  const port = Number(process.env.PORT || 3000);
  const host = process.env.HOST || "127.0.0.1";
  server.listen(port, host, () => {
    console.log(`ARTH AI server listening on port ${port}. Keep the URL private if it is not protected by a proxy.`);
  });
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => server.close(() => process.exit(0)));
  }
}
