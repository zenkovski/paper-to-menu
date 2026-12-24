import { SEKCE, esc, bezpecnyKlic, datumCesky, vykresli } from "/list.js";
import { txt, jazyk, prepniJazyk } from "/jazyk.js";

const app = document.getElementById("app"), tisk = document.getElementById("tisk");
const Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
let stav = null, u = null, minule = null; // stav = uložené, u = rozdělaný jídelák, minule = krok zpět
let naDomu = false, mikrofonPovolen = false;

// Klíč je v odkazu z QR kódu (#k=...). Zařízení si ho zapamatuje, až když ho server uzná: cizí odkaz tak nepřepíše dobrý klíč.
const odkaz = new URLSearchParams(location.hash.slice(1)), zOdkazu = odkaz.get("k");
const TISKARNA = odkaz.has("tisk"); // tenhle počítač tiskne, co pošlou z mobilu
const NASTAVIT = odkaz.has("tiskarna") || location.pathname === "/tisk"; // adresa /tisk: jednorázové zapnutí tisku na počítači v hospodě, v appce na to není tlačítko
addEventListener("hashchange", () => location.reload());
const zapamatujKlic = () => { if (zOdkazu) try { localStorage.setItem("klic", zOdkazu); } catch {} };
const klic = zOdkazu || (() => { try { return localStorage.getItem("klic") || ""; } catch { return ""; } })();

