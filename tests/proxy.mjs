import { test } from "node:test";
import assert from "node:assert/strict";
import { handle } from "../api/doona.js";
import handler from "../api/doona.js";
const env = {
  VITE_OWNER_UID: "user",
  VITE_FIREBASE_PROJECT_ID: "project",
  DOONA_API_KEY: "test-secret",
};
const good = async () => ({
  uid: "user",
  firebase: { sign_in_provider: "google.com" },
});
const req = {
  method: "POST",
  headers: { authorization: "Bearer example" },
  body: {
    model: "gpt-6-luna",
    first: true,
    parts: [{ text: "آسمان.", p: true }],
  },
};
test("rejects unauthorized and incomplete configuration before any upstream call", async () => {
  let sent = 0;
  for (const [input, vars, verify, status] of [
    [{ ...req, method: "GET" }, env, good, 405],
    [{ ...req, headers: {} }, env, good, 401],
    [
      req,
      env,
      async () => {
        throw Error();
      },
      401,
    ],
    [req, env, async () => ({ uid: "other" }), 403],
    [req, { ...env, DOONA_API_KEY: "" }, good, 503],
    [{ ...req, body: { check: true } }, env, good, 200],
    [{ ...req, body: { ...req.body, model: "other" } }, env, good, 400],
  ]) {
    const [code, result] = await handle(input, vars, verify, () => sent++);
    assert.equal(code, status);
    assert(!JSON.stringify(result).includes("test-secret"));
  }
  assert.equal(sent, 0);
});
test("only allowed upstream receives the application key, returns scores only", async () => {
  const [code, out] = await handle(req, env, good, async (url, opts) => {
    assert.equal(url, "https://platform.doona.ai/v1/chat/completions");
    assert.equal(opts.headers.Authorization, "Bearer test-secret");
    return {
      ok: true,
      json: async () => ({
        choices: [{ message: { content: '{"scores":[3],"raw":"discard"}' } }],
      }),
    };
  });
  assert.equal(code, 200);
  assert.deepEqual(out, { scores: [3] });
  const [bad] = await handle(req, env, good, async () => ({
    ok: false,
    status: 429,
  }));
  assert.equal(bad, 502);
});
test("Vercel entry rejects invalid token via Firebase Admin", async () => {
  Object.assign(process.env, env);
  let code = 0;
  await handler(req, {
    setHeader() {},
    end() {
      code = this.statusCode;
    },
  });
  assert.equal(code, 401);
});
import { createServer } from "node:http";
test("real node http server: GET, POST, unsupported methods, no identity leak", async (t) => {
  const server = createServer(handler);
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  t.after(() => server.close());
  const url = "http://127.0.0.1:" + server.address().port + "/api/doona";
  const health = await fetch(url);
  assert.deepEqual(await health.json(), { ok: true, version: "0.1.2" });
  const post = await fetch(url, { method: "POST", body: '{"check":true}' });
  assert.equal(post.status, 401);
  assert.ok((await post.json()).error);
  assert.equal((await fetch(url, { method: "PUT" })).status, 405);
});
test("body parser failures are contained", async () => {
  let code = 0;
  await handler(
    {
      method: "POST",
      get body() {
        throw Error("bad json");
      },
    },
    {
      setHeader() {},
      end() {
        code = this.statusCode;
      },
    },
  );
  assert.equal(code, 400);
});
