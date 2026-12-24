// Runs the API functions directly, with a temporary folder instead of cloud storage. No network needed.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "menu-"));
process.env.PRISTUP = "test-key";
const load = (n) => import(`../site/api/${n}.js`);
const [menu, print, rotation] = await Promise.all(["jidelak", "tisk", "rotace"].map(load));
const req = (path, body, method = body ? "POST" : "GET", key = "test-key") =>
  new Request("http://localhost/api/" + path, { method, headers: { "X-Klic": key }, body: body && JSON.stringify(body) });

test("rejects a missing or wrong key", async () => {
  for (const key of ["", "wrong"]) for (const m of [menu, print]) assert.equal((await m.GET(req("x", null, "GET", key))).status, 401);
  assert.equal((await print.POST(req("tisk", { hotovo: "x" }, "POST", "wrong"))).status, 401);
});

test("saves a menu, keeps it in the history and blocks stale overwrites", async () => {
  const s = await (await menu.GET(req("jidelak"))).json();
  const jidelak = { ...s.jidelak, datum: "2026-01-06" };
  assert.equal((await menu.PUT(req("jidelak", { jidelak, zaklad: s.id, fotky: [] }, "PUT"))).status, 200);
  assert.deepEqual((await (await menu.GET(req("jidelak"))).json()).dny, ["2026-01-06"]);
  assert.equal((await (await menu.GET(req("jidelak?den=2026-01-06"))).json()).jidelak.datum, "2026-01-06");
  assert.equal((await menu.PUT(req("jidelak", { jidelak, zaklad: s.id, fotky: [] }, "PUT"))).status, 409);
});

test("refuses a dish without a price", async () => {
  const s = await (await menu.GET(req("jidelak"))).json();
  const jidelak = { ...s.jidelak, hlavni: [["150g", "Dish", null]] };
  assert.equal((await menu.PUT(req("jidelak", { jidelak, zaklad: s.id, fotky: [] }, "PUT"))).status, 400);
});

test("offers more dishes in the rotation than on the first menu", async () => {
  const s = await (await menu.GET(req("jidelak"))).json(), names = s.katalog.map((d) => d.nazev);
  assert.equal(names.length, 51);
  assert.equal(new Set(names).size, 51);
  assert.equal(s.jidelak.rotace, undefined);
});

test("adds and removes a dish in the rotation", async () => {
  const add = await (await rotation.POST(req("rotace", { jidla: [{ sekce: "hlavni", gram: "150g", nazev: "Test dish", cena: 100 }] }))).json();
  assert.ok(add.katalog.some((d) => d.nazev === "Test dish"));
  const del = await (await rotation.POST(req("rotace", { smazat: ["Test dish"] }))).json();
  assert.ok(!del.katalog.some((d) => d.nazev === "Test dish"));
});

test("phone print job reaches the PC once and is acknowledged", async () => {
  const { jidelak } = await (await menu.GET(req("jidelak"))).json();
  for (const kusu of [0, 31, 1.5]) assert.equal((await print.POST(req("tisk", { jidelak, kusu }))).status, 400);
  await print.GET(req("tisk?pc=1"));
  assert.equal((await (await print.GET(req("tisk?stav=1"))).json()).pc, true);
  const { id } = await (await print.POST(req("tisk", { jidelak, kusu: 3 }))).json();
  const job = (await (await print.GET(req("tisk"))).json()).uloha;
  assert.deepEqual([job.id, job.kusu, job.stav], [id, 3, "ceka"]);
  await print.POST(req("tisk", { hotovo: id }));
  assert.equal((await (await print.GET(req("tisk"))).json()).uloha.stav, "vytisteno");
});
