# How this was built

The git history of this repository starts late. The first version was made for a real restaurant in a private folder. This public copy was made a day later, with invented data. This page fills in the part that git does not show.

I decide what the app does. The code is written with Claude Code.

## 23 December 2026: the restaurant version

- **The problem.** A local restaurant retyped the handwritten lunch menu into Word every day.
- **A website, not a chat bot.** A Telegram bot was the other option. The staff changes and is not used to computers, so I chose a page that opens from a QR code.
- **Fewer buttons.** The first phone version could also print straight from the phone and pick a photo from the gallery. I removed both. The phone now has four buttons.
- **Printing from a phone.** The phone sends the menu to the PC next to the printer. It worked on the real printer the same day.
- **Prices.** The model may only use a number that is in the note. Otherwise the app asks, because a wrong price on paper is worse than no price.

## 24 December 2026: the public version

- Invented dishes, prices and page design. Nothing points to the real restaurant.
- The demo keeps everything in the visitor's browser and has no AI key.
- English controls, dark mode and a reset button.

## 24 December 2026: security review

I went through my own repositories and looked for ways to break them. Here it led to:

- a limit of 60 AI readings an hour, so a leaked key cannot run up the bill
- the same input limits for typed and edited menus
- a printer setup file that is made only with a key the server accepts
- tests for all of this, run on GitHub after every push

## What I would do next

- A separate key for each device. Today everyone shares one, and a lost QR code means a new key for all.
- Stock: barrels, bottles and ingredients.