const iso = (posun = 0) => { const d = new Date(); d.setDate(d.getDate() + posun); return d.toLocaleDateString("sv-SE"); };
const den = (d) => jazyk === "en" ? new Date(d + "T12:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })
  : new Date(d + "T12:00").toLocaleDateString("cs-CZ", { weekday: "long" }) + " " + datumCesky(d);
const $ = (s, el = app) => el.querySelector(s);
const GRAM = { polevky: "300ml", hlavni: "150g", minutky: "150g", prilohy: "" };
const bezHacku = (t) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const DOTYK = matchMedia("(pointer: coarse)").matches; // mobil nebo tablet: jen tam je focení a mluvení
let schema = null; // stavba.js, jen ve veřejné ukázce
let demo = null; // veřejná ukázka: modul demo.js, ukládá se jen do prohlížeče
const kopie = (x) => JSON.parse(JSON.stringify(x));

async function api(cesta, metoda = "GET", data) {
  if (demo) try { return await demo.ukazka(cesta, data); } catch (e) { throw new Error(txt(e.message)); }
  let r;
  try { r = await fetch("/api/" + cesta, { method: metoda, headers: { "X-Klic": klic, ...(data && { "Content-Type": "application/json" }) }, body: data && JSON.stringify(data) }); }
  catch { throw new Error(txt("Nejde internet. Zkus to znovu.")); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(txt(j.chyba || "Něco se pokazilo. Zkus to znovu."));
  return j;
}

// „znovu“ nakreslí stejnou obrazovku v druhém jazyce. Bez ní se vlajka vypne (třeba když AI zrovna čte).
let prekresli = null;
function obraz(html, znovu = null) {
  naDomu = false; app.innerHTML = html; document.getElementById("stavba")?.remove(); scrollTo(0, 0); // patička je jen na úvodu
  prekresli = znovu; const v = document.getElementById("vlajka"); if (v) v.disabled = !znovu;
}

async function nacti(hlaska) {
  try {
    stav = await api("jidelak");
    if (stav.demo) { [demo, schema] = await Promise.all([import("/demo.js"), import("/stavba.js")]); stav = demo.pripravUkazku(stav); if (!localStorage.getItem("jazyk")) prepniJazyk(/^(cs|sk)/.test(navigator.language) ? "cs" : "en"); ukazListu(); }
    else zapamatujKlic();
    await domu(hlaska);
  }
  catch (e) {
    obraz(`<h1>${txt("Jídelák")}</h1><div class="stav zle" role=alert>${esc(e.message)}</div><button class="hl velke">${txt("Zkusit znovu")}</button>`);
    $("button").onclick = () => nacti();
  }
}

const tmavy = () => document.documentElement.dataset.tema === "dark";
function nastavTemu(t) { document.documentElement.dataset.tema = t; try { localStorage.setItem("tema", t); } catch {} }
try { if (localStorage.getItem("tema") === "dark") nastavTemu("dark"); } catch {}
const VLAJKY = {
  en: `<svg viewBox="0 0 60 30" aria-hidden=true><path fill="#012169" d="M0 0h60v30H0z"/><path stroke="#fff" stroke-width=6 d="m0 0 60 30m0-30L0 30"/><path stroke="#c8102e" stroke-width=2.5 d="m0 0 60 30m0-30L0 30"/><path stroke="#fff" stroke-width=10 d="M30 0v30M0 15h60"/><path stroke="#c8102e" stroke-width=6 d="M30 0v30M0 15h60"/></svg>English`,
  cs: `<svg viewBox="0 0 60 30" aria-hidden=true><path fill="#fff" d="M0 0h60v15H0z"/><path fill="#d7141a" d="M0 15h60v15H0z"/><path fill="#11457e" d="m0 0 30 15L0 30z"/></svg>Česky`,
};
function ukazListu() {
  const p = document.getElementById("ukazka") || document.createElement("aside"), jiny = jazyk === "en" ? "cs" : "en"; p.id = "ukazka";
  p.innerHTML = `<p>${txt("Ukázka s vymyšlenými jídly. Změny zůstanou jen u tebe a za 24 hodin se smažou. Čtení přes AI je tu vypnuté.")}</p>
    <div><a class=btn href="https://github.com/zenkovski/paper-to-menu">${schema.ikona("github-logo")}GitHub</a><button id=vychozi>${txt("Obnovit jídelák")}</button><button id=tema aria-label="${txt(tmavy() ? "Světlý režim" : "Tmavý režim")}" title="${txt(tmavy() ? "Světlý režim" : "Tmavý režim")}">${schema.ikona(tmavy() ? "sun" : "moon")}</button><button id=vlajka lang=${jiny}>${VLAJKY[jiny]}</button></div>`;
  document.body.prepend(p); document.title = txt("Jídelák");
  $("#vychozi", p).onclick = () => { if (confirm(txt("Smazat tvoje změny a vrátit výchozí jídelák?"))) { demo.zacniZnovu(); location.reload(); } };
  $("#tema", p).onclick = () => { const vypnuta = $("#vlajka", p).disabled; nastavTemu(tmavy() ? "light" : "dark"); ukazListu(); $("#vlajka", p).disabled = vypnuta; $("#tema", p).focus({ preventScroll: true }); };
  $("#vlajka", p).onclick = () => { const znovu = prekresli; prepniJazyk(jiny); ukazListu(); znovu(); $("#vlajka", p).focus({ preventScroll: true }); };
}

function zmensi(ram) {
  const a4 = ram.querySelector(".a4"); if (!a4) return;
  const k = ram.clientWidth / a4.offsetWidth;
  a4.style.transform = `scale(${k})`; ram.style.height = a4.offsetHeight * k + "px";
}
// Klepnutí jinam seznam jídel zavře.
document.addEventListener("click", (e) => app.querySelectorAll(".nabidka:not([hidden])").forEach((n) => { if (!n.parentElement.contains(e.target)) { n.hidden = true; n.previousElementSibling.setAttribute("aria-expanded", false); } }));
addEventListener("resize", () => document.querySelectorAll(".nahled").forEach(zmensi));

async function pripravTisk(d) { // mimo obrazovku, aby šlo změřit písmo
  tisk.style.cssText = "display:block;position:absolute;left:-9999px;top:0";
  const vejde = await vykresli(tisk, d); tisk.style.cssText = "";
  return vejde;
}
async function nahled(d) { await pripravTisk(d); const r = $(".nahled"); if (r) { await vykresli(r, d); zmensi(r); } }

const FOTO = () => `<label class="btn hl velke">${txt("Vyfotit papírek")}<input type=file accept="image/*" capture=environment></label>`;
function fotky(fn) { app.querySelectorAll("input[type=file]").forEach((i) => i.onchange = () => i.files[0] && fn(i.files[0])); }

async function domu(hlaska = "") {
  u = null;
  const d = stav.jidelak, ok = d.datum === iso(), pristi = d.datum > iso();
  obraz(`<h1>${txt("Jídelák")}: ${den(d.datum)}</h1>
    <div class="stav ${ok || pristi ? "" : "pozor"}" role=status>${esc(hlaska)} ${ok ? txt("Tohle je dnešní jídelák.") : pristi ? txt("Tohle je jídelák na příští dny.") : txt(txt("Pozor, tohle je starý jídelák. Dnes je {0}."), den(iso()))}</div>
    <div class=domu><div class=akce>
      ${TLACITKA()}
      ${demo && DOTYK ? `<button class="hl velke" id=zkusit>${txt("Zkusit čtení papírku")}</button>` : ""}
      <button class=velke id=opravit>${txt("Přidat nebo upravit")}</button>
      ${DOTYK ? `<button class=velke id=novy>${txt("Nový jídelák")}</button><button class=maly id=historie>${txt("Starší jídeláky")}</button>` : `<h2>${txt("Nový jídelák")}</h2><button class="hl velke" id=rotace>${txt("Rotace jídel")}</button>
      <h2>${txt("Dřívější dny")}</h2><button id=historie>${txt("Ukázat starší jídeláky")}</button>`}
      ${DOTYK ? "" : TISKARNA ? "<div class=stav>Tisk z mobilu je zapnutý. Nech tohle okno otevřené.</div>" : ""}
      ${DOTYK ? "" : `<div class=qr hidden><p><b>${txt("Jídelák v mobilu")}</b><br>${txt("Namiř na kód foťák.")}</p><div></div></div>`}
    </div><div class=nahled></div></div>${schema ? schema.proc() : ""}`, () => domu());
  naDomu = true;
  if (schema) { const f = document.createElement("footer"); f.id = "stavba"; f.innerHTML = schema.stavba(); app.after(f); }
  tlacitkaTisku(d);
  if (!DOTYK) ukazQr($(".qr"));
  if (demo && DOTYK) $("#zkusit").onclick = () => foto(false);
  $("#opravit").onclick = () => { zacni(d, d.datum < iso() ? null : d.datum); zeptejSeNaDen(() => editor(txt("Co dnes není, dej pryč. Co chybí, přidej."))); };
  if (DOTYK) $("#novy").onclick = () => demo ? rotace() : foto(false); else $("#rotace").onclick = () => rotace();
  $("#historie").onclick = historie;
  await nahled(d);
}

// Počítač tiskne rovnou. Mobil pošle jídelák počítači v hospodě a ten ho vytiskne.
const TLACITKA = () => `<button class="hl velke" id=vytisknout>${txt("Vytisknout")}</button>${DOTYK ? "<div class=stav id=tiskstav role=status></div>" : ""}`;
function tlacitkaTisku(d) {
  const b = $("#vytisknout");
  b.onclick = () => DOTYK && !demo ? kolikKusu((kusu) => posliTisk(b, { jidelak: d, kusu })) : print();
}
// QR kód vzniká až tady v prohlížeči, protože je v něm klíč. Veřejný obrázek s klíčem na webu být nesmí.
async function ukazQr(el) {
  try {
    const { default: qrcode } = await import("/qr.js"), q = qrcode(0, "M");
    q.addData(demo ? location.origin : `${location.origin}/#k=${klic}`); q.make();
    el.lastElementChild.innerHTML = q.createSvgTag({ cellSize: 4, margin: 16, scalable: true, alt: txt("QR kód: otevřít jídelák v mobilu") }); el.hidden = false;
  } catch {}
}
function kolikKusu(fn) {
  const o = document.createElement("dialog"); let n = 1; app.append(o);
  o.innerHTML = `<h2>Kolik kusů?</h2><div class=kusy><button data-o=-1 aria-label="O jeden míň">−</button><b aria-live=polite></b><button data-o=1 aria-label="O jeden víc">+</button></div><button class="hl velke" id=tiskni>${txt("Vytisknout")}</button><button class=maly id=zavri>${txt("Zrušit")}</button>`;
  const ukaz = () => { $("b", o).textContent = n; o.querySelectorAll("[data-o]").forEach((b) => b.disabled = +b.dataset.o < 0 ? n <= 1 : n >= 30); };
  o.querySelectorAll("[data-o]").forEach((b) => b.onclick = () => { n += +b.dataset.o; ukaz(); });
  $("#tiskni", o).onclick = () => { o.close(); fn(n); };
  $("#zavri", o).onclick = () => o.close();
  o.onclose = () => o.remove();
  ukaz(); o.showModal(); $("#tiskni", o).focus();
}
async function posliTisk(b, data) {
  const st = $("#tiskstav"), rekni = (t, c = "") => { st.className = "stav " + c; st.textContent = t; };
  b.disabled = true; rekni("Posílám do počítače.", "pozor"); st.scrollIntoView({ block: "center" });
  try {
    const { pc } = await api("tisk?stav=1"), { id } = await api("tisk", "POST", data), konec = Date.now() + (pc ? 45000 : 14000);
    while (b.isConnected) {
      await new Promise((x) => setTimeout(x, 2000));
      const { uloha } = await api("tisk");
      if (uloha && uloha.id !== id) throw new Error("Mezitím tiskne někdo jiný. Zkus to za chvilku znovu.");
      if (uloha?.stav === "vytisteno") { rekni(`Počítač to poslal do tiskárny. Kusů: ${data.kusu}.`); break; }
      if (Date.now() > konec) throw new Error(pc ? "Počítač se neozval. Zkus to za chvilku znovu." : "Počítač v hospodě se neozval. Otevři na něm ikonu Jidelak.");
    }
  } catch (e) { rekni(e.message, "zle"); }
  b.disabled = false;
}

// Počítač v hospodě: každých 8 vteřin se podívá, jestli mobil neposlal jídelák k tisku.
let posledniTisk = "", kolo = 0;
async function hlidejTisk() {
  try {
    const { uloha } = await api(kolo++ % 5 ? "tisk" : "tisk?pc=1");
    if (uloha?.stav === "ceka" && uloha.id !== posledniTisk) {
      posledniTisk = uloha.id;
      const puvodni = tisk.innerHTML;
      await pripravTisk(uloha.jidelak);
      for (let i = 0; i < (uloha.kusu || 1); i++) { // každý kus zvlášť, aby je tiskárna nedala na jeden papír z obou stran
        if (i) await new Promise((x) => setTimeout(x, 1500));
        print();
        if (!i) await api("tisk", "POST", { hotovo: uloha.id }).catch(() => {});
      }
      tisk.innerHTML = puvodni;
    } else if (kolo > 450 && naDomu) return location.reload(); // asi po hodině si vezme novou verzi appky
  } catch {}
  setTimeout(hlidejTisk, 8000);
}

// Soubor ke stažení vytvoří na ploše ikonu, zapne ji po startu počítače a rovnou ji otevře. Jídelák z ní umí tisknout sám bez ptaní.
async function nastaveniTisku() {
  if (!klic) return obraz(`<h1>Zapnout tisk z mobilu</h1><div class="stav zle" role=alert>Tenhle prohlížeč jídelák ještě nezná. Otevři tuhle adresu v prohlížeči, ze kterého máš aplikaci Jídelák.</div>`);
  // Klíč se vloží do souboru, který si člověk spustí. Proto ho musí nejdřív uznat server a nesmí v něm být nic jako příkaz.
  try { if (!bezpecnyKlic(klic)) throw new Error("Odkaz není v pořádku. Načti QR kód z kuchyně."); await api("tisk?stav=1"); zapamatujKlic(); }
  catch (e) { return obraz(`<h1>Zapnout tisk z mobilu</h1><div class="stav zle" role=alert>${esc(e.message)}</div>`); }
  const url = `${location.origin}/#tisk=1&k=${klic}`;
  const bat = String.raw`@echo off
title Jidelak - nastaveni tisku
set "B=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%LocalAppData%\Google\Chrome\Application\chrome.exe"
if not exist "%B%" set "B=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if not exist "%B%" (echo Nenasel jsem Chrome ani Edge. & pause & exit /b 1)
set "D=%LocalAppData%\Jidelak"
if not exist "%D%" mkdir "%D%"
curl -s -f -o "%D%\ikona.ico" "${location.origin}/ikona.ico"
set "A=--app=${url} --user-data-dir=""%D%\profil"" --kiosk-printing --no-first-run --no-default-browser-check --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows"
powershell -NoProfile -Command "$n=New-Object -ComObject WScript.Network; $e=$n.EnumPrinterConnections(); $t=@(for($i=1;$i -lt $e.Count();$i+=2){$e.Item($i)}) | Where-Object {$_ -like '*HP*LaserJet*' -and $_ -notlike '*fax*'} | Select-Object -First 1; if($t){Set-ItemProperty 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Windows' LegacyDefaultPrinterMode 1; $n.SetDefaultPrinter($t); 'Tiskarna: '+$t}else{'POZOR: Tiskarnu HP jsem nenasel.'}"
set "KAM=Startup"
call :zastupce
set "KAM=Desktop"
call :zastupce
echo.
echo Hotovo. Ikona Jidelak je na plose. Okno Jidelak nech otevrene.
powershell -NoProfile -Command "$w=New-Object -ComObject WScript.Shell; Invoke-Item ($w.SpecialFolders.Item('Desktop')+'\Jidelak.lnk')"
echo.
pause
exit /b 0
:zastupce
powershell -NoProfile -Command "$w=New-Object -ComObject WScript.Shell; $s=$w.CreateShortcut($w.SpecialFolders.Item($env:KAM)+'\Jidelak.lnk'); $s.TargetPath=$env:B; $s.Arguments=$env:A.Replace([string][char]34+[char]34,[string][char]34); $s.IconLocation=$env:D+'\ikona.ico'; $s.Save()"
exit /b
`.replace(/\r?\n/g, "\r\n");
  obraz(`<h1>Zapnout tisk z mobilu</h1><p>Tohle udělej jen jednou, na počítači u tiskárny.</p>
    <ol class=kroky><li><button class=hl id=stahnout>Stáhnout</button></li><li>Otevři stažený soubor. Tiskárnu HP si najde sám.<br>Ptá se prohlížeč? Dej <b>Zachovat</b>.<br>Ptá se Windows? Dej <b>Další informace</b> a pak <b>Přesto spustit</b>.</li></ol>
    <div class="stav pozor" id=pripraven role=status>Čekám, až soubor otevřeš.</div>`);
  const st = $("#pripraven");
  (async function hlidej() {
    if (!st.isConnected) return;
    try { if ((await api("tisk?stav=1")).pc) { st.className = "stav"; st.textContent = "Hotovo. Teď zkus na mobilu Vytisknout."; } } catch {}
    setTimeout(hlidej, 4000);
  })();
  $("#stahnout").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([bat], { type: "application/octet-stream" })); a.download = "Jidelak-nastaveni.bat"; a.click(); };
}

