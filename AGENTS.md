# Notes for coding agents

Read `README.md` first: the workflow, the cards and their resource IDs, tests and deploying. These are
the rules on top of it.

- Work in this clone, on `main` unless told otherwise; commit and push to GitHub. End commit messages
  with the `Co-Authored-By` line your tool asks for.
- Never edit the deployed `www/cards` directory; deploy with `npm run deploy` (it needs the `HA_TOKEN` user environment
  variable). Without the token: copy `dist/chunks/*` to its `chunks` folder and every `dist/<card>.js`
  there, and change the resource addresses through HA's API (e.g. the Home Assistant MCP tools). Nothing deploys on push.
- After a deploy, check the dashboard in a browser: the new `?v=` script loads, the card draws, no new
  console errors.
- Keep element names (`custom:<tag>`) and `www` file names: dashboards and resources refer to them.
- Shared code wins over a card's own near-copy: use `src/shared/` even when the card did something
  slightly differently, and tell the user what changed (from the snapshot diff).
- Read every snapshot change in `git diff` before `npm run test:update`; each must be intended.
- No tokens or passwords in cards, the repo or test fixtures. Fixtures use fictional device IDs and city-level
  coordinates (Reykjavik, lat 64.1, lon -21.9), fake picture tokens (`?token=test`) and local image
  paths (no LAN addresses).
- Change HA (dashboards, resources) through its API, never by editing `.storage`. Keep a copy of a
  dashboard's config before changing it.
- No screenshot comparisons: the snapshot tests are the check.
