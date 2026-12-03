# Arcane Bot Yard

The bot yard as a website: the vault, every trading day with each bot's buys and sells, the bots, and the lab's tests.
Practice (paper) money only. No real trades.

- `index.html` and `app.js` are the page.
- `data/yard.js` holds the numbers. The yard's exporter rewrites it, together with `version.json`.
- Open pages check `version.json` every minute and load the new numbers when it changes.