function historie() {
  obraz(`<h1>${txt("Starší jídeláky")}</h1><div class=dny>${stav.dny.map((d) => `<button data-den=${d}>${den(d)}</button>`).join("") || `<p>${txt("Zatím tu nic není. Objeví se tu každý uložený den.")}</p>`}</div>
    <div class=lista><button id=zpet>${txt("Zpět")}</button></div>`, historie);
  $("#zpet").onclick = () => domu();
  app.querySelectorAll("[data-den]").forEach((b) => b.onclick = () => ukazDen(b.dataset.den));
}

async function ukazDen(d) {
  obraz(`<h1>${den(d)}</h1><div class="stav pozor" role=status>${txt("Načítám.")}</div>`);
  try {
    const h = await api("jidelak?den=" + d);
    obraz(`<h1>${den(d)}</h1><div class=domu><div class=akce>${TLACITKA()}<button id=znovu>${txt("Použít znovu na jiný den")}</button><button id=zpet>${txt("Zpět")}</button></div>
      <div><div class=nahled></div>${h.fotky.length ? `<h2>${txt("Fotka papírku")}</h2>${h.fotky.map((f) => `<img class=papir alt="${txt("Fotka papírku")}" src="${f}">`).join("")}` : ""}</div></div>`, () => ukazDen(d));
    tlacitkaTisku(h.jidelak);
    $("#znovu").onclick = () => { zacni(h.jidelak, null); zeptejSeNaDen(() => editor(txt("Zkontroluj jídla a ceny."))); };
    $("#zpet").onclick = historie;
    await nahled(h.jidelak);
  } catch (e) { obraz(`<h1>${den(d)}</h1><div class="stav zle" role=alert>${esc(e.message)}</div><button id=zpet>${txt("Zpět")}</button>`); $("#zpet").onclick = historie; }
}

function zacni(d, datum) {
  u = { datum, poznamky: [...d.poznamky], zaklad: stav.id, fotky: [] }; minule = null;
  for (const s in SEKCE) u[s] = d[s].map(([gram, nazev, cena]) => ({ gram, nazev, cena }));
}

