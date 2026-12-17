# Notes for coding agents

Custom Home Assistant dashboard cards, built from `src/` into single files that HA loads from
`/config/www/cards`. Read `README.md` first: folders, cards, resource IDs, commands, deploys.

## Where to work

- Work in this clone (`C:\Users\User\OneDrive\Documents\programming\home-assistant-cards`), on `main`
  unless told otherwise. Commit and push to GitHub (`einarhg/home-assistant-cards`).
- `C:\Users\User\Documents\Home Assistant cards` is the old folder: an outdated clone. Don't work or
  commit there. Its `backup\`, `readable\`, `source\` and `_to_delete\` folders are not in git.
- `H:\www\cards` (HA's `/config/www/cards`, over Samba) is what HA runs. Never edit a card there:
  the next deploy overwrites it.

## Workflow

1. Change `src/`. Code used by two cards goes in `src/shared/`; no copying between cards.
2. `npm run build`, then `npm test` (tests load the built files). If the output is meant to change:
   `npm run test:update`, then read the snapshot changes in `git diff` and make sure every change is
   intended.
3. Deploy with `npm run deploy` (it needs `HA_TOKEN`, a user environment variable on the PC; see README,
   "Deploying"). `npm run deploy -- --dry-run` changes nothing. Without the token, change the resource
   address through HA's API (e.g. the Home Assistant MCP tools) and copy `dist/<card>.js` yourself.
   There is no CI: nothing deploys on push.
4. Check the dashboard in a browser after a deploy: the new `?v=` script loads, the card renders,
   no new console errors.
5. Commit (end the message with the `Co-Authored-By` line your tool asks for) and push to `main`.

## Rules

- Keep element names (`custom:<tag>`) and `www` file names: dashboards and resources refer to them.
- Anything in `www` can be downloaded without logging in. No tokens or passwords in card files, in
  the repo or in test fixtures. The HA token lives only in the `HA_TOKEN` user environment variable on the PC.
- Test fixtures use real HA states but: city-level coordinates (Reykjavik, lat 64.1, lon -21.9), fake
  picture tokens (`?token=test`), local image paths only (no LAN addresses).
- Change HA (dashboards, resources) through its API, never by editing `.storage` files. Keep a copy
  of a dashboard's config before changing it.
- Screenshot runs (`--shots`, pixel compares) are not needed; the snapshot tests are the check. Each
  control is tapped once per card (per label); keep it that way unless a card needs more.

## Moving a card into src/

All cards are moved (December 2026). For one taken over from elsewhere:

A move keeps the card's look and behaviour, but shared code wins over a card's own near-copy: use
`src/shared/` even when the old card differed in small ways (wording, rounding, markup), and list each
such difference from the snapshot diff for the user.

1. Fixture in `test/fixtures/<card>.mjs` from real states (include error and offline cases) and the
   card configs from the dashboards that use it.
2. Record snapshots from the live file:
   `node test/run.mjs <card> --update --file <card>=H:/www/cards/<card>.js`
3. Write `src/cards/<card>/` (see README, "How a card is built"), reusing `src/shared/`. Build.
   Compare with the live recording (`npm test`): every difference must be intended (shared code
   replacing a near-copy) or fixed.
4. `npm run test:update`; the other cards must still pass unchanged.
5. Deploy and check in the browser. Keep the old live file in the old folder's `backup\`.
6. Move the card's `readable\` and `source\` copies to `_to_delete\`, update the README table, commit, push.
