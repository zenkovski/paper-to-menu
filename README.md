# Paper to menu

A small web app I built for a local restaurant. Every day someone retyped the handwritten lunch menu into Word, fixed the layout and printed it. Now they take a photo of the paper or say the dishes out loud, check the prices and press Print. A job that took about 30 minutes a day now takes about 5.

**[Try the live demo](https://paper-to-menu.vercel.app)** in English or Czech, no sign-up. To see how it turns a handwritten note into a menu, open it on a phone (or scan the QR code in the desktop view), press *Try reading a paper note*, then *Use this note*.

> This is a public version with invented data. The dishes, prices, QR code and page design are made up, and the restaurant is not named.

![Phone: home screen, dictating a menu, checking the result](docs/phone.png)

| The app on the restaurant PC | The printed A4 page |
|---|---|
| ![Desktop app](docs/desktop.png) | ![Printed menu](docs/printed-menu.png) |

The staff uses it in Czech. The demo has a dark mode and a flag button that switches the controls to English; the menu itself stays in Czech.

## The problem

The kitchen writes tomorrow's dishes on a scrap of paper. Before, someone had to retype them into Microsoft Word, look up prices, fix formatting that kept breaking until it fitted on one page, and print it. Every later change meant doing part of that again. That is why this became a custom web app instead of another Word template. The people who do this are mostly older and not used to computers. So the main goal was to keep it as simple as possible: big buttons, few choices, no login, nothing to install on the phone.

| Before | Now |
|---|---|
| Retype the note into Word | Take a photo, or say it out loud |
| Look up and type every price | Known dishes come with their price |
| Fix fonts and spacing by hand | The page lays itself out |
| Walk to the PC to print | Print from any phone |
| About 30 minutes a day | About 5 minutes a day |

## What it does

- **Photo or voice in, menu out.** A photo of the handwritten note, or dictated text, becomes a list of dishes with portion, price and section.
- **A person always checks it.** New and changed dishes are highlighted next to the words they came from.
- **Print from a phone.** The phone sends the menu to the restaurant PC, which prints it. They do not need to share a Wi-Fi network.
- **Dish rotation.** Dishes that repeat are saved with their prices, so a menu can also be put together by tapping.
- **History.** Every saved day can be opened, printed or reused.
- **One page, always.** Font size and spacing adjust to the number of dishes. If they cannot fit on one A4 page, the app says so.

## Decisions worth a look

- **The model does not get to invent prices.** A price from the model is used only if that number is in the text it read. Otherwise the app uses the saved price, or asks. See [`site/api/precti.js`](site/api/precti.js).
- **Unclear date means a question.** If someone says "tomorrow the 24th" and tomorrow is not the 24th, the app asks for the day.
- **No late printing.** A print job expires after 60 seconds, so a PC that was off does not print an old menu when it starts. See [`site/api/tisk.js`](site/api/tisk.js).
- **No accounts.** The staff is not technical. One QR code opens the app and carries the access key. The trade-off: anyone who gets the QR code gets in, and the key has to be changed.
- **No framework.** Plain HTML, CSS and JavaScript, with four small server functions.

## What it is built from

![Diagram of the parts: vision model, browser speech recognition, price check, plain HTML/CSS/JS, Vercel Functions, Vercel Blob, printing from a phone, tests](docs/built-from.png)

## How it works

```mermaid
flowchart LR
  A[Phone: photo or voice] --> B[Vision model reads it]
  B --> C[Price and date checks]
  C --> D[Person confirms]
  D --> E[(Saved menu and history)]
  E --> F[Print from the PC]
  E --> G[Print from a phone]
  G -->|job, 60 s| F
```

Vercel Functions, private Vercel Blob storage, and a DeepSeek model through Ollama Cloud. Speech is turned into text by the browser.

## Security

The restaurant's version is protected by a secret key that works like a password. Nobody has to type it: it is inside the QR code, and the phone remembers it after the first scan.

- **Checked on the server.** Every request for menus, photos, printing or AI reading needs the key. Without it the server answers 401. See [`site/lib/spolecne.js`](site/lib/spolecne.js).
- **Kept out of logs.** The key sits in the part of the link after `#`, which browsers do not send when they load the page.
- **Capped AI use.** At most 60 readings an hour, so a leaked key cannot run up the bill.
- **Private storage.** Menus and photos are in a private store, not at public addresses.
- **No secrets in the code.** The access key and the AI key are environment variables on the server.
- **Known limit.** Everyone shares one key. If the QR code gets into the wrong hands, the key has to be changed.

The public demo needs no key, because there is nothing to protect: invented data, nothing stored on the server, no AI and no printer.

## The live demo

The demo is the same app with `DEMO=1`. It is open to everyone, so it is locked down in other ways:

- The server stores nothing. Menus and photos are saved only in the visitor's browser, see [`site/demo.js`](site/demo.js). A changed demo resets itself after 24 hours, or at once with the *Reset menu* button.
- Every function that writes or prints is refused by the server.
- AI reading is off and the demo has no API key. The sample note shows a result that the model returned earlier and that is saved in [`site/sample-note.json`](site/sample-note.json).
- *Print* opens the normal browser print window, because there is no restaurant printer behind it. In the real version a phone can print too, through the restaurant PC.

The handwritten note in the demo is a generated picture.

## How it was built

The first version was made for the restaurant and this public copy came later, so git shows only the end. The story and the decisions are in [HISTORY.md](HISTORY.md).

## Run it

You need Node 22.

```bash
cd site && npm install && cd ..
cp .env.example .env    # set PRISTUP; OLLAMA_API_KEY is needed only for photo and voice
npm run dev             # http://localhost:3939/#k=<your PRISTUP>
npm test
```

To deploy, create a Vercel project from the `site/` folder, connect a private Blob store, and set `PRISTUP` and `OLLAMA_API_KEY`. To turn on phone printing, open `/tisk` once on the Windows PC next to the printer. It looks for an HP LaserJet; change that name in `site/app.js` for another printer.

To change the page design or the review link, edit `tools/background.html` and `tools/background.py`, then run `python tools/background.py` (needs `playwright`, `qrcode` and `pillow`).

## Credits

QR codes in the browser: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT). Icons: [Phosphor](https://phosphoricons.com) (MIT). Fonts in the page artwork: Playball and Source Sans 3 (SIL Open Font License). The chef is an AI-generated illustration of an invented person.

## Česky

Appka pro restauraci, kde se denní jídelák psal ručně na papírek a pak se přepisoval do Microsoft Wordu. Formátování se tam pořád rozjíždělo a každá úprava dala práci, proto vznikla webová appka na míru. Teď stačí papírek vyfotit nebo jídla říct nahlas, zkontrolovat ceny a vytisknout hotovou stránku A4, i z mobilu. Appka je schválně co nejjednodušší, protože ji používají hlavně starší lidé, kteří nejsou na počítače zvyklí. Z asi 30 minut denně je asi 5. Verze v restauraci je chráněná tajným klíčem v QR kódu, který funguje jako heslo. Ukázka ho nepotřebuje, nic citlivého v ní není. Jídla, ceny i vzhled v téhle veřejné verzi jsou vymyšlené. [Vyzkoušet ukázku](https://paper-to-menu.vercel.app)