// Kalendář na celý měsíc. Tečka = na ten den už je jídelák uložený.
function kalendar(el, vybrany, fn) {
  let [rok, mes] = (vybrany || iso()).split("-").map(Number);
  const kresliMesic = () => {
    const prvni = new Date(rok, mes - 1, 1, 12), dnu = new Date(rok, mes, 0).getDate(), dnes = iso(), ted = dnes.slice(0, 7), tento = `${rok}-${String(mes).padStart(2, "0")}`;
    el.innerHTML = `<div class=mesic><button data-m=-1 aria-label="${txt("Předchozí měsíc")}" ${tento <= ted ? "disabled" : ""}>‹</button><b aria-live=polite>${prvni.toLocaleDateString(jazyk === "en" ? "en-GB" : "cs-CZ", { month: "long", year: "numeric" })}</b><button data-m=1 aria-label="${txt("Další měsíc")}">›</button></div>
      <div class=mrizka>${(jazyk === "en" ? ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"] : ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"]).map((d) => `<span>${d}</span>`).join("")}${Array.from({ length: dnu }, (_, i) => {
        const d = `${tento}-${String(i + 1).padStart(2, "0")}`;
        return `<button data-den=${d} ${i ? "" : `class=zac${(prvni.getDay() + 6) % 7 + 1}`} ${d === vybrany ? "aria-pressed=true" : ""} ${d === dnes ? "aria-current=date" : ""} ${d < dnes && d !== vybrany ? "disabled" : ""} aria-label="${den(d)}${stav.dny.includes(d) ? txt(", už je uložený") : ""}">${i + 1}${stav.dny.includes(d) ? "<i></i>" : ""}</button>`;
      }).join("")}</div>${stav.dny.some((d) => d.startsWith(tento)) ? `<p><i></i> ${txt("Na ten den už je jídelák uložený.")}</p>` : ""}`;
    el.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => { const n = new Date(rok, mes - 1 + +b.dataset.m, 1); rok = n.getFullYear(); mes = n.getMonth() + 1; kresliMesic(); });
    el.querySelectorAll("[data-den]").forEach((b) => b.onclick = () => { vybrany = b.dataset.den; kresliMesic(); fn(vybrany); });
  };
  kresliMesic();
}

// Velký kalendář v okně. Otevře se až po kliknutí na datum, po výběru dne se sám zavře.
function oknoKalendar(vybrany, fn) {
  const o = document.createElement("dialog"); o.className = "oknokal"; o.setAttribute("aria-label", txt("Vyber den"));
  o.innerHTML = `<div class=kalendar></div><button class=maly>${txt("Zavřít")}</button>`; app.append(o);
  kalendar($(".kalendar", o), vybrany, (d) => { o.close(); fn(d); });
  o.lastElementChild.onclick = () => o.close();
  o.onclick = (e) => { if (e.target === o) o.close(); };
  o.onclose = () => o.remove();
  o.showModal();
}

function zeptejSeNaDen(dal) {
  if (u.datum) return dal();
  obraz(`<h1>${txt("Na který den to je?")}</h1><div class=akce>
    <button class="hl velke" data-d=${iso()}>${txt("Dnes")}, ${den(iso())}</button><button class="hl velke" data-d=${iso(1)}>${txt("Zítra")}, ${den(iso(1))}</button>
    <button id=jinyden>${txt("Jiný den")}</button></div>`, () => zeptejSeNaDen(dal));
  $("#jinyden").onclick = () => oknoKalendar(null, (d) => { u.datum = d; dal(); });
  app.querySelectorAll("[data-d]").forEach((b) => b.onclick = () => { u.datum = b.dataset.d; dal(); });
}

