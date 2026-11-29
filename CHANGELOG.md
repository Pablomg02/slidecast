# Changelog

All notable changes to slidecast. Versions follow
[Semantic Versioning](https://semver.org); before 1.0, a minor version may
include breaking changes, always listed here.

## [Unreleased]

- Number and text answers. A poll can take `"type": "number"` or `"type":
  "text"` in `deck.json` (or **Type of answer** in the notes editor): the
  audience types the answer in a box instead of choosing an option. A number
  is right within `tolerance` of `answer` (absolute, or `"N%"` of the
  answer); a text is right if it matches `answer` or one of `accept`,
  ignoring capitals, spaces, accents, punctuation and symbols (only letters
  and digits count; ñ is not n). Without
  `answer` it is an open question. The presenter sees what people typed,
  grouped and counted, with the median for numbers; the projector and the
  phones only the right answer, how many answered and how many got it right.
  In contest mode it scores like a one-answer question. Decisions in plan
  0012. Protocol: `{t: 'vote', id, answer}` for these polls; poll messages
  gain `type` (all polls) and `solution`, and for presenters `answers`,
  `others` and `median`; a participant's `mine` is then a number or a text.
- Join screen. A QR button in the presenter view (beside the tabs; on a
  phone, under **More**) puts a QR code that opens the deck, the address to
  type and, if the admin allows it, the viewer password on every screen with
  presenter rights; never on the audience's devices. Moving the slides, a
  poll, its results or the ranking take it off; blanking hides it. The
  address is the screen's own, or this computer's network address for a
  screen at `localhost`, unless the admin sets **Address for the audience**
  in the general settings. A deck's **Settings** get **Show the viewer
  password on the join screen**: the server then keeps that password in
  clear in `config.json` (typed once to turn it on, kept when it changes, also
  with `slidecast passwd`, deleted when turned off or the deck is deleted).
  Decisions in plan 0011. Protocol: `{t: 'share', on}` from presenters;
  `{t: 'share', shown, url, text, protected, password, passwordMissing}` to
  presenter windows and screens. API: `audienceUrl` in
  `/api/admin/settings`, `showPassword` in room settings, `PUT
  /api/admin/rooms/:slug/shown-password`.

## [1.0.0] - 2026-11-20

First stable version: from now on, a change that breaks existing decks,
settings or commands bumps the major version.

- Removed: the **Open only this one** button, and the `only` field of
  `PATCH /api/admin/rooms/:slug`.
- Same layout on every screen and a shared laser pointer. A deck's
  **Settings** get a **Screens** section: the slide shape, **Same layout on
  every screen** (every view draws the deck at 1920 pixels on the long side
  and scales it to fit, letterboxed, so phones, laptops and the projector
  show exactly the same slide) and **Shared pointer** (needs the first): the
  presenter turns a laser on with a button or `P`, and the mouse over the
  current slide shows as a dot in that presenter's colour on every screen on
  the live step, also while held still. Open screens reload by themselves,
  on the live step, when the layout changes, and so does one that was asleep
  at that moment; the presenter's talk timer survives the reload. A frozen
  deck cannot take itself full screen (`F` still works). The AI instructions
  ask for frozen-friendly decks (embedded fonts, no layout from the window,
  fixed canvases, `aspect` written). Decisions in plan 0010. Format: `frozen`
  and `pointer` in `deck.json`. Protocol: `{t: 'ptr'}` with `on`, `x`/`y`
  (0–10000) or `off` from presenters, relayed as `{t: 'ptr', id, …}` and
  `{t: 'ptr', clear: true}`; error `pointer-off`; `state` carries `layout`
  and `pointer`; presenters' `room` rows carry `ptr`; the shell's `mode`
  message to the bridge carries `scale` for frozen decks. API:
  `/api/decks/:slug` and the deck list return `frozen`, `pointer` and
  `layout`; the admin deck PATCH accepts `frozen` and `pointer`.
- Contest mode: a deck's polls with right answers score points and make a
  ranking. Set in the deck's **Settings** (points per question, an optional
  countdown, a slowness penalty) and per poll in the notes editor (its own
  points or countdown, or out of the contest). Everyone enters with a unique
  name; one tap answers a one-answer question; answers close when the
  countdown ends or everyone has answered; phones show their points, why, and
  their place once the results are shown; the presenter's **Ranking** tab
  shows everyone, puts the top 10 on the screens, downloads a CSV and
  restarts the contest. Answer times are taken by the server. After closing a
  poll without its results, **Show results** is now in sight (for every
  deck). Decisions in plan 0009. Format: `contest` in `deck.json`, `points`,
  `time` and `contest` in a poll. Protocol: `{t: 'contest', action}` with
  `show-ranking`, `hide-ranking`, `restart`, `rename`; messages `ranking` and
  `score`; poll runs carry `contest`, `left`, `timeUp` and `scored`; errors
  `name-needed`, `name-taken`, `time-up`, `contest-off`.
