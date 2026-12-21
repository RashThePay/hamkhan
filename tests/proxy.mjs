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
test("Vercel entry rejects invalid token via jose", async () => {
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
  assert.deepEqual(await health.json(), { ok: true, version: "0.1.4" });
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
import { verify } from "../api/doona.js";
import { SignJWT, generateKeyPair } from "jose";
test("Firebase format verification including owner, provider, issuer and time checks", async () => {
  const { privateKey, publicKey } = await generateKeyPair("RS256");
  const now = Math.floor(Date.now() / 1000);
  const sign = (changes) =>
    new SignJWT({
      sub: "user",
      firebase: { sign_in_provider: "google.com" },
      iss: "https://securetoken.google.com/project",
      aud: "project",
      iat: now,
      auth_time: now - 5,
      exp: now + 600,
      ...changes,
    })
      .setProtectedHeader({ alg: "RS256", kid: "test" })
      .sign(privateKey);
  const check = async (changes) =>
    handle(
      {
        ...req,
        headers: { authorization: "Bearer " + (await sign(changes)) },
        body: { check: true },
      },
      env,
      (token, id) => verify(token, id, publicKey),
      () => assert.fail(),
    );
  assert.equal((await check({}))[0], 200);
  for (const change of [
    { exp: now - 1 },
    { iat: now + 600 },
    { auth_time: now + 600 },
    { iss: "other" },
    { aud: "other" },
    { sub: "" },
  ])
    assert.equal((await check(change))[0], 401);
  for (const change of [
    { sub: "other" },
    { firebase: { sign_in_provider: "password" } },
  ])
    assert.equal((await check(change))[0], 403);
});
test("model reply variants and exact error diagnostics", async () => {
  for (const model of ["gpt-6-luna", "gpt-oss-120b", "claude-haiku-5-5"]) {
    const input = { ...req, body: { ...req.body, model } };
    for (const [content, code] of [
      ["[2]", undefined],
      ['{"scores":[۲,]}', undefined],
      ['```json\n{"scores":[2]}\n```', undefined],
      [[{ type: "text", text: '{"scores":[2]}' }], undefined],
      ['<think>thinking</think>{"scores":[2]}', undefined],
      ['{"scores":[2,3]}', "MODEL_COUNT"],
      ["", "MODEL_EMPTY"],
      ["[9]", "MODEL_RANGE"],
      ['{"scores":[', "MODEL_JSON"],
    ]) {
      const [status, result] = await handle(input, env, good, async () =>
        Response.json({ choices: [{ message: { content } }] }),
      );
      assert.equal(status, code ? 502 : 200);
      assert.equal(result.code, code);
      if (!code) assert.deepEqual(result.scores, [2]);
    }
    for (const [res, code] of [
      [new Response("html"), "DOONA_JSON"],
      [new Response("", { status: 429 }), "DOONA_HTTP_429"],
      [
        Response.json({ choices: [{ finish_reason: "length" }] }),
        "MODEL_LENGTH",
      ],
    ]) {
      const [, out] = await handle(input, env, good, async () => res);
      assert.equal(out.code, code);
      assert.equal(out.model, model);
    }
  }
});
