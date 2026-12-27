import test from "node:test";
import assert from "node:assert/strict";
import { createArthServer } from "./server.mjs";

const ACCESS_TOKEN = "test-token-with-more-than-thirty-two-characters";
const API_KEY = "test-provider-key";

async function withServer(options, run) {
  const server = createArthServer(options);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
}

test("health endpoint reports readiness without revealing configuration values", async () => {
  await withServer({ env: { ARTH_ACCESS_TOKEN: ACCESS_TOKEN, ANTHROPIC_API_KEY: API_KEY } }, async (base) => {
    const response = await fetch(`${base}/api/health`);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ready, true);
    assert.equal(JSON.stringify(body).includes(API_KEY), false);
    assert.equal(JSON.stringify(body).includes(ACCESS_TOKEN), false);
  });
});

test("web and PWA routes serve their app shell and PWA assets", async () => {
  await withServer({}, async (base) => {
    const web = await fetch(`${base}/`);
    assert.equal(web.status, 200);
    assert.match(await web.text(), /ARTH AI/);
    const redirect = await fetch(`${base}/pwa`, { redirect: "manual" });
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.get("location"), "/pwa/");
    const pwa = await fetch(`${base}/pwa/`);
    assert.equal(pwa.status, 200);
    assert.match(await pwa.text(), /manifest\.webmanifest/);
    const manifest = await fetch(`${base}/pwa/manifest.webmanifest`);
    assert.equal(manifest.status, 200);
    assert.equal((await manifest.json()).display, "standalone");
    const serviceWorker = await fetch(`${base}/pwa/sw.js`);
    assert.equal(serviceWorker.status, 200);
    assert.match(await serviceWorker.text(), /arth-ai-shell-v1/);
    const icon = await fetch(`${base}/pwa/icons/icon-192.png`);
    assert.equal(icon.status, 200);
    assert.equal(icon.headers.get("content-type"), "image/png");
  });
});

test("chat rejects unauthenticated callers before contacting the provider", async () => {
  let upstreamCalled = false;
  await withServer({
    env: { ARTH_ACCESS_TOKEN: ACCESS_TOKEN, ANTHROPIC_API_KEY: API_KEY },
    fetchImpl: async () => { upstreamCalled = true; throw new Error("should not run"); }
  }, async (base) => {
    const response = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: "hello" })
    });
    assert.equal(response.status, 401);
    assert.equal(upstreamCalled, false);
  });
});

test("chat forwards a validated message and returns only provider text", async () => {
  let providerRequest;
  await withServer({
    env: { ARTH_ACCESS_TOKEN: ACCESS_TOKEN, ANTHROPIC_API_KEY: API_KEY },
    fetchImpl: async (url, options) => {
      providerRequest = { url, options, body: JSON.parse(options.body) };
      return new Response(JSON.stringify({
        content: [{ type: "text", text: "Namaste!" }, { type: "tool_use", id: "ignored" }]
      }), { status: 200, headers: { "content-type": "application/json" } });
    }
  }, async (base) => {
    const response = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${ACCESS_TOKEN}`
      },
      body: JSON.stringify({ message: "नमस्ते", language: "hi-IN" })
    });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { reply: "Namaste!" });
    assert.equal(providerRequest.url, "https://api.anthropic.com/v1/messages");
    assert.equal(providerRequest.options.headers["x-api-key"], API_KEY);
    assert.match(providerRequest.body.system, /cannot perform actions/);
    assert.equal(providerRequest.body.messages[0].content, "नमस्ते");
  });
});

test("chat validates content length and disallows unexpected browser origins", async () => {
  await withServer({
    env: {
      ARTH_ACCESS_TOKEN: ACCESS_TOKEN,
      ANTHROPIC_API_KEY: API_KEY,
      ALLOWED_ORIGINS: "https://allowed.example"
    }
  }, async (base) => {
    const blocked = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { origin: "https://attacker.example", authorization: `Bearer ${ACCESS_TOKEN}` },
      body: JSON.stringify({ message: "hello" })
    });
    assert.equal(blocked.status, 403);
    const tooLong = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${ACCESS_TOKEN}` },
      body: JSON.stringify({ message: "x".repeat(2001) })
    });
    assert.equal(tooLong.status, 400);
  });
});

test("chat fails closed when backend credentials are not configured", async () => {
  await withServer({ env: { ARTH_ACCESS_TOKEN: "short" } }, async (base) => {
    const response = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { authorization: `Bearer ${ACCESS_TOKEN}` },
      body: JSON.stringify({ message: "hello" })
    });
    assert.equal(response.status, 503);
  });
});
