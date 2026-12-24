import { SEKCE, MAX_ROTACE, json, chyba, telo, chranene, katalog, spatneJidlo } from "../lib/spolecne.js";
import { cti, pis } from "../lib/uloziste.js";

// Uloží jídla do rotace. „smazat“ = názvy, které mají zmizet (i starý název při přejmenování).
export const POST = chranene(async (req) => {
  const { jidla: nova = [], smazat = [] } = await telo(req);
  if (!Array.isArray(nova) || nova.length > 100 || !Array.isArray(smazat)) return chyba("Tohle neumím uložit.", 400);
  for (const j of nova) {
    const problem = !j || !SEKCE.includes(j.sekce) ? "Tohle neumím uložit." : spatneJidlo([j.gram, j.nazev, j.cena]);
    if (problem) return chyba(problem, 400);
  }
  const stav = await cti("stav.json");
  const m = new Map(katalog(stav).map((j) => [j.nazev, j]));
  const predtim = m.size;
  for (const n of smazat) m.delete(n);
  for (const { gram, nazev, cena, sekce } of nova) m.set(nazev.trim(), { nazev: nazev.trim(), sekce, gram, cena });
  if (m.size > Math.max(MAX_ROTACE, predtim)) return chyba("Jídel v rotaci je moc. Nějaká smaž.", 400);
  await pis("stav.json", { id: "", dny: [], ...stav, jidla: Object.fromEntries(m), uplna: true });
  return json({ katalog: [...m.values()] });
});
