<p align="center"><img src="public/logo.svg" width="150" alt=""></p>
<h1 align="center">slidecast</h1>
<p align="center"><b>Present any HTML slide deck in ways PowerPoint never could: a presenter view with your notes, your phone as a remote, and an audience that follows you live and takes part.</b></p>
<p align="center"><a href="https://pablomg02.github.io/slidecast/"><b>See how it works on the website →</b></a></p>
<p align="center">
  <a href="https://github.com/Pablomg02/slidecast/actions/workflows/test.yml"><img src="https://github.com/Pablomg02/slidecast/actions/workflows/test.yml/badge.svg" alt="tests"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-818cf8" alt="MIT license"></a>
</p>

## What is slidecast?

More and more presentations are written as a web page: you ask an AI
assistant for a deck and get back one `index.html`. It looks great, but it
lacks what PowerPoint gives you on presentation day: speaker notes only you
can see, a preview of what comes next, a timer, a remote control, a second
screen for the audience.

slidecast adds all of that to any HTML deck. You run it on your computer (or
on a small server), open the **presenter view** on your screen and the
**viewer** on the projector, and from then on every screen showing the deck
moves with you: the projector, your phone, your audience's laptops.

<p align="center"><img src="docs/assets/diagram.svg" alt="Diagram: the presenter view on your screen sends the next slide to slidecast, which shows the same slide live on the projector, the audience's laptops and phones" width="760"><br><sub>How it works</sub></p>

- **Presenter view**: current and next slide, speaker notes, timer, clock,
  and a button to black out every screen. Drag the dividers to give more
  room to the slide, the next one or your notes. It also works on a phone.
- **Viewers in sync**: every screen follows your slides within a second.
- **Any remote**: keyboard, a presentation clicker, or your phone.
- **An audience that takes part**: viewers raise their hand, with an optional
  note, and you queue and answer them from the presenter view. They can give
  a name only you see, or stay anonymous.
- **Live polls and quizzes**: give a slide a question with its answers, and
  mark the right ones if it has a solution; launch it from the presenter view
  and everyone answers from their own device while the results, anonymous,
  fill in live on your screen, secret to everyone else until you show them.
- **Contest mode**: turn a quiz into a game. Right answers score points,
  faster ones more if you want, with an optional countdown; each phone shows
  its own points and place, the projector the top 10 when you choose, and you
  download the ranking as a spreadsheet.
- **Rooms you open and close**: open the deck you are about to present with
  one click; the main address takes everyone to it.
- **A join screen**: one button puts a QR code, the address and, if you
  allow it, the viewer password on the projector, so the room gets in in
  seconds.
- **Notes and polls in the browser**: write them slide by slide in the admin
  panel; they are saved next to the deck.
- **Made for AI decks**: a deck is just a folder with an `index.html`. The
  [deck format](docs/deck-format.md) includes a prompt to give your AI
  assistant.
- **Yours**: it runs on your computer, your network or your own server. No
  account, no cloud service, no tracking. English and Spanish interface.

<p align="center"><img src="docs/assets/presenter.png" alt="The presenter view: the current slide, the next one, speaker notes, timer, clock and controls" width="640"><br><sub>The presenter view</sub></p>

## What you can do with it

From the simplest setup to the most complete one:

1. **A laptop and a projector.** A teacher plugs the laptop into the
   projector. The laptop screen shows the presenter view with notes and
   timer; the projector shows the slides. Exactly like PowerPoint's presenter
   mode, but for HTML.
2. **Your phone as a remote.** Leave the laptop on the lectern and walk
   around the room: the presenter view on your phone shows your notes and
   moves the slides on the projector.
3. **The audience follows on their own devices.** Students or colleagues open
   a link on their laptop or phone and see the slides there, in step with
   you. Handy in large rooms, for people at the back, or for anyone joining
   remotely.
4. **Everyone at their own pace.** You choose what viewers may do: stay
   locked to your slide, go back to re-read an earlier one (and return to
   you with one click), or browse the whole deck freely. You can change it in
   the middle of the talk.
5. **Interactive slides.** An HTML slide can contain anything a web page can:
   simulations, sliders, quizzes, live charts, videos. Each person can play
   with them on their own screen while you keep presenting.

A deck is a web page, so the possibilities are endless: if a browser can show
it, slidecast can present it.

## Getting started

### What you need

