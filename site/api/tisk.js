import { json, chyba, telo, chranene, zkontroluj } from "../lib/spolecne.js";
import { mezipamet } from "../lib/pamet.js";

// Tisk z mobilu přes počítač v hospodě. Úloha žije jen 60 vteřin, aby se nic nevytisklo pozdě a samo.
// Je v mezipaměti Vercelu, ne v Blobu: počítač se ptá každých 8 vteřin a Blob má na dotazy malý měsíční limit.
const KLIC = "tisk-uloha", ZIVOT = 60;

// Počítač se asi jednou za 40 vteřin ohlásí (?pc=1). Podle toho mobil hned ví, jestli je na druhé straně někdo, kdo tiskne.
export const GET = chranene(async (req) => {
  const c = await mezipamet(), p = new URL(req.url).searchParams, u = await c.get(KLIC);
  if (p.has("pc")) await c.set("tisk-pc", Date.now(), { ttl: 90 });
  return json({ ...(p.has("stav") && { pc: Date.now() - (await c.get("tisk-pc") || 0) < 90000 }), uloha: u && Date.now() - u.kdy < ZIVOT * 1000 ? u : null });
});

// Mobil pošle { jidelak }, počítač potvrdí { hotovo: id }.
export const POST = chranene(async (req) => {
  const { jidelak, hotovo, kusu = 1 } = await telo(req), c = await mezipamet();
  if (hotovo) {
    const u = await c.get(KLIC);
    if (u?.id === hotovo) await c.set(KLIC, { ...u, jidelak: null, stav: "vytisteno" }, { ttl: ZIVOT });
    return json({ ok: true });
  }
  const problem = Number.isInteger(kusu) && kusu >= 1 && kusu <= 30 ? zkontroluj(jidelak) : "Počet kusů musí být 1 až 30.";
  if (problem) return chyba(problem, 400);
  const id = crypto.randomUUID();
  await c.set(KLIC, { id, jidelak, kusu, stav: "ceka", kdy: Date.now() }, { ttl: ZIVOT });
  return json({ id });
});