- The presenter view has buttons to jump to the first and the last step,
  beside previous and next (the same as `Home` and `End`). On a phone they
  appear only with **More** open, so a thumb never jumps by mistake. To make
  room, the **Blank** button is gone: `B` (or `.`) still blanks every screen,
  and a **Screens blanked** badge says so while they are.
- Poll results stay secret until the presenter shows them. Before, closing
  answers always showed them to viewers, and the projector showed the counts
  live from the start, telling the room what people were answering. Now the
  presenter view has **Close and show results** (green) and **Take off the
  screens** (light blue) in sight, and under **More options**: **Close
  without results**, **Show results** / **Hide results** and **Reset poll**
  (red). Until shown, viewers see only their own answer and the projector
  how many answered; the right answers wait until answers are closed and the
  results shown. Reopening answers makes the results secret again.
  Presenters always see them live. Decisions in plan 0008. Protocol: `close`
  takes `results: true|false` (omitted: false), and the new actions `reveal`
  and `conceal`; runs carry `revealed`; while an open poll's results are
  shown, participants get `{t: 'poll-counts', id, counts, voters}`.
- Opening or closing a room, or any other change in the admin panel, could be
  undone by itself a moment later. The server checks `config.json` every 2 s
  for passwords changed with `slidecast passwd`, and it took its own earlier
  write, read late, for one of those: a room just opened went back to closed
  (its waiting audience stayed on "This room is closed" until a reload), and
  a password just changed in the panel could go back to the old one. Now the
  server tells its own writes apart (each one carries a new `writeId` in
  `config.json`), and from a change made with the CLI it only takes the
  passwords.
- Sign-in limits fit a class behind one school address. Before, the 6th
  person signing in within a minute from the same address got "Too many
  attempts", even with the right password, and 20 typos in an hour shut the
  whole class out for the rest of the hour. Now only failed attempts count
  against an address (viewer password: 60 per minute and 300 per hour; admin
  5 and 20; presenter 10 and 50), each browser has its own short limit (3
  attempts in 5 s, 10 failures in 15 min), and IPv6 addresses count by /64.
  When a limit is hit the page says when to try again and counts down on the
  button. Password checks wait in a queue (2 at a time), so a crowd signing in
  together only waits a little; if the queue is full the page tries again by
  itself. The overall cap is now on failures only (per password, per hour)
  and never holds back the admin's own machine. See `docs/security.md`.
- On a phone, a viewer or presenter page left in the background could stay on
  "Reconnecting…" for good once back. A connection attempt now gives up after
  10 s and tries again, and coming back to the page (visible again, restored
  by the back button, back online) reconnects at once instead of waiting. A
  connection that looks open is checked then: the page sends a `ping`, which
  the server answers with `pong`, and connects again if no answer comes in
  5 s.
- Viewer on a phone or tablet: a small button at the bottom right opens two
  arrows, previous and next (open or closed is remembered on the device).
  They replace swipes, which were easy to miss: a swipe on the viewer page no
  longer moves the slides. The arrows are hidden when the presenter makes
  everyone follow, and each one is greyed out where it cannot go. The
  presenter view keeps its swipes on the notes.
- Viewer on a touch screen: after a few seconds without touching, the first
  tap on a link or button inside a slide used to turn the slide instead of
  pressing it. It now reaches the slide.
- Live polls. A slide can carry a poll (a question and 2–10 answers, one or
  several to choose), written in the notes editor or in `deck.json`
  (`slides.<id>.poll`). The presenter view offers to launch it on its slide;
  viewers answer on their devices, with the slide shrunk beside the poll (or
  above it on a phone held upright), and can minimise it. The presenter view
  (a **Poll** tab on a computer, a pop-up on a phone) and the projector show
  the results live and anonymous; viewers see them once answers close. A poll
  stays on the screens until taken off, keeps its answers when hidden, and
  answers can be closed, reopened or reset (back to before it was
  launched). The demo deck has one.
- Polls with a solution: mark the right answers in the notes editor (or
  `correct` in `deck.json`). The presenter sees them marked, with how many
  got it right, partly right or wrong; when answers close, viewers and the
  projector see them too, and each viewer whether they got it right (partly
  right when several are to be chosen and only some of the right ones were).
  A right answer fixed in the editor applies at once, even to a poll already
  answered.
- Viewer: Enter or Space on a focused button (raise hand, poll) presses it
  instead of moving the slide.
- Updating a deck now also lists the slides whose poll would be deleted.

- Presenter view on a computer: drag the dividers between the slide, the
  next slide and the notes to resize them (a taller next slide widens its
  column). The sizes are remembered; double-click a divider for the original
  layout. A divider reached with Tab also moves with the arrow keys.
- Hold an arrow key (or any next/previous key) down to move through the
  slides quickly, up to ten steps a second. A held `B` or `F` still toggles
  only once.
- Clickers: `F5`, sent by the "start" button of many clickers, toggles full
  screen instead of reloading the page, and the next/previous track media
  keys move the slides too.
- Presenter view, for the admin: **Edit notes**, next to **Open viewer**,
  opens the notes editor in a new tab at the slide and step being presented.
  The editor takes `?slide=<id>&step=<k>` for that.