async function jpeg(soubor, max, q) {
  let b; try { b = await createImageBitmap(soubor, { imageOrientation: "from-image" }); } catch { throw new Error(txt("Tuhle fotku neumím otevřít. Zkus jinou.")); }
  const k = Math.min(1, max / Math.max(b.width, b.height)), c = document.createElement("canvas");
  c.width = Math.round(b.width * k); c.height = Math.round(b.height * k); c.getContext("2d").drawImage(b, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", q);
}

async function zFotky(soubor, oprava) {
  await zpracuj(oprava, txt("Čtu papírek"), async () => ({ data: { obrazek: await jpeg(soubor, 1600, 0.85), ...(demo && { ukazkovy: true }) }, foto: await jpeg(soubor, 1000, 0.7) }));
}

const ZAKAZ = () => txt("Mikrofon je zakázaný. Klepni vedle adresy stránky na ikonu nastavení, u Mikrofonu dej Povolit a zkus to znovu.");
// Každé jídlo na svůj řádek: nový řádek po ceně a po tečce za větou.
const podSebe = (v) => v.replace(/([\p{L}\d]{2,})\.\s+(?=\p{Lu})/gu, "$1\n").replace(/(?<!\d|(?:dnes|dneska|zítra|pozítří|pondělí|úterý|středu|čtvrtek|pátek|sobotu|neděli)[ \t]+)(\d{2,3})(?!\d|\.\s*(?:led|úno|břez|dub|kvě|červ|srp|zář|říj|list|pros))((?:\s*(?:korun[ay]?|kč|,-)(?!\p{L}))?)[.,]?[ \t]+(?!(?:g|gram\p{L}*|ml|ks|kus\p{L}*|korun\p{L}*|kč|x)(?!\p{L}))(?=\S)/giu, "$1$2\n")
  .split("\n").map((x) => x.trim().replace(/^(?:a|pak|potom|,)\s+/i, "")).filter(Boolean).map((x) => x[0].toUpperCase() + x.slice(1)).join("\n");

// Mobil: jedna obrazovka na fotku i hlas, nahoře se to přepne.
const nadpisVstupu = (oprava) => oprava ? txt("Opravit jídelák") : txt("Nový jídelák");
const prepinac = (co) => `<div class=prepinac><button id=nafotku aria-pressed=${co === "foto"}>${txt("Fotka")}</button><button id=nahlas aria-pressed=${co === "hlas"}>${txt("Říct nahlas")}</button></div>`;
function foto(oprava, text = "", problem = "") {
  obraz(`<h1>${nadpisVstupu(oprava)}</h1>${demo ? `<p>${txt("V ukázce AI neběží. Uvidíš uložený výsledek, jak tenhle papírek přečetla dřív.")}</p>` : prepinac("foto")}<div class="stav zle" role=alert>${esc(problem)}</div>
    <div class=akce>${demo ? `<button class=ukazkapapir id=papirek><img src="/sample-note.jpg" alt="${txt("Ručně psaný papírek s jídly")}"><span>${txt("Použít tenhle papírek")}</span></button>` : FOTO()}${oprava ? "" : `<button class=maly id=rotace>${txt("Vybrat z rotace jídel")}</button>`}</div>
    <div class=lista><button id=zpet>${txt("Zpět")}</button></div>`, () => foto(oprava, text));
  fotky((f) => zFotky(f, oprava));
  if (demo) $("#papirek").onclick = async () => zFotky(await (await fetch("/sample-note.jpg")).blob(), oprava);
  if (!demo) $("#nahlas").onclick = () => hlas(oprava, text);
  if (!oprava) $("#rotace").onclick = () => rotace();
  $("#zpet").onclick = () => oprava ? editor() : domu();
}

function hlas(oprava, text = "", problem = "") {
  const prepnout = DOTYK && oprava !== "rotace";
  obraz(`<h1>${oprava === "rotace" ? txt("Zapsat jídla do rotace") : nadpisVstupu(oprava)}</h1>${prepnout ? prepinac("hlas") : ""}
    <p>${oprava === "rotace" ? txt(DOTYK ? "Řekni jídla, nebo je sem napiš." : "Napiš sem jídla, nebo je vlož.") + " " + txt("Každé na svůj řádek i s cenou. Třeba: „Svíčková, houskový knedlík 175“") : txt(oprava ? "Třeba: „Svíčková stojí 195, rizoto smaž a přidej pečenou kachnu, červené zelí, 239.“" : "Třeba: „Na zítra. Polévka bramborová 49. Rajská omáčka, hovězí maso, těstoviny, 165.“")}</p>
    <div class="stav zle" id=chyba role=alert>${esc(problem)}</div>
    ${!DOTYK ? "" : Rec ? `<button class="hl velke" id=mluv>${txt("Začít mluvit")}</button><p id=slysim hidden><progress max=100 value=0></progress><span></span></p>` : `<div class="stav pozor">${txt("Klepni do okénka a pak na mikrofon na klávesnici.")}</div>`}
    <label class=pole for=hlas>${DOTYK ? txt("Co jsem slyšel (můžeš to opravit)") : txt("Seznam jídel")}</label><textarea id=hlas>${esc(text)}</textarea>
    <div class=lista><button id=zpet>${txt("Zrušit")}</button><button class=hl id=dal>${txt("Hotovo")}</button></div>`, () => { stop(); hlas(oprava, t.value); });
  const t = $("#hlas"), b = $("#mluv"), slysim = $("#slysim"); let rec = null, bezi = false, proud = null, zvuk = null, ticho = 0;
  const ios = /iPhone|iPad/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1), mobil = ios || /Android/i.test(navigator.userAgent);
  const roste = () => { t.style.height = "auto"; t.style.height = t.scrollHeight + 6 + "px"; };
  t.oninput = roste; roste();
  const stop = (chyba = "") => {
    bezi = false; try { rec?.stop(); } catch {}
    proud?.getTracks().forEach((x) => x.stop()); proud = null; zvuk?.close(); zvuk = null;
    if (!t.isConnected) return;
    t.value = podSebe(t.value); roste(); slysim.hidden = true; $("#chyba").textContent = chyba;
    if (b) { b.disabled = false; b.textContent = t.value ? txt("Mluvit dál") : txt("Začít mluvit"); b.classList.remove("nahrava"); }
  };
  function merak() { // proužek: vidí, že mikrofon opravdu slyší
    zvuk = new AudioContext(); const a = zvuk.createAnalyser(), d = new Uint8Array(a.fftSize); zvuk.createMediaStreamSource(proud).connect(a);
    let naposled = Date.now();
    const tik = () => {
      if (!bezi || !zvuk) return;
      a.getByteTimeDomainData(d); const h = Math.max(...d.map((v) => Math.abs(v - 128)));
      if (h > 6) naposled = Date.now();
      $("progress").value = Math.min(100, h * 2);
      $("#slysim span").textContent = Date.now() - naposled > 5000 ? txt("Nic neslyším. Je mikrofon zapojený a zapnutý?") : txt("Slyším tě.");
      setTimeout(tik, 100);
    }; tik();
  }
  function poslouchej() { // po větách; opakované spouštění obchází zdvojování textu na Androidu
    rec = new Rec(); rec.lang = jazyk === "en" ? "en-US" : "cs-CZ"; rec.interimResults = true; rec.continuous = ios; // iPhone by se při každém novém spuštění ptal znovu
    const pred = t.value.trim();
    rec.onresult = (e) => { ticho = 0; t.value = podSebe(pred + "\n" + [...e.results].map((x) => x[0].transcript).join(" ")); roste(); };
    rec.onerror = (e) => {
      if (e.error === "aborted") return;
      if (e.error === "no-speech") { if (++ticho >= 2) stop(txt("Nic jsem neslyšel. Mluv blíž k mikrofonu a zkus to znovu.")); return; }
      stop(e.error === "not-allowed" || e.error === "service-not-allowed" ? ZAKAZ() : e.error === "network" ? txt("Přepis řeči potřebuje internet. Zkus to znovu, nebo jídla napiš.") : txt("Tenhle prohlížeč řeč nepřepíše. Otevři stránku v Chromu, nebo jídla napiš."));
    };
    rec.onend = () => { if (bezi && t.isConnected) poslouchej(); };
    try { proud ? rec.start(proud.getAudioTracks()[0]) : rec.start(); } catch { try { rec.start(); } catch { stop(txt("Mikrofon teď nejde. Zkus to znovu.")); } }
  }
  if (b) b.onclick = async () => {
    if (bezi) return stop();
    $("#chyba").textContent = ""; b.disabled = true; b.textContent = txt("Povol mikrofon");
    // Na mobilu se ptáme jen jednou. iPhone se zeptá sám při přepisu, jinak by se ptal dvakrát.
    const povoleno = mobil && (ios || mikrofonPovolen || await navigator.permissions?.query({ name: "microphone" }).then((x) => x.state === "granted", () => false));
    try { if (!povoleno) { proud = await navigator.mediaDevices.getUserMedia({ audio: true }); mikrofonPovolen = true; } }
    catch (e) { return stop(e.name === "NotAllowedError" ? ZAKAZ() : e.name === "NotFoundError" ? txt("Tohle zařízení nemá mikrofon. Zkus to na mobilu, nebo jídla napiš.") : txt("Mikrofon teď používá jiný program. Zavři ho a zkus to znovu.")); }
    if (!t.isConnected) return proud?.getTracks().forEach((x) => x.stop());
    if (mobil && proud) { proud.getTracks().forEach((x) => x.stop()); proud = null; } // na mobilu může mikrofon držet jen jeden
    bezi = true; ticho = 0; b.disabled = false; b.textContent = txt("Poslouchám. Klepni, až skončíš."); b.classList.add("nahrava");
    if (proud) { slysim.hidden = false; merak(); }
    poslouchej();
  };
  if (prepnout) $("#nafotku").onclick = () => { stop(); foto(oprava, t.value); };
  $("#zpet").onclick = () => { stop(); oprava === "rotace" ? rotace() : oprava ? editor() : domu(); };
  $("#dal").onclick = () => {
    stop(); const v = podSebe(t.value);
    if (!v) { $("#chyba").textContent = DOTYK ? txt("Zatím jsem nic neslyšel.") : txt("Nejdřív napiš nějaké jídlo."); return; }
    zpracuj(oprava, oprava === "rotace" ? txt("Třídím jídla") : txt("Skládám jídelák"), async () => ({ data: { text: v } }), v);
  };
}

const vsechna = () => Object.keys(SEKCE).flatMap((s) => u[s].filter((j) => !j.pryc).map((j) => ({ ...j, sekce: s })));

