import { SEKCE, json, chyba, telo, chranene, katalog, platnyDen } from "../lib/spolecne.js";
import { cti } from "../lib/uloziste.js";
import { mezipamet } from "../lib/pamet.js";

export const config = { maxDuration: 60 };
const MODEL = "deepseek-v4.1-flash";
const AI_ZA_HODINU = 60; // hospoda čte pár papírků denně; víc by znamenalo, že klíč má někdo cizí
const DNY = ["neděle", "pondělí", "úterý", "středa", "čtvrtek", "pátek", "sobota"];
const dnes = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Prague" });
const posun = (iso, n) => new Date(Date.parse(iso + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);

// Je každé slovo z názvu jídla (před přílohou) poznat ve zdroji? Stačí začátek slova nebo zkratka „K.“
const bez = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
function sediNazev(nazev, zdroj) {
  const mam = bez(zdroj).match(/[a-z]+\.?/g) || [];
  return (bez(nazev.split(",")[0]).match(/[a-z]{3,}/g) || []).every((w) => mam.some((m) => m.endsWith(".") ? w.startsWith(m.slice(0, -1)) : m.length > 2 && m.slice(0, 4) === w.slice(0, 4)));
}

function zadani(jidla, stavajici) {
  const d = dnes();
  return `Jsi pomocník české hospody. Dostaneš fotku ručně psaného papírku NEBO přepis toho, co někdo řekl nahlas. Převeď to do JSON.

DNES je ${d} (${DNY[new Date(d + "T12:00:00Z").getUTCDay()]}), zítra ${posun(d, 1)}.

ZNÁMÁ JÍDLA (číslo | sekce | název):
${jidla.map((j, i) => `${i} | ${j.sekce} | ${j.nazev}`).join("\n")}

ZKRATKY: H. = hranolky (příloha za čárkou), T. = tatarka, K. na začátku = kuřecí, H.K. = houskový knedlík, B.K. = bramborový knedlík, br. = bramborový, vař. = vařené, vepř. = vepřový.

PRAVIDLA PRO JÍDLO:
- "radek" = přesný opis toho, co je napsáno nebo řečeno o tomhle jídle, včetně čísel.
- "znam" = číslo známého jídla, jen když sedí jídlo I PŘÍLOHA. Když má známé jídlo v názvu důležité slovo navíc, není to ono ("Svíčková" není "Sekaná svíčková"). Jinak null.
- "nazev" = celý český název s diakritikou ve tvaru "Jídlo, příloha". Oprav zjevné překlepy a chyby přepisu řeči. Nic si nevymýšlej. Neznámé slovo opiš, jak je.
- "sekce" = polevky | hlavni | minutky | prilohy. Neznámé teplé jídlo dej do hlavni.
- "gram" = množství, jen když je uvedené (např. "150g"), jinak "".
- "cena" = cena v Kč, jen když je uvedená. "4x" je počet kusů, NE cena. Jinak null.
- "jiste" = false, když je text zakrytý, nečitelný nebo nevíš, co znamená.
- Z fotky čti jen text psaný rukou. Tisk prosvítající z druhé strany, čmáranice a přeškrtnuté řádky vynech.
- Výplňová slova ("plácnu", "já nevím", "třeba") ignoruj. Když se mluvčí opraví, platí poslední verze.

DATUM: "datum" = den, na který jídelák je, jako RRRR-MM-DD. Jen když je výslovně uvedený (dnes, zítra, v pátek, 24. ...), jinak null. Nehádej.
${stavajici ? `
TEĎ SE OPRAVUJE HOTOVÝ JÍDELÁK (řádek | sekce | název | cena):
${stavajici.map((j, i) => `${i} | ${j.sekce} | ${j.nazev} | ${j.cena ?? "?"}`).join("\n")}

Vrať jen změny. U každé položky navíc "akce": "pridat" | "zmenit" | "smazat" a "cislo" = číslo řádku jídeláku (u pridat null). U "zmenit" vyplň nový celý "nazev" a jen to, co se mění; cena null = zůstává. Řádky, o kterých nebyla řeč, vůbec nevracej.
{"datum":null,"jidla":[{"akce":"zmenit","cislo":0,"radek":"","znam":null,"nazev":"","sekce":"","gram":"","cena":null,"jiste":true}]}` : `
Každé jídlo je jedna položka, pořadí zachovej.
{"datum":null,"jidla":[{"radek":"","znam":null,"nazev":"","sekce":"","gram":"","cena":null,"jiste":true}]}`}
Odpověz jen tímhle JSON.`;
}

// Řádek opravovaného jídeláku jde do zadání pro AI, takže má stejné meze jako uložené jídlo. Název a cena můžou ještě chybět.
const spatnyRadek = (j) => !j || !SEKCE.includes(j.sekce) || typeof j.nazev !== "string" || j.nazev.length > 160
  || (j.gram != null && (typeof j.gram !== "string" || j.gram.length > 12)) || (j.cena != null && !Number.isInteger(j.cena));

export const POST = chranene(async (req) => {
  const { obrazek, text, stavajici } = await telo(req);
  const jeFoto = typeof obrazek === "string";
  if (jeFoto ? !/^data:image\/jpeg;base64,/.test(obrazek) || obrazek.length > 4e6 : typeof text !== "string" || !text.trim() || text.length > 8000) return chyba("Tohle neumím přečíst.", 400);
  if (stavajici && (!Array.isArray(stavajici) || stavajici.length > 160 || stavajici.some(spatnyRadek))) return chyba("Tohle neumím přečíst.", 400);
  const c = await mezipamet(), hodina = "ai-" + Math.floor(Date.now() / 36e5), pocet = (await c.get(hodina) || 0) + 1;
  if (pocet > AI_ZA_HODINU) return chyba("Čtení bylo za poslední hodinu moc. Zkus to později, nebo jídla napiš ručně.", 429);
  await c.set(hodina, pocet, { ttl: 3600 });
  const jidla = katalog(await cti("stav.json"));
  let vysledek;
  try {
    const r = await fetch("https://ollama.com/v1/chat/completions", {
      method: "POST", signal: AbortSignal.timeout(50000),
      headers: { Authorization: "Bearer " + process.env.OLLAMA_API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ model: MODEL, reasoning_effort: "none", temperature: 0, max_tokens: 9000, response_format: { type: "json_object" },
        messages: [{ role: "system", content: zadani(jidla, stavajici) }, { role: "user", content: jeFoto ? [{ type: "text", text: "Přečti papírek." }, { type: "image_url", image_url: { url: obrazek } }] : text }] }),
    });
    if (!r.ok) throw new Error("model " + r.status);
    const t = (await r.json()).choices[0].message.content;
    vysledek = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
    if (!Array.isArray(vysledek.jidla)) throw new Error("spatny tvar");
  } catch (e) {
    console.error("precti:", e.message);
    return chyba("Nepovedlo se to přečíst. Zkus to znovu, nebo jídla napiš ručně.", 502);
  }
  let datum = platnyDen(vysledek.datum) ? vysledek.datum : null;
  // Pojistka: „zítra 24.“, když zítra není 24. -> radši se zeptáme.
  const zitra = jeFoto ? null : text.match(/\bz[ií]tra\b(?:\D{0,12}(\d{1,2})\.)?/i);
  if (zitra && (datum !== posun(dnes(), 1) || (zitra[1] && +zitra[1] !== +datum.slice(8)))) datum = null;
  if (datum && (datum < posun(dnes(), -1) || datum > posun(dnes(), 60))) datum = null;
  return json({ datum, jidla: vysledek.jidla.slice(0, 60).filter((p) => p && (p.nazev || p.radek || p.akce === "smazat")).map((p) => {
    const akce = stavajici && ["zmenit", "smazat"].includes(p.akce) && stavajici[p.cislo] ? p.akce : "pridat";
    const puvodni = akce === "pridat" ? null : stavajici[p.cislo];
    const radek = String(p.radek || "").slice(0, 160);
    const z = Number.isInteger(p.znam) ? jidla[p.znam] : undefined;
    // Ceně z modelu věříme, jen když to číslo ve zdroji opravdu je (a není to počet kusů ani gramáž).
    const cisla = ((jeFoto ? radek : text).replace(/\d+\s*(x|×|g|ml|ks)\b/gi, " ").match(/\d+/g) || []).map(Number);
    const uvedena = Number.isInteger(p.cena) && cisla.includes(p.cena) ? p.cena : null;
    const sekce = puvodni?.sekce || z?.sekce || (SEKCE.includes(p.sekce) ? p.sekce : "hlavni");
    return { akce, cislo: puvodni ? p.cislo : null, radek, sekce, nazev: z?.nazev || String(p.nazev || puvodni?.nazev || radek).slice(0, 160),
      gram: String(p.gram || puvodni?.gram || z?.gram || { polevky: "300ml", hlavni: "150g", minutky: "150g" }[sekce] || "").slice(0, 12),
      cena: uvedena ?? puvodni?.cena ?? z?.cena ?? null, overit: p.jiste === false || !z || !sediNazev(z.nazev, radek) };
  }) });
});
