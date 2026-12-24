// Input limits, the access key and the AI spending cap. Temporary folder instead of storage, fake AI: no network needed.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as list from "../site/list.js";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "menu-"));
process.env.PRISTUP = "test-key";
const [menu, print, rotation, read] = await Promise.all(["jidelak", "tisk", "rotace", "precti"].map((n) => import(`../site/api/${n}.js`)));
const req = (body, method = "POST", key = "test-key") =>
  new Request("http://localhost/api/x", { method, headers: { "X-Klic": key }, body: typeof body === "string" ? body : JSON.stringify(body) });
const current = async () => (await menu.GET(new Request("http://localhost/api/jidelak", { headers: { "X-Klic": "test-key" } }))).json();
const save = async (change, fotky = []) => { const s = await current(); return menu.PUT(req({ jidelak: { ...s.jidelak, datum: "2026-01-06", ...change }, zaklad: s.id, fotky }, "PUT")); };

let calls = [], answer = { datum: null, jidla: [] };
globalThis.fetch = async (url, init) => { calls.push(JSON.parse(init.body)); return Response.json({ choices: [{ message: { content: JSON.stringify(answer) } }] }); };
const reading = (body, key) => { calls = []; return read.POST(req(body, "POST", key)); };

test("the key is checked first, on every function", async () => {
  for (const [fn, method] of [[menu.PUT, "PUT"], [print.POST, "POST"], [rotation.POST, "POST"], [read.POST, "POST"]])
    for (const key of ["", "wrong"]) assert.equal((await fn(req("{broken", method, key))).status, 401);
  assert.equal(calls.length, 0);
});

test("the example key from .env.example does not open the app", async () => {
  process.env.PRISTUP = "change-me-to-a-long-random-string";
  const r = await rotation.POST(req({}, "POST", process.env.PRISTUP));
  process.env.PRISTUP = "test-key";
  assert.equal(r.status, 401);
});

test("an unreadable body gets a clear 400", async () => {
  for (const [fn, method] of [[menu.PUT, "PUT"], [print.POST, "POST"], [rotation.POST, "POST"], [read.POST, "POST"]])
    for (const body of ["{broken", "null", '"text"']) assert.equal((await fn(req(body, method))).status, 400, body);
});

test("reads a dictated menu and an edit of a finished one", async () => {
  answer = { datum: null, jidla: [{ radek: "Dish 145", nazev: "Dish", sekce: "hlavni", cena: 145, jiste: true }] };
  const r = await (await reading({ text: "Dish 145" })).json();
  assert.deepEqual([r.jidla[0].nazev, r.jidla[0].cena], ["Dish", 145]);
  const rows = [{ sekce: "hlavni", gram: "150g", nazev: "Dish", cena: 145 }, { sekce: "hlavni", gram: "", nazev: "", cena: null }]; // a row still being typed
  assert.equal((await reading({ text: "Dish 150", stavajici: rows })).status, 200);
  assert.equal(calls.length, 1);
});

test("oversized or odd input never reaches the AI", async () => {
  const row = { sekce: "hlavni", gram: "150g", nazev: "Dish", cena: 100 };
  for (const body of [
    { text: "x".repeat(8001) }, { obrazek: "data:image/jpeg;base64," + "A".repeat(4e6) }, {},
    { text: "ok", stavajici: [{ ...row, nazev: "x".repeat(100_000) }] }, { text: "ok", stavajici: [{ ...row, gram: "x".repeat(100_000) }] },
    { text: "ok", stavajici: [{ ...row, sekce: "x".repeat(100_000) }] }, { text: "ok", stavajici: [{ ...row, cena: "x".repeat(100_000) }] }, { text: "ok", stavajici: [null] },
  ]) {
    assert.equal((await reading(body)).status, 400, JSON.stringify(body).slice(0, 80));
    assert.equal(calls.length, 0);
  }
});

test("a date that does not exist is dropped or refused", async () => {
  const month = new Date().toISOString().slice(0, 8);
  answer = { datum: month + "32", jidla: [{ nazev: "Dish", radek: "Dish", sekce: "hlavni" }] };
  assert.equal((await (await reading({ text: "Dish" })).json()).datum, null);
  for (const datum of ["2026-13-45", "2026-02-30", ["2026-01-06"]]) {
    assert.equal((await save({ datum })).status, 400, String(datum));
    assert.equal((await print.POST(req({ jidelak: { ...(await current()).jidelak, datum } }))).status, 400, String(datum));
  }
});

test("only the known columns and real photos are stored", async () => {
  const photo = "data:image/jpeg;base64," + "A".repeat(1.2e6);
  assert.equal((await save({}, [photo])).status, 400);
  assert.equal((await save({}, [[photo]])).status, 400);
  assert.equal((await save({ hlavni: [["150g", "Dish", 100, "x".repeat(1000)]] }, ["data:image/jpeg;base64,AAAA"])).status, 200);
  assert.deepEqual((await current()).jidelak.hlavni, [["150g", "Dish", 100]]);
});

test("a full rotation can still be edited and saving a menu does not overfill it", async () => {
  const dish = (i) => ({ sekce: "minutky", gram: "150g", nazev: `Dish ${i}`, cena: 100 });
  const size = (await current()).katalog.length;
  for (let i = size; i < 400; i += 100) assert.equal((await rotation.POST(req({ jidla: Array.from({ length: Math.min(100, 400 - i) }, (_, k) => dish(i + k)) }))).status, 200);
  assert.equal((await rotation.POST(req({ jidla: [dish("one too many")] }))).status, 400);
  assert.equal((await save({ hlavni: Array.from({ length: 5 }, (_, i) => ["150g", `New ${i}`, 100]) })).status, 200);
  assert.equal((await current()).katalog.length, 400);
  assert.equal((await rotation.POST(req({ smazat: ["Dish 399"] }))).status, 200);
  assert.equal((await current()).katalog.length, 399);
});

test("the printed page shows typed text as text", async () => {
  const a4 = { style: {}, querySelectorAll: () => [] }, el = { innerHTML: "", firstElementChild: a4, querySelectorAll: () => [] };
  const x = `<i title="a">&'`, bezpecne = "&#60;i title=&#34;a&#34;&#62;&#38;&#39;";
  await list.vykresli(el, { datum: "2026-01-06", polevky: [[x, x, 45]], hlavni: [["150g", `Dish, ${x}`, 100]], minutky: [], prilohy: [], poznamky: [x] });
  assert.ok(!el.innerHTML.includes("<i "));
  assert.ok(el.innerHTML.split(bezpecne).length >= 5);
});

test("only a plain key may go into the printer setup file", () => {
  for (const k of ["test-key", "aZ09_-.~=/", "a".repeat(64)]) assert.equal(list.bezpecnyKlic?.(k), true, k);
  for (const k of ["", 'a"b', "a%b", "a b", "a\r\nb", "a&b", "a|b", "a^b", "a>b", "a".repeat(500)]) assert.equal(list.bezpecnyKlic?.(k), false, k);
});

test("AI reading stops at the hourly limit and does not call the model any more", async () => {
  answer = { datum: null, jidla: [] };
  let r;
  for (let i = 0; i < 200 && r?.status !== 429; i++) r = await reading({ text: "Dish" });
  assert.equal(r.status, 429);
  assert.equal(calls.length, 0);
});
