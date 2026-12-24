// Veřejná ukázka (server má DEMO=1): vše se ukládá jen do prohlížeče návštěvníka, server nic nezapisuje.
// Den po první změně se ukázka sama vrátí na začátek, aby nezůstala rozházená nebo prázdná.
// Odpovídá na stejné dotazy jako api/jidelak.js a api/rotace.js, takže zbytek appky o ukázce neví.
const MISTO = "ukazka", DEN = 864e5;
let vzor = null;
const dnes = () => new Date().toLocaleDateString("sv-SE");
const cti = () => { try { return JSON.parse(localStorage.getItem(MISTO)); } catch { return null; } };
function pis(data) {
  try { localStorage.setItem(MISTO, JSON.stringify(data)); }
  catch { // plno: fotky papírků zahodit, jídla nechat
    for (const h of Object.values(data.historie)) h.fotky = [];
    try { localStorage.setItem(MISTO, JSON.stringify(data)); } catch {}
  }
}
const ven = ({ id, jidelak, dny, katalog }) => ({ id, jidelak, dny, katalog });

function aktualni() {
  let s = cti();
  if (!s?.zmeneno || Date.now() - s.zmeneno >= DEN) { // bez změn se bere vždycky čerstvý vzor
    const jidelak = { ...vzor.jidelak, datum: dnes() };
    s = { id: "vzor-" + dnes(), jidelak, dny: [jidelak.datum], katalog: vzor.katalog, historie: { [jidelak.datum]: { jidelak, fotky: [] } } };
    pis(s);
  }
  return s;
}

export const zacniZnovu = () => localStorage.removeItem(MISTO);

export function pripravUkazku(zeServeru) {
  vzor = zeServeru;
  return ven(aktualni());
}

// AI v ukázce neběží: ukázkový papírek má výsledek uložený v sample-note.json, jiný vstup se odmítne.
async function papirek(data) {
  if (!data.ukazkovy) throw new Error("Tohle v ukázce nejde.");
  const zitra = new Date(); zitra.setDate(zitra.getDate() + 1);
  return { datum: zitra.toLocaleDateString("sv-SE"), jidla: await (await fetch("/sample-note.json")).json() };
}

export async function ukazka(cesta, data) {
  if (cesta === "precti") return papirek(data);
  const s = aktualni(), den = cesta.match(/^jidelak\?den=(.+)$/)?.[1];
  if (den) { if (!s.historie[den]) throw new Error("Tenhle den tu není."); return s.historie[den]; }
  if (cesta === "jidelak" && !data) return ven(s);
  const jidla = new Map(s.katalog.map((j) => [j.nazev, j]));
  if (cesta === "jidelak") {
    const d = data.jidelak;
    for (const sekce of ["polevky", "hlavni", "minutky", "prilohy"]) for (const [gram, nazev, cena] of d[sekce]) jidla.set(nazev, { nazev, sekce, gram, cena });
    s.historie[d.datum] = { jidelak: d, fotky: [...(s.historie[d.datum]?.fotky || []), ...data.fotky].slice(-3) };
    Object.assign(s, { id: String(Date.now()), jidelak: d, dny: Object.keys(s.historie).sort().reverse() });
  } else if (cesta === "rotace") {
    for (const n of data.smazat || []) jidla.delete(n);
    for (const j of data.jidla || []) jidla.set(j.nazev, j);
  } else throw new Error("Tohle v ukázce nejde.");
  s.katalog = [...jidla.values()];
  s.zmeneno ||= Date.now();
  pis(s);
  return cesta === "rotace" ? { katalog: s.katalog } : { ok: true };
}