- Rooms can be **Open**, **Hidden** or **Closed**. A hidden room is open but
  reached only through its link: it is not listed and the main address never
  goes to it. With a single deck, the room can be hidden too, and the main
  address then shows the page asking for the link.
- Admin panel: a wider deck table, with each deck's links on one line and
  its buttons on the next, instead of a cramped Actions column.

## [0.2.2] - 2026-10-25

- Admin panel: **Download** a deck as one `.zip` with its files and its
  notes (`deck.json`), ready to upload again.
- Admin panel: **Update** a deck with a new version, keeping notes by slide
  id. Before anything changes it shows which notes are kept and which are
  deleted (slides or steps the new version no longer has), and, when the zip
  brings its own `deck.json`, asks which notes (and settings) to use. An ⓘ
  button explains the rules. Uploading over an existing name in the upload
  form now opens this update instead of replacing silently.

- Viewer: when nobody with a presenter session is connected (presenter
  view, or a viewer tab of a presenter, controlling or not), a small notice
  says so. It can be closed, and goes away by itself when a presenter
  comes back.
- Deck settings: the "Close" button stays in view at the bottom of the
  dialog while its content scrolls.

## [0.2.1] - 2026-10-25

- Viewer on a phone: "Back to live" no longer covers the name and
  raise-hand buttons; it sits above them, and steps aside while the hand
  note is open.
- Viewer modes have clearer names ("Follow the presenter", "Can go back",
  "Browse freely"), and the deck settings explain what each one allows.
- Viewer: trying to move where the mode does not allow (any move in
  "Follow the presenter", ahead of the presenter in "Can go back") shows a
  short notice instead of doing nothing.
- Deck settings: "Save" is now "Save changes", and the passwords below it
  sit after a double rule under their own heading, since each one is saved
  with its own button.

## [0.2.0] - 2026-10-25

- Rooms: each deck is a room the admin opens and closes, from the admin
  panel or the presenter view; "Open only this one" closes the others. Rooms
  start closed, viewers of a closed room wait and join by themselves when it
  opens, and closing a room forgets everyone in it. `/` follows the open room
  (with several open, the list of them). **Breaking:** the "Home page"
  setting is gone, and the public list is now on by default and shows only
  open rooms.
- Viewers give a name that only presenters see, or join anonymously
  ("Participant 007"), and can raise their hand with a short note.
  Presenters see raised hands and the people in the room in new tabs next to
  the notes: queue, attend (the viewer is told), resolve, lower all, turn
  hands off; remove a viewer (a reload does not bring them back) or stop
  admitting new people. The admin can remove another presenter's device.
- Per-deck room settings: presenters at once (devices, 1–20, 20 by default),
  viewers at once (1–1000, 200 by default), ask for names, allow hands.
- WebSocket limits: 500 connections per address (was 100) and 1 200 in total
  (was 1 000), plus 100 kept for presenters. Viewers no longer receive every
  join and leave, only changes of the slide state.

## [0.1.1] - 2026-10-24

- Swiping on a slider or inside `data-interactive` no longer changes slides on
  touch screens; swipes elsewhere on the slide still do.
- Appearance: the "Made with Slidecast" credit shows the logo, and a new
  setting hides the logo next to the site name. Turning the credit off no
  longer leaves "null" on the home, deck and not-found pages.
- Docker Compose starts without `deploy/.env`, as the Raspberry Pi guide
  does before the tunnel token exists.
- markdown-it 15 for speaker notes (fixes several slow-parsing cases); links
  without a scheme, like `example.com`, are still turned into links.
- fflate, only used by the tests, no longer ships in Pi and Docker installs.
- Website at <https://pablomg02.github.io/slidecast/>, in English and
  Spanish, with a demo video.
- CI builds the Docker image and checks it the way the Raspberry Pi guide
  uses it; two viewer tests no longer fail on slow CI machines.

## [0.1.0] - 2026-10-24

First public release.

- Presenter view: current and next step, speaker notes, timer, clock and a
  blackout button; works on a phone as a remote.
- Viewers follow the presenter live over WebSocket, with three modes per deck
  (follow, may go back, free) switchable during the talk.
- Clicker support, including from the projector's computer (*Controlling*).
- Admin panel: upload (`.html` or `.zip`), replace, rename and delete decks,
  edit Markdown notes stored in `deck.json`, passwords, home page behaviour
  and appearance (site name, home message, accent colour, credit).
- Decks run in a sandboxed iframe; scrypt password hashes, login rate limits,
  CSRF and cross-site WebSocket protection.
- Runs locally (`start.sh`), on a local network, through Tailscale or
  Cloudflare Tunnel, and on a Raspberry Pi with an install script or Docker
  Compose.
- English and Spanish interface.

[Unreleased]: https://github.com/Pablomg02/slidecast/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/Pablomg02/slidecast/compare/v0.2.2...v1.0.0
[0.2.2]: https://github.com/Pablomg02/slidecast/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/Pablomg02/slidecast/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/Pablomg02/slidecast/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/Pablomg02/slidecast/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/Pablomg02/slidecast/releases/tag/v0.1.0