async function zpracuj(rezim, nadpis, priprav, text) {
  let oprava = rezim;
  obraz(`<h1>${nadpis}</h1><div class="stav pozor" role=status>${txt("Chvilku počkej, trvá to pár vteřin.")}</div>`);
  try {
    const { data, foto: snimek } = await priprav();
    const doRotace = oprava === "rotace"; if (doRotace) oprava = false;
    const pred = oprava ? vsechna() : null;
    const r = await api("precti", "POST", { ...data, ...(oprava && { stavajici: pred.map(({ sekce, gram, nazev, cena }) => ({ sekce, gram, nazev, cena })) }) });
    if (!r.jidla.length && !(oprava && r.datum)) throw new Error(txt("Nenašel jsem tam žádné jídlo. Zkus to znovu."));
    if (doRotace) {
      u = { rotace: true }; minule = null;
      for (const s in SEKCE) u[s] = r.jidla.filter((j) => j.sekce === s);
      return editor(txt("Přečtená jídla: {0}. Zkontroluj názvy a ceny. Uloží se do rotace.", r.jidla.length));
    }
    let hlaska;
    if (oprava) {
      minule = kopie(u);
      const pocet = { pridat: 0, zmenit: 0, smazat: 0 }, cil = pred.map((j) => u[j.sekce].find((x) => !x.pryc && x.nazev === j.nazev && x.cena === j.cena));
      for (const j of r.jidla) {
        pocet[j.akce]++;
        const nove = { gram: j.gram, nazev: j.nazev, cena: j.cena, radek: j.radek, overit: true };
        if (j.akce === "pridat") u[j.sekce].push(nove);
        else if (j.akce === "smazat") u[j.sekce] = u[j.sekce].filter((x) => x !== cil[j.cislo]);
        else if (cil[j.cislo]) Object.assign(cil[j.cislo], nove);
      }
      if (r.datum) u.datum = r.datum;
      hlaska = txt("Opraveno: {0}. Přidáno: {1}. Smazáno: {2}. Změny jsou žluté.", pocet.zmenit, pocet.pridat, pocet.smazat);
    } else {
      zacni(stav.jidelak, r.datum);
      // Sekce, která na papírku je, se vymění celá. Ostatní zůstanou z minula.
      const nove = [...new Set(r.jidla.map((j) => j.sekce))];
      for (const s of nove) {
        const pecivo = s === "polevky" ? u[s].filter((j) => /^pečivo/i.test(j.nazev)) : [];
        u[s] = r.jidla.filter((j) => j.sekce === s);
        if (!u[s].some((j) => /^pečivo/i.test(j.nazev))) u[s].push(...pecivo);
      }
      const zustalo = Object.keys(SEKCE).filter((s) => !nove.includes(s) && u[s].length).map((s) => txt(SEKCE[s]));
      hlaska = txt("Přečtená jídla: {0}. Zkontroluj hlavně ceny.", r.jidla.length) + (zustalo.length ? " " + txt("Z minula zůstalo: {0}.", zustalo.join(", ")) : "");
    }
    if (snimek) u.fotky = [...u.fotky, snimek].slice(-3);
    zeptejSeNaDen(() => editor(hlaska));
  } catch (e) {
    if (text) hlas(rezim, text, e.message); else foto(rezim, "", e.message);
  }
}

function editor(hlaska = txt("Oprav, co je potřeba.")) {
  obraz(`<h1>${u.rotace ? txt("Nová jídla do rotace") : txt("Zkontroluj jídelák")}</h1><div class="stav pozor" role=status>${esc(hlaska)}</div>
    ${minule ? `<button class=maly id=krok>${txt("Vrátit poslední opravu")}</button>` : ""}
    ${u.rotace ? "" : `${DOTYK ? `<label class=pole>${txt("Den")}: <span id=denslovy>${den(u.datum)}</span><input type=date id=datum value="${u.datum}"></label>` : `<div class=denvyber><button id=denzpet aria-label="${txt("O den dřív")}">‹</button><button id=denslovy title="${txt("Otevřít kalendář")}" aria-live=polite></button><button id=dendal aria-label="${txt("O den později")}">›</button></div>`}
    ${DOTYK && !demo ? `<button class=pridat id=opravvstup>${txt("Opravit fotkou nebo hlasem")}</button>` : ""}`}
    ${Object.entries(SEKCE).map(([s, n]) => `<h2>${txt(n)}</h2><div data-s=${s}></div><button class=pridat data-pridat=${s}>${txt("Přidat jídlo")}</button>`).join("")}
    ${u.rotace ? "" : `<label class=pole>${txt("Poznámky dole (každá na nový řádek)")}<textarea id=pozn rows=3>${esc(u.poznamky.join("\n"))}</textarea></label>`}
    <dialog id=vyber></dialog><div class="stav zle" id=chyba role=alert></div>
    <div class=lista><button id=zpet>${txt("Zrušit")}</button><button class=hl id=ulozit>${txt("Hotovo, uložit")}</button></div>`, () => editor());
  for (const s in SEKCE) kresli(s);
  if (minule) $("#krok").onclick = () => { u = minule; minule = null; editor(txt("Poslední oprava je zpátky.")); };
  if (!u.rotace) {
    if (DOTYK && !demo) $("#opravvstup").onclick = () => foto(true);
    if (!DOTYK) {
      const nastav = (d) => { u.datum = d; $("#denslovy").textContent = den(d); $("#denzpet").disabled = d <= iso(); };
      const posun = (n) => { const d = new Date(u.datum + "T12:00"); d.setDate(d.getDate() + n); nastav(d.toLocaleDateString("sv-SE")); };
      $("#denzpet").onclick = () => posun(-1); $("#dendal").onclick = () => posun(1);
      $("#denslovy").onclick = () => oknoKalendar(u.datum, nastav); nastav(u.datum);
    } else $("#datum").onchange = (e) => { if (e.target.value) { u.datum = e.target.value; $("#denslovy").textContent = den(u.datum); } else e.target.value = u.datum; };
    $("#pozn").oninput = (e) => u.poznamky = e.target.value.split("\n").map((p) => p.trim()).filter(Boolean);
  }
  app.querySelectorAll("[data-pridat]").forEach((b) => b.onclick = () => vyber(b.dataset.pridat));
  $("#zpet").onclick = () => { if (confirm(txt("Zahodit změny?"))) u.rotace ? rotace() : nacti(); };
  $("#ulozit").onclick = ulozit;
}

