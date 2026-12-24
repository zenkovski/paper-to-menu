import { SEKCE, DEN, MAX_ROTACE, UKAZKA, vzor, json, chyba, telo, chranene, katalog, zkontroluj } from "../lib/spolecne.js";
import { cti, pis } from "../lib/uloziste.js";

// GET = aktuální jídelák, GET ?den=RRRR-MM-DD = jeden den z historie i s fotkami papírku.
export const GET = chranene(async (req) => {
  if (UKAZKA) return json({ demo: true, jidelak: vzor, katalog: katalog(null) });
  const den = new URL(req.url).searchParams.get("den");
  if (den) {
    const h = DEN.test(den) && await cti(`historie/${den}.json`);
    return h ? json(h) : chyba("Tenhle den tu není.", 404);
  }
  const stav = await cti("stav.json");
  return json({ id: stav?.id || "", jidelak: stav?.jidelak || vzor, dny: stav?.dny || [], katalog: katalog(stav) });
}, true);

export const PUT = chranene(async (req) => {
  const { jidelak: d, zaklad, fotky } = await telo(req);
  const problem = zkontroluj(d);
  if (problem) return chyba(problem, 400);
  if (!Array.isArray(fotky) || fotky.length > 3 || fotky.some((f) => typeof f !== "string" || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(f) || f.length > 1e6)) return chyba("Fotka je moc velká.", 400);
  const stav = await cti("stav.json");
  if ((stav?.id || "") !== zaklad) return chyba("Někdo mezitím uložil jiný jídelák. Dej Zrušit a zkus to znovu.", 409);
  const cisty = { datum: d.datum, ...Object.fromEntries(SEKCE.map((s) => [s, d[s].map((r) => r.slice(0, 3))])), poznamky: d.poznamky };
  const drive = await cti(`historie/${d.datum}.json`);
  const jidla = new Map(katalog(stav).map((j) => [j.nazev, j]));
  // Plná rotace nová jídla nepřidá, jídelák se ale uloží vždycky.
  for (const s of SEKCE) for (const [gram, nazev, cena] of cisty[s]) if (jidla.has(nazev) || jidla.size < MAX_ROTACE) jidla.set(nazev, { nazev, sekce: s, gram, cena });
  await pis(`historie/${d.datum}.json`, { jidelak: cisty, fotky: [...(drive?.fotky || []), ...fotky].slice(-3) });
  await pis("stav.json", { id: crypto.randomUUID(), jidelak: cisty, jidla: Object.fromEntries(jidla), uplna: true, dny: [...new Set([d.datum, ...(stav?.dny || [])])].sort().reverse() });
  return json({ ok: true });
});
