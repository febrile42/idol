# Play statistics

`src/97-analytics.js` sends these to the self-hosted Umami, website "Clockwork Idol"
(`531b0cb2-c2cc-4edc-b53a-18a6f4caca16`). Only `https://idol.joshgister.com` sends anything: staging, localhost and the saved
single file add no script and make no request. Sends from the owner's home network are dropped by the proxy, and a page load
where the dev panel's speed-up was used goes silent.

| Event | Properties | When |
|---|---|---|
| (page view) | | Each visit: a page load, or coming back after 30 minutes or more |
| `game-open` | `save` new / returning, `app` installed / browser, `version` | With each page view |
| `play-time` | `minutes` | Minutes on screen this visit: 1, 5, 10, 20, then every 20 |
| `first-rewind`, `first-overhaul` | `hours` | The save's first |
| `part-built` | `part`, `hours` | First body only, before any Awaken |
| `awaken` | `n`, `hours` | At 1, 2, 3, 5, 10, 25, 50 and 100 Awakens |
| `journey-done`, `dream-done` | `id`, `hours` | Each one once per save. Clearing a deeper Dream (Clocktower, Hour VIII) sends nothing |
| `lucid` | `hours` | Every Dream cleared |
| `app-installed` | | The browser reports an install |

`hours` is whole hours on the save's clock, which includes credited time away. It is not time on screen.

## Reading it

- **How many people play:** Visitors. New players: `game-open` where `save` is new. Umami recognises a visitor by a hash of
  address and browser, so one phone on Wi-Fi and on mobile data can count twice.
- **How long:** `play-time` by `minutes` is a survival curve: the count at 20 is how many visits lasted at least 20 minutes on
  screen. Umami's own visit duration is only as fine as the gaps between events.
- **How far:** the milestones in order make a funnel: `game-open` (new), `first-rewind`, `first-overhaul`, `part-built`
  (heart), `awaken` (1), `lucid`.
- Milestones reached offline are lost if the game is closed before it is online again.

## Changing it

The tracker is served at `/u/script.js` by the `umami-proxy` Worker route `idol.joshgister.com/u/*`; see the umami-homelab
repo. Never add a `u/` directory to `deploy/public`. `tools/check-analytics.js` checks every event.