// Rotace: všechna jídla, která hospoda vaří. Jednou se zapíšou, pak se jen zaškrtne, co bude na jídeláku.
function rotace(vybrano, hlaska = "", posun = 0) {
  const S = Object.keys(SEKCE), zCeho = (s) => stav.katalog.filter((j) => j.sekce === s).sort((a, b) => a.nazev.localeCompare(b.nazev, "cs"));
  const vse = Object.fromEntries(S.map((s) => [s, zCeho(s)]));
  vybrano ||= Object.fromEntries(S.map((s) => [s, stav.jidelak[s].map((r) => r[1])])); // v pořadí, jak se klepalo
  for (const s of S) vybrano[s] = vybrano[s].filter((n) => vse[s].some((j) => j.nazev === n));
  obraz(`<h1>${txt("Rotace jídel")}</h1><div class=stav role=status>${esc(hlaska)} ${txt("Zaškrtni, co bude na jídeláku. Pak dej dole Udělat jídelák.")}</div>
    <div class=rada>${demo ? "" : `<button id=vic>${txt("Zapsat víc jídel najednou")}</button>`}<button class=maly id=nic>${txt("Odškrtnout polévky a hlavní jídla")}</button></div>
    ${S.map((s) => `<h2>${txt(SEKCE[s])}</h2><div class="seznam rotace">${vse[s].map((j, i) => `<div><button class=volba data-s=${s} data-i=${i}><span>${esc(j.nazev)}</span><b>${j.cena} Kč</b></button><button class=zmena data-s=${s} data-i=${i} aria-label="${txt("Upravit")}: ${esc(j.nazev)}">${txt("Upravit")}</button></div>`).join("")}</div><button class=pridat data-nove=${s}>${txt("Přidat jídlo")}</button>`).join("")}
    <dialog id=vyber></dialog><div class=lista><button id=zpet>${txt("Zpět")}</button><button class=hl id=dal></button></div>`, () => rotace(vybrano, "", scrollY));
  scrollTo(0, posun);
  const obnovit = () => {
    app.querySelectorAll(".volba").forEach((b) => b.setAttribute("aria-pressed", vybrano[b.dataset.s].includes(vse[b.dataset.s][b.dataset.i].nazev)));
    $("#dal").textContent = `${txt("Udělat jídelák")} (${S.reduce((n, s) => n + vybrano[s].length, 0)})`;
  };
  app.querySelectorAll(".volba").forEach((b) => b.onclick = () => {
    const v = vybrano[b.dataset.s], n = vse[b.dataset.s][b.dataset.i].nazev, k = v.indexOf(n);
    k >= 0 ? v.splice(k, 1) : v.push(n); obnovit();
  });
  app.querySelectorAll(".zmena").forEach((b) => b.onclick = () => jidloOkno(b.dataset.s, vse[b.dataset.s][b.dataset.i], vybrano));
  app.querySelectorAll("[data-nove]").forEach((b) => b.onclick = () => jidloOkno(b.dataset.nove, null, vybrano));
  if (!demo) $("#vic").onclick = () => hlas("rotace");
  $("#nic").onclick = () => { vybrano.polevky = vybrano.polevky.filter((n) => /^pečivo/i.test(n)); vybrano.hlavni = []; obnovit(); };
  $("#zpet").onclick = () => domu();
  $("#dal").onclick = () => {
    vybrano.polevky.sort((a, b) => /^pečivo/i.test(a) - /^pečivo/i.test(b)); // pečivo patří za polévky
    zacni(stav.jidelak, null);
    for (const s of S) u[s] = vybrano[s].map((n) => { const { gram, nazev, cena } = vse[s].find((j) => j.nazev === n); return { gram, nazev, cena }; });
    zeptejSeNaDen(() => editor(txt("Zkontroluj ceny a dej Hotovo, uložit.")));
  };
  obnovit();
}

// Okno pro jedno jídlo v rotaci: nové, úprava, smazání.
function jidloOkno(s, j, vybrano) {
  const o = $("#vyber"), posun = scrollY;
  o.innerHTML = `<h2>${j ? txt("Upravit jídlo") : txt("Nové jídlo")}: ${txt(SEKCE[s])}</h2><form>
    <label class=pole>${txt("Jídlo a příloha")}<input name=nazev maxlength=160 placeholder="Svíčková, houskový knedlík" value="${esc(j?.nazev || "")}" required></label>
    <label class=pole>${txt("Cena v Kč")}<input name=cena inputmode=numeric maxlength=4 value="${j?.cena || ""}" required></label>
    <label class=pole>${txt("Množství")}<input name=gram maxlength=12 value="${esc(j ? j.gram : GRAM[s])}"></label>
    <div class="stav zle" role=alert></div><button class=hl>${txt("Uložit do rotace")}</button></form>
    ${j ? `<button class=maly id=smaz>${txt("Smazat z rotace")}</button>` : ""}<button class=maly id=zavri>${txt("Zavřít")}</button>`;
  const f = $("form", o);
  const posli = async (data, hlaska) => {
    try { ({ katalog: stav.katalog } = await api("rotace", "POST", data)); o.close(); rotace(vybrano, hlaska, posun); }
    catch (e) { $(".stav", o).textContent = e.message; }
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const nazev = f.nazev.value.trim(), cena = parseInt(f.cena.value.replace(/\D/g, ""), 10);
    if (nazev !== j?.nazev && stav.katalog.some((k) => k.nazev === nazev)) { $(".stav", o).textContent = txt("Tohle jídlo už v rotaci je."); return; }
    if (!cena) { $(".stav", o).textContent = txt("Napiš cenu."); return; }
    if (j) vybrano[s] = vybrano[s].map((n) => n === j.nazev ? nazev : n);
    posli({ jidla: [{ sekce: s, nazev, cena, gram: f.gram.value.trim() }], smazat: j && j.nazev !== nazev ? [j.nazev] : [] }, txt("Uloženo: {0}.", nazev));
  };
  if (j) $("#smaz").onclick = () => { if (confirm(txt("Smazat z rotace: {0}?", j.nazev))) posli({ smazat: [j.nazev] }, txt("Smazáno: {0}.", j.nazev)); };
  $("#zavri").onclick = () => o.close();
  o.showModal(); if (!j) f.nazev.focus();
}

// Okno se známými jídly: jedno klepnutí a jídlo je na lístku.
function vyber(s) {
  const o = $("#vyber"), jsou = new Set(u[s].filter((j) => !j.pryc).map((j) => j.nazev));
  const znama = stav.katalog.filter((j) => j.sekce === s && !jsou.has(j.nazev)).sort((a, b) => a.nazev.localeCompare(b.nazev, "cs"));
  o.innerHTML = `<h2>${txt("Přidat")}: ${txt(SEKCE[s])}</h2><button class=hl id=nove>${txt("Napsat nové jídlo")}</button>
    ${znama.length > 8 ? `<input id=hledej type=search placeholder="${txt("Hledat jídlo")}" aria-label="${txt("Hledat jídlo")}">` : ""}
    <div class=seznam>${znama.map((j, i) => `<button data-z=${i}><span>${esc(j.nazev)}</span><b>${j.cena} Kč</b></button>`).join("")}</div><button id=zavri>${txt("Zavřít")}</button>`;
  const hotovo = (i) => { o.close(); kresli(s); const x = $(`[data-s=${s}] [data-i="${i}"]`); x.scrollIntoView({ block: "center" }); return x; };
  $("#zavri").onclick = () => o.close();
  $("#nove").onclick = () => { u[s].push({ gram: GRAM[s], nazev: "", cena: null }); $(".nazev", hotovo(u[s].length - 1)).focus(); };
  if ($("#hledej")) $("#hledej").oninput = (e) => o.querySelectorAll("[data-z]").forEach((b) => b.hidden = !bezHacku(znama[b.dataset.z].nazev).includes(bezHacku(e.target.value.trim())));
  o.querySelectorAll("[data-z]").forEach((b) => b.onclick = () => {
    const { gram, nazev, cena } = znama[b.dataset.z], i = u[s].findIndex((j) => j.pryc && j.nazev === nazev);
    if (i >= 0) { u[s][i].pryc = false; return hotovo(i); }
    u[s].push({ gram, nazev, cena }); hotovo(u[s].length - 1);
  });
  o.showModal(); o.scrollTop = 0;
}