- **[Node.js](https://nodejs.org) 20 or newer.** Download the *LTS* version
  from its website and install it like any other program.
- **slidecast itself.** Either click the green **Code** button at the top of
  this page and choose **Download ZIP** (then unzip it), or, if you use git:

  ```bash
  git clone https://github.com/Pablomg02/slidecast.git
  ```

The commands below are typed in a terminal (on Windows: *PowerShell*) opened
in the slidecast folder.

### 1. On your own computer

This is all you need for a laptop and a projector.

```bash
npm install
./start.sh
```

On Windows, type `npm start` instead of `./start.sh` and then open
<http://127.0.0.1:4321/admin> in your browser.

Your browser opens slidecast's admin page. There:

1. Upload your deck: a single `.html` file, or a `.zip` with the deck's folder.
2. Click **Presenter** next to your deck.
3. Click **Open viewer** in the presenter view, drag that new window to the
   projector and press `F` for full screen.

That's it: move through the deck from the presenter view with the arrow keys
or a clicker. No password is needed while everything happens on your
computer. To stop slidecast, press `Ctrl+C` in the terminal or close it.

**No deck yet?** Try the demo: `node bin/slidecast.js serve examples/demo`
and open the address it prints.

### 2. On your local network

For your phone as a remote, or for an audience on the same Wi-Fi as you.

Other devices need a password to present, so set one first (8 characters or
more, with at least one letter and one digit). You only do this once:

```bash
node bin/slidecast.js passwd presenter
./start.sh --network
```

On Windows, the second line is `npm start -- --host 0.0.0.0`.

slidecast prints the addresses other devices can use, something like
`http://192.168.1.20:4321`. Then:

- **On your phone**, open `http://192.168.1.20:4321/<deck>/present` and type
  the presenter password.
- **Open the room**: in the admin page click **Open** next to the deck.
  Rooms start closed, so nobody can watch before you are ready.
- **Your audience** opens `http://192.168.1.20:4321` (it goes straight to the
  open room) or `http://192.168.1.20:4321/<deck>/view`; no password.

`<deck>` is the deck's *Name in URL* in the admin page. You can also share
just `http://192.168.1.20:4321/<deck>`: it opens a page where each person
chooses to watch or to present.

<p align="center"><img src="docs/assets/selector.png" alt="The deck page: a preview of the first slide, a Watch button for viewers and a smaller Presenter link" width="420"></p>

If you also want to upload decks from another device, set an admin password
too: `node bin/slidecast.js passwd admin`.

> [!TIP]
> If the other devices cannot connect, check that they are on the same Wi-Fi,
> and that your computer's firewall allows connections on port 4321. Some
> public or university networks block connections between devices; in that
> case use one of the options in the next step.

### 3. From anywhere

To reach slidecast from other networks (your phone on mobile data, an audience
following from home, a server that is always on), see
**[Access from other networks](docs/remote-access.md)**. It covers:

- **Tailscale**, to connect your own devices (laptop and phone) wherever they
  are;
- **Cloudflare Tunnel**, to share a public link with anyone, from your own
  computer or from an always-on Raspberry Pi.

## Making decks

Any HTML presentation works best when slidecast knows where its slides are.
The quickest way to get one is to ask your AI assistant: copy the prompt in
**[docs/deck-format.md](docs/deck-format.md#instructions-for-your-ai-assistant)**,
add what your talk is about, and upload the `index.html` it gives you.

To start from a working example instead, run
`node bin/slidecast.js new my-talk` and edit `decks/my-talk/index.html`.

Speaker notes, and each slide's poll, are written in the admin panel
(**Edit notes**). They are stored in a `deck.json` file next to the deck, so
they travel with it (your AI assistant can write polls there too). While
presenting, an admin also finds **Edit notes** next to **Open viewer**: it
opens the editor in a new tab at the slide being shown, and saved notes reach
the presenter view at once.

## During the presentation

### Keys

These work in the presenter view, and most presentation clickers send them,
so clickers work out of the box.

| Key | Action |
| --- | --- |
| `→` `↓` `Space` `PageDown` `Enter` | Next step |
| `←` `↑` `Shift+Space` `PageUp` `Backspace` | Previous step |
| `Home` / `End` | First / last step |
| `B` or `.` | Black out every viewer's screen (press again to come back) |
| `F` or `F5` | Full screen (a clicker's "start" button sends `F5`; it does not reload the page) |
| `L` | In a viewer: back to the presenter's slide |
| `P` | In the presenter view, on a deck with the shared pointer: laser on / off |

Hold a next or previous key down to move through the slides quickly. The
media keys for next and previous track work too.

Clicker connected to the projector's computer instead of yours? When the
viewer window is allowed to present (on the computer running slidecast, or
after signing in as presenter), it shows a *Controlling* badge and the clicker
drives the presentation from there too. *Stop controlling* turns it back into
a plain viewer.

### What viewers may do

Chosen per deck in the admin panel, and switchable live from the presenter
view:

- **Follow the presenter**: viewers always see your slide.
- **Can go back** (default): viewers can look at earlier slides, never ahead
  of you; a *Back to live* button returns to your slide.
- **Browse freely**: viewers can browse the whole deck.

A viewer who tries a move the mode does not allow gets a short notice saying
why.

### Your audience: names, hands and the room

Each deck is a **room**. The admin opens and closes it (in the admin panel,
or with **Open room** / **Close room** in the presenter view). The main
address follows the open room: with one open it goes straight there, with
several it shows a list to choose from (this can be turned off), and with
none a page asking for the link. A room can also be **Hidden**: it is open,
but reached only through its link, so it is never listed and the main
address never goes to it (this hides it, it does not protect it: for that,
give the deck a viewer password). Viewers
cannot enter a closed room: they wait and join by themselves when it opens.
Presenters can always enter, to get ready. Closing a room sends everyone out
and forgets them.

On joining, viewers are asked for a name, or join anonymously as
"Participant 007". Only presenters see the names; viewers see only their own.
They can **raise their hand**, with a note of up to 280 characters. In the
presenter view:

- **Hands** lists them: *Queue* puts one in the queue, *Attend* moves it to
  the top and tells the viewer you are attending to them, *Resolve* lowers
  the hand and deletes the note. *Lower all* clears them all, and the switch
  turns hands off (during an exam, say).
- **People** lists who is in the room. *Remove* takes someone out, and
  reloading the page does not bring them back. If they come back with a new
  identity (another browser, a private window), tick **Do not admit more
  people**: whoever is in stays, nobody new gets in.
- The admin can also remove another presenter's device; that device then
  needs the password again.

**The join screen.** The QR button beside the tabs of the presenter view (on
a phone, under **More**) puts a join screen on every screen showing the deck
with presenter rights (the projector, not the audience's own devices): a QR
code that opens the deck, the address to type and, if the admin allows it,
the viewer password. A strip above the notes says it is on and takes it off;
moving the slides, launching a poll, showing its results or the ranking take
it off too, and blanking the screens hides it meanwhile.

The address is the one each screen opened slidecast at. A screen opened at
`localhost` shows this computer's address on the local network instead (when
slidecast listens there, as with `--network`), and says so when it has none.
If the audience comes in by another address, such as a Cloudflare tunnel,
set it once in the admin panel as **Address for the audience**.

To show the viewer password, tick **Show the viewer password on the join
screen** in the deck's **Settings**. slidecast keeps only a one-way hash of
each password, so the first time it asks you to type the current one (or
set a new one); from then on it keeps that password in clear in
`config.json` until you untick the box, and the deck's presenters can see
it.

### Polls

A slide can carry a poll: a question and 2 to 10 answers to choose from, with
one answer or several allowed, or a number or a text the audience types
(below). Write it in the notes editor (**Add a poll**, under the
slide's notes) or in `deck.json` ([deck format](docs/deck-format.md#deckjson)).
Tick **Correct** next to the right answers to make it a question with a
solution; leave them all unticked for an opinion poll.

- **Launch it.** On a slide with a poll, the presenter view says so above the
  notes: **Launch poll**. On a computer the **Poll** tab then shows the
  results growing as answers arrive; on a phone, **See** opens them in a
  pop-up.
- **The audience answers on their devices.** On a computer, or a phone on its
  side, the slide shrinks and the poll appears on its right; on a phone held
  upright, under the slide. Each participant answers once and may change
  their answer while answers are open; the poll can be minimised to look at
  the slide, and comes back with one tap. As in any poll without accounts,
  someone could answer again from a private window: **Do not admit more
  people** (in **People**) stops that once everyone is in.
- **The results are anonymous** and live on the presenter view, never saying
  who answered what. Until you show the results, viewers see only their own
  answer, and the projector (the viewer window of the presenter, controlling
  or not) how many answered, so nobody leans towards the leading answer.
- **Number and text answers.** Instead of options, a poll can ask the
  audience to type a number (right within a margin you set, absolute or a
  percentage) or a text (right if it matches the answer or one of the other
  accepted ones, ignoring capitals, spaces, accents, punctuation and symbols). In the
  editor, choose it in **Type of answer**. Only you see what people typed,
  grouped and counted; the projector and the phones show only the right
  answer and how many got it. Without a right answer it is an open question.
- **Right answers.** If the poll has them, you see them marked from the start,
  with how many got it right, partly right or wrong. Viewers and the projector
  see them only once you close the answers and show the results: each viewer
  is told whether they got it right. With several answers to choose, choosing exactly the right
  ones is right, only some of them is partly right, and any wrong one makes
  it wrong. A right answer fixed in the editor applies at once, even to a
  poll already answered.
- **Closing and showing the results.** **Close and show results** (green)
  stops voting and shows everyone the results, with the right answers if
  there are any. Under **More options**: **Close without results** stops
  voting and keeps the results secret, to show them later; **Show results** /
  **Hide results** at any time (shown while answers are open, viewers follow
  the counts live, but the right answers wait until answers close); and
  **Reset poll**. Once closed, **Reopen answers** resumes voting with the
  results secret again, for a second round.
- **It stays until you take it away.** The poll stays on the screens while
  you go on through the slides. **Take off the screens** (light blue) hides
  it, keeping its answers, and back on its slide **Show again** brings it back
  as it was. **Reset poll** takes it back to before it was launched: off the
  screens, with no answers, ready to launch again (when you give the talk
  again, or to another group). Launching another slide's poll puts
  it in place of the one on the screens, so a quiz with a poll per slide
  takes one click per question.

### Contest mode

Turn it on in the deck's **Settings** (**Contest mode**): the polls with right
answers then score points and make a ranking. There you set the points per
question (1000), the countdown (30 s, or none) and the slowness penalty (50 %:
a right answer at the last second earns half). In the notes editor each poll
can give other points, another countdown or none, or stay out of the contest.
The scoring, with examples, is in the [deck format](docs/deck-format.md#contest-mode).

- **Everyone enters with a name**, a nickname if they like, and two people
  cannot use the same one. **Ask for another name** (in the **Ranking** tab)
  makes someone pick another one, keeping their points.
- **The countdown** shows on the projector, the phones and your poll card.
  Answers close by themselves when it ends, or as soon as everyone has
  answered. With one answer to choose, a tap sends it.
- **Points count once you show the results.** After closing, **Show results**
  is in sight; each phone then says whether it was right, how many points it
  earned and why, and its place. A question closed without showing its
  results does not count yet: the **Ranking** tab lists it, and launching
  another poll asks first.
- **The ranking.** The **Ranking** tab (on a phone, under **More**) shows
  everyone live. **Show ranking** puts the top 10 on the screens until you
  take it off or move on; **Download CSV** saves it as a spreadsheet;
  **Restart contest** erases every point. A participant whose phone locks or
  whose tab closes keeps their place and comes back with the same browser.
  It all lives in memory: closing the room or restarting the server starts
  from zero, so download the CSV first.

### Same layout on every screen and the shared pointer

Every phone, laptop and projector normally draws the deck for its own
window. In the deck's **Settings**, under **Screens**, **Same layout on every
screen** (`frozen` in `deck.json`) makes them all draw it at 1920 pixels on
the long side, with the **Slide shape** you choose there, and scale it to
fit, so everyone sees exactly the same slide. Decks with a fixed stage look
as before; responsive decks lose their phone layout, and the deck's own
full-screen button stops working (`F` still works). Open screens reload by
themselves when you change this setting or the slide shape.

With it on, **Shared pointer** gives the presenter view a laser button (and
the `P` key): while it is on, your mouse over the current slide shows as a
dot on every screen showing the live step, in a colour of its own for each
presenter's device (six colours, repeated beyond six). Only from a computer
with a mouse, never from a phone. Details in the
[deck format](docs/deck-format.md#frozen-decks).

In each deck's **Settings** you can set how many presenters (devices, 1–20,
20 by default) and viewers (1–1000, 200 by default) a room takes at once, and
turn off names or hands. The admin is never turned away by the presenter
limit.

### Admin panel

At `/admin` you can upload decks, delete them (they go to a trash folder,
never erased), edit notes, set passwords, rename decks, open and close rooms,
and set each deck's viewer mode, slide shape, screen layout, shared pointer
and room limits.

**Download** gives you a deck as one `.zip` with its files and its notes
(`deck.json`); uploading that zip again gives back the same deck. **Update**
replaces a deck with a new version and keeps the notes by slide id: before
anything changes it loads the new version, shows which notes are kept and
which are deleted (those of slides or steps the new version no longer has),
and, if the zip brings its own `deck.json`, lets you choose which notes to use.
The previous version stays in the trash folder. Keep slide ids stable (names
like `intro`, not positions like `s3`) so notes stay on the right slide; the
ⓘ next to **Update** explains the rules.

Under **Appearance** you can give the site your own name (browser tab, top of
each page, home page), change the home page message and the accent colour,
and hide the "Made with Slidecast" link at the foot of the public pages. These
only change how the pages look, never how they work.

## Passwords and privacy

| Password | What it allows | Needed |
| --- | --- | --- |
| **Presenter** | Moving the slides. One for every deck, or one per deck. | When presenting from another device. |
| **Admin** | The admin panel. | When managing decks from another device. |
| **Viewer** (optional) | Watching one deck. | Only if you want to keep a deck private. |

On the computer running slidecast you are presenter and admin without any
password. From any other device, presenting and the admin panel stay closed
until you set the password. Set them with `node bin/slidecast.js passwd …` or
in the admin panel.

Passwords are stored only as one-way hashes, so nobody can read them back
(except a viewer password that the join screen shows, kept in clear while it
does). If
you forget one, set a new one on the computer running slidecast:
`node bin/slidecast.js passwd admin` (or `presenter`); add `--clear` to remove
it.

Decks run in a sandbox: a deck written by an AI or downloaded from the
Internet cannot read your passwords or act as the admin. Details in
[docs/security.md](docs/security.md).

Viewers' names, hand notes and poll answers are kept in memory only while the
room is open: they are never written to disk or to the logs, never shown to
other viewers, and they are gone when the room closes or slidecast restarts.
Poll results reach presenters only as counts.

## Updating

- Downloaded as a ZIP: download the new version and copy your `decks` and
  `.slidecast` folders into it (they hold your decks, notes, passwords and
  settings).
- With git: `git pull && npm install`, then start it again.
- On a Raspberry Pi installed with the script: `sudo slidecast-update`.

## Reference

<details>
<summary><b>Addresses</b></summary>

| Address | Who | What |
| --- | --- | --- |
| `/` | everyone | The open room; with several open, the list of them (or a page asking for the link); with none, that page. Hidden rooms do not count. A signed-in admin always gets the list of decks. |
| `/<deck>` | everyone | Choose viewer or presenter. |
| `/<deck>/view` | viewers | The deck, full window, following the presenter. |
| `/<deck>/present` | presenter | Current and next step, notes, timer, clock, controls. |
| `/admin` | admin | Decks, passwords and settings. |
| `/admin/edit/<deck>` | admin | Notes editor; `?slide=<id>&step=<k>` opens it at that step. |

</details>

<details>
<summary><b>Command line</b></summary>

```
slidecast serve [path] [--data dir] [--state dir] [--host h] [--port p] [--trust-proxy] [--open]
slidecast passwd admin | presenter [--deck slug [--viewer]] [--clear] [--state dir]
slidecast new <slug> [--data dir]
slidecast --help | --version
```

Run it as `node bin/slidecast.js …` from the slidecast folder, or install the
`slidecast` command for your user with `npm install -g .`.

- `serve <folder with index.html>` serves only that deck; `serve <folder>`
  serves every deck inside it. Default: `./decks`.
- Settings, password hashes, sessions and the live step go to `./.slidecast`.
  Both folders are ignored by git. When `./.slidecast` would end up inside the
  deck being served (`cd my-deck && slidecast serve .`), they go to
  `~/.config/slidecast` instead (`%APPDATA%\slidecast` on Windows).
- `--host 0.0.0.0` makes slidecast reachable from your network (default
  `127.0.0.1`, this computer only); default port `4321`.
- `--trust-proxy` is for Cloudflare Tunnel. Behind another proxy, make sure it
  overwrites `Cf-Connecting-IP` and `X-Forwarded-For`, or clients can choose
  their own address for the sign-in limits.
- Environment variables mirror the options: `SLIDECAST_HOST`,
  `SLIDECAST_PORT`, `SLIDECAST_DATA`, `SLIDECAST_STATE`,
  `SLIDECAST_TRUST_PROXY=1`.

</details>

## Documentation

- [Access from other networks](docs/remote-access.md): Tailscale and
  Cloudflare Tunnel.
- [Raspberry Pi with Cloudflare Tunnel](docs/deploy-raspberry.md): an
  always-on server, installed with one command.
- [Deck format](docs/deck-format.md): folder layout, `deck.json`, the API a
  deck exposes, and a prompt for your AI assistant.
- [Security](docs/security.md): threat model, protections, reporting a
  vulnerability.

## Contributing

Bug reports, ideas and pull requests are welcome: see
[CONTRIBUTING.md](CONTRIBUTING.md). For security problems, follow
[SECURITY.md](SECURITY.md) instead of opening a public issue.

## License

[MIT](LICENSE) © Pablo Magariños Docampo
