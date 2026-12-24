// Vykreslí jídelní lístek a přizpůsobí písmo a mezery počtu jídel.
export const SEKCE = { polevky: "Polévky", hlavni: "Hlavní jídla", minutky: "Minutová jídla", prilohy: "Přílohy a deserty" };
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
// Klíč, který se smí vložit do souboru .bat: bez mezer, uvozovek a znaků, které příkazový řádek spouští.
export const bezpecnyKlic = (k) => /^[\w!#$()*+,\-./:;=?@[\]{}~]{1,200}$/.test(k);
export const datumCesky = (iso) => iso.split("-").reverse().map(Number).join(".");
const text = (s) => esc(s).replace(/\s*(\([\d,\s]+\))/g, " <small>$1</small>");

function radek([gram, nazev, cena]) {
  const m = nazev.match(/^(.*?),(?![\d,\s]*\))\s*(.*)$/s); // čárky v (1,3,7) nedělí
  const jidlo = m ? m[1] : nazev, pr = m && m[2] ? text(m[2]) : "";
  return `<div class=r><div class=g>${esc(gram)}</div><div class=t><div class=hl><div class=n><span>${text(jidlo)}${pr && `<em>, ${pr}</em>`}</span></div><div class=c>${esc(cena)},-</div></div>${pr && `<div class=pod>${pr}</div>`}</div></div>`;
}

export function vykresli(el, d) {
  const sekce = (k) => d[k].length ? `<section><h2><img src="/n_${k}.png" alt="${SEKCE[k]}"></h2>${d[k].map(radek).join("")}</section>` : "";
  el.innerHTML = `<div class=a4><img class=bg src="/pozadi_ciste.png" alt=""><time>${datumCesky(d.datum)}</time>
    <div class="sl s0">${sekce("polevky")}${sekce("hlavni")}</div><div class="sl s1">${sekce("minutky")}${sekce("prilohy")}</div>
    <ul>${d.poznamky.map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div>`;
  return Promise.all([...el.querySelectorAll("img")].map((i) => i.decode().catch(() => {}))).then(() => prizpusob(el.firstElementChild));
}

function prizpusob(a4) {
  const sl = [...a4.querySelectorAll(".sl")], ok = (e) => e.scrollHeight <= e.clientHeight;
  for (let f = 12; f >= 9; f -= 0.25) {
    a4.style.fontSize = f + "pt";
    a4.querySelectorAll(".r").forEach((x) => {
      x.classList.remove("dva");
      const n = x.querySelector(".n");
      if (x.querySelector(".pod") && n.offsetHeight > parseFloat(getComputedStyle(n).fontSize) * 1.6) x.classList.add("dva");
    });
    if (sl.every(ok)) break;
  }
  const vejde = sl.every(ok);
  for (const e of sl) for (let g = 1.5; vejde && g <= 4.5; g += 0.1) {
    e.style.setProperty("--gap", g + "mm");
    if (!ok(e)) { e.style.setProperty("--gap", g - 0.1 + "mm"); break; }
  }
  return vejde;
}