function kresli(s) {
  const box = $(`[data-s=${s}]`), jidla = u[s];
  box.innerHTML = jidla.map((j, i) => j.pryc ? `<div class="jidlo pryc" data-i=${i}><span>${esc(j.nazev)}</span><button class=vratit>${txt("Vrátit")}</button></div>` : `<div class="jidlo ${j.overit ? "overit" : ""}" data-i=${i}>
    <input class=gram aria-label="${txt("Množství")}" value="${esc(j.gram)}" maxlength=12>
    <div class=nazevbox><textarea class=nazev rows=1 aria-label="${txt("Název jídla")}" maxlength=160>${esc(j.nazev)}</textarea><button class=sipka aria-label="${txt("Ukázat všechna jídla")}" aria-expanded=false></button><div class=nabidka hidden></div></div>
    <input class="cena ${j.cena ? "" : "chybi"}" aria-label="${txt("Cena v Kč")}" placeholder="${txt("cena")}" inputmode=numeric maxlength=4 value="${j.cena ?? ""}">
    <button class=smazat aria-label="${txt("Pryč")}: ${esc(j.nazev)}">${txt("Pryč")}</button>
    ${j.overit ? `<p>${txt("Zkontroluj.")}${j.radek ? ` ${txt("Bylo tam:")} „${esc(j.radek)}“` : ""}</p>` : ""}</div>`).join("");
  box.querySelectorAll(".jidlo").forEach((r) => {
    const j = jidla[r.dataset.i], q = (c) => r.querySelector(c);
    if (j.pryc) { q(".vratit").onclick = () => { j.pryc = false; kresli(s); }; return; }
    const cena = (v) => { j.cena = parseInt(v, 10) || null; q(".cena").classList.toggle("chybi", !j.cena); };
    q(".gram").oninput = (e) => j.gram = e.target.value.trim();
    q(".cena").oninput = (e) => { e.target.value = e.target.value.replace(/\D/g, ""); cena(e.target.value); };
    const vyska = () => { const n = q(".nazev"); n.style.height = "auto"; n.style.height = n.scrollHeight + 2 + "px"; }; vyska();
    q(".nazev").oninput = (e) => {
      if (/\n/.test(e.target.value)) e.target.value = e.target.value.replace(/\s*\n\s*/g, " ");
      vyska(); rozbal(e.target.value.trim());
      j.nazev = e.target.value.trim();
      const z = stav.katalog.find((k) => k.nazev === j.nazev); // známé jídlo doplní gramáž a cenu
      if (z) { j.gram = q(".gram").value = z.gram; q(".cena").value = z.cena; cena(z.cena); }
    };
    // Šipka u jídla: vyjede seznam všech jídel z té části, klepnutím se jídlo vymění i s cenou.
    const nab = q(".nabidka"), sipka = q(".sipka");
    const zavri = () => { nab.hidden = true; sipka.setAttribute("aria-expanded", false); };
    const rozbal = (hledam = "") => {
      const jsou = new Set(jidla.filter((x) => x !== j && !x.pryc).map((x) => x.nazev));
      const z = stav.katalog.filter((k) => k.sekce === s && bezHacku(k.nazev).includes(bezHacku(hledam))).sort((a, b) => jsou.has(a.nazev) - jsou.has(b.nazev) || a.nazev.localeCompare(b.nazev, "cs"));
      if (!z.length) return zavri();
      app.querySelectorAll(".nabidka").forEach((n) => { if (n !== nab) { n.hidden = true; n.previousElementSibling.setAttribute("aria-expanded", false); } });
      nab.innerHTML = z.map((k, n) => `<button data-n=${n} ${jsou.has(k.nazev) ? "disabled" : ""} ${k.nazev === j.nazev ? "class=ted" : ""}><span>${esc(k.nazev)}</span><b>${jsou.has(k.nazev) ? txt("už tam je") : k.cena + " Kč"}</b></button>`).join("");
      nab.hidden = false; sipka.setAttribute("aria-expanded", true); nab.scrollTop = 0;
      nab.querySelectorAll("button").forEach((b) => b.onclick = () => {
        const { gram, nazev, cena } = z[b.dataset.n], stare = jidla.findIndex((x) => x.pryc && x.nazev === nazev);
        Object.assign(j, { gram, nazev, cena, overit: false, radek: "" });
        if (stare >= 0) jidla.splice(stare, 1);
        kresli(s); $(`[data-s=${s}] [data-i="${jidla.indexOf(j)}"] .sipka`).focus({ preventScroll: true });
      });
      nab.scrollIntoView({ block: "nearest" });
    };
    sipka.onclick = () => nab.hidden ? rozbal() : zavri();
    q(".nazev").onclick = () => { if (nab.hidden) rozbal(); };
    r.onkeydown = (e) => { if (e.key === "Escape") zavri(); };
    q(".smazat").onclick = () => { if (j.nazev) j.pryc = true; else jidla.splice(r.dataset.i, 1); kresli(s); };
  });
}

async function ulozit() {
  const b = $("#ulozit"), d = { datum: u.datum, poznamky: u.poznamky };
  const spatne = (t, el) => { $("#chyba").textContent = t; (el || $("#chyba")).scrollIntoView({ block: "center" }); el?.focus(); };
  $("#chyba").textContent = "";
  for (const s in SEKCE) { u[s] = u[s].filter((j) => j.pryc || j.nazev || j.cena); kresli(s); }
  for (const s in SEKCE) {
    const i = u[s].findIndex((j) => !j.pryc && (!j.nazev || !j.cena)), j = u[s][i];
    if (j) return spatne(j.nazev ? txt("Chybí cena: {0}", j.nazev) : txt("Jedno jídlo nemá název."), $(`[data-s=${s}] [data-i="${i}"] ${j.nazev ? ".cena" : ".nazev"}`));
    d[s] = u[s].filter((x) => !x.pryc).map((x) => [x.gram, x.nazev, x.cena]);
  }
  b.disabled = true; b.textContent = txt("Ukládám");
  try {
    if (u.rotace) {
      const jidla = Object.keys(SEKCE).flatMap((s) => d[s].map(([gram, nazev, cena]) => ({ sekce: s, gram, nazev, cena })));
      if (!jidla.length) throw new Error(txt("Není tu žádné jídlo."));
      ({ katalog: stav.katalog } = await api("rotace", "POST", { jidla }));
      return rotace(null, txt("Uloženo do rotace: {0}.", jidla.length));
    }
    if (!(await pripravTisk(d))) throw new Error(txt("Jídel je moc, nevejdou se na jednu stránku. Nějaké smaž."));
    await api("jidelak", "PUT", { jidelak: d, zaklad: u.zaklad, fotky: u.fotky });
  } catch (e) { b.disabled = false; b.textContent = txt("Hotovo, uložit"); return spatne(e.message); }
  nacti(txt("Uloženo."));
}

// Počítač v hospodě si nový jídelák načte sám: po návratu do okna a každých 10 minut.
async function obnov() {
  if (!naDomu || document.hidden) return;
  try { const n = await api("jidelak"); if (n.id !== stav.id && naDomu) { stav = n; await domu(txt("Přišel nový jídelák.")); } } catch {}
}
setInterval(obnov, 600000); document.addEventListener("visibilitychange", obnov); addEventListener("focus", obnov);
if (NASTAVIT && !DOTYK) nastaveniTisku(); else nacti();
if (TISKARNA && !DOTYK && klic) hlidejTisk();
