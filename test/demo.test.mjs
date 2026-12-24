// Public demo mode: open to anyone, so it must not write anything or call the AI model.
import test from "node:test";
import assert from "node:assert/strict";

process.env.DEMO = "1";
process.env.DATA_DIR = "does-not-exist";
const load = (n) => import(`../site/api/${n}.js`);
const [menu, print, rotation, read] = await Promise.all(["jidelak", "tisk", "rotace", "precti"].map(load));
const post = (body, ip = "1.1.1.1", method = "POST") => new Request("http://localhost/api/x", { method, headers: { "x-real-ip": ip }, body: JSON.stringify(body) });

test("serves the sample menu without a key", async () => {
  const r = await menu.GET(new Request("http://localhost/api/jidelak"));
  assert.equal(r.status, 200);
  assert.equal((await r.json()).demo, true);
});

test("blocks everything that writes or prints", async () => {
  assert.equal((await menu.PUT(post({}, "", "PUT"))).status, 403);
  assert.equal((await rotation.POST(post({}))).status, 403);
  assert.equal((await print.POST(post({}))).status, 403);
  assert.equal((await print.GET(new Request("http://localhost/api/tisk"))).status, 403);
});

test("never calls the AI model", async () => {
  let calls = 0;
  globalThis.fetch = async () => { calls++; return Response.json({}); };
  assert.equal((await read.POST(post({ text: "soup 45" }))).status, 403);
  assert.equal(calls, 0);
});
