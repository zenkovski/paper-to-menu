import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";

export const SEKCE = ["polevky", "hlavni", "minutky", "prilohy"];
// vzor = první jídelák, dalsi = jídla, která na něm nejsou, ale v rotaci už čekají.
const { rotace: dalsi, ...prvni } = JSON.parse(readFileSync(new URL("./vzor.json", import.meta.url), "utf8"));
export const vzor = prvni;
export const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
export const chyba = (text, status) => json({ chyba: text }, status);
const hash = (s) => createHash("sha256").update(s).digest();

// Veřejná ukázka: bez klíče, ale na serveru se nesmí nic zapsat ani přečíst z úložiště.
export const UKAZKA = process.env.DEMO === "1";

// Obalí funkci: ověří klíč z QR kódu a zachytí chyby. V ukázce pustí jen funkce označené vUkazce.
export const chranene = (fn, vUkazce = false) => async (req) => {
  try {
    if (UKAZKA) return vUkazce ? await fn(req) : chyba("Tohle v ukázce nejde.", 403);
    const klic = process.env.PRISTUP;
    if (!klic || !timingSafeEqual(hash(req.headers.get("x-klic") || ""), hash(klic))) return chyba("Načti QR kód z kuchyně.", 401);
    return await fn(req);
  } catch (e) {
    console.error(e);
    return chyba("Něco se pokazilo. Zkus to znovu.", 500);
  }
};

export function spatneJidlo([gram, nazev, cena]) {
  if (typeof gram !== "string" || gram.length > 12 || typeof nazev !== "string" || !nazev.trim() || nazev.length > 160) return "Některé jídlo nemá název.";
  if (!Number.isInteger(cena) || cena < 1 || cena > 5000) return `Chybí cena: ${nazev}`;
}

// Rotace jídel. Dokud ji hospoda neuložila celou (uplna), doplní se ze vzoru.
export function katalog(stav) {
  if (stav?.uplna) return Object.values(stav.jidla);
  const m = {};
  for (const s of SEKCE) for (const [gram, nazev, cena] of [...vzor[s], ...(dalsi[s] || [])]) m[nazev] = { nazev, sekce: s, gram, cena };
  return Object.values({ ...m, ...stav?.jidla });
}

export const DEN = /^\d{4}-\d\d-\d\d$/;

export function zkontroluj(d) {
  if (!d || !DEN.test(d.datum)) return "Vyber den.";
  let pocet = 0;
  for (const s of SEKCE) {
    if (!Array.isArray(d[s]) || d[s].length > 40) return "Špatný seznam jídel.";
    for (const r of d[s]) {
      const problem = spatneJidlo(Array.isArray(r) ? r : []);
      if (problem) return problem;
      pocet++;
    }
  }
  if (!pocet) return "Jídelák je prázdný.";
  if (!Array.isArray(d.poznamky) || d.poznamky.length > 4 || d.poznamky.some((p) => typeof p !== "string" || p.length > 60)) return "Poznámky dole jsou moc dlouhé.";
}
