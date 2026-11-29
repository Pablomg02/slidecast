# Security

slidecast is meant to be reachable from the Internet (for example through
Cloudflare Tunnel) by an audience that should only *watch*, while one person
presents and administers. This page lists what it protects, from whom, and how.

## Threat model

| Who | Can | Must not be able to |
| --- | --- | --- |
| Anyone with the URL | watch open rooms of decks that have no viewer password, give a name, raise a hand, answer the poll on the screens | present, administer, read speaker notes or polls not yet shown, see other viewers' names, notes or answers, answer twice as the same participant, watch a closed room |
| Viewer with a deck's viewer password | the same, for that deck | anything else |
| Presenter | drive the decks their password covers, read their notes, see the room's names and hands, show polls and their results, show a pointer on everyone's screen, put the join screen on the screens (with the viewer password, if the admin lets it show it), remove viewers | administer, open, hide or close rooms, remove other presenters, see who answered what |
| Admin | everything | — |
| A deck's own code (written by an AI, downloaded…) | run inside its slide | read sessions, call the API, act as the person viewing it |
| Another website the admin visits | — | make the admin's browser change anything in slidecast |

Out of scope: an attacker with a shell on the server, or with the `config.json`
file (it holds the secret that signs deck links).

## Measures

**Passwords.** Admin, presenter (global or per deck) and per-deck viewer
passwords are hashed with scrypt (N=16384, r=8, p=1, 16-byte random salt,
64-byte key) and compared in constant time. They are set with
`slidecast passwd` or from the admin panel, must have 8 characters or more with
at least one letter and one digit, and are never logged. They are never
stored in clear either, with one exception the admin chooses: a viewer
password the join screen shows (see *Join screen*). (Passwords set before
this rule keep working.)

**No password, no remote access.** When no password covers a role (admin, or
presenter for a deck), that role is granted only to "local direct" requests:
from a loopback address, addressed to `localhost`, `127.0.0.1` or `[::1]` (so a
website whose domain is made to resolve to 127.0.0.1, "DNS rebinding", gets
nothing), **and** without any of `X-Forwarded-For`, `Forwarded`,
`X-Real-IP`, `Cf-Connecting-IP`. `cloudflared` connects from localhost too, but
always adds `Cf-Connecting-IP`, so a fresh install exposed through a tunnel
refuses presenters and admins until passwords are set. `serve` warns when it
listens on a non-loopback address without passwords.

**Sessions.** One cookie, `sc_session`: 32 random bytes. The server stores only
its SHA-256, so a leaked `sessions.json` gives no usable cookie. Flags:
`HttpOnly`, `SameSite=Lax`, `Path=/`, and `Secure` on HTTPS (also behind a proxy
with `--trust-proxy` and `X-Forwarded-Proto: https`). Sessions expire after
7 days idle and 30 days in total. Every login issues a new id (no fixation).
Changing a password removes the scope it protected from every session, at once
(open WebSockets lose control on their next command and get no more notes),
also when the change is made with the CLI while the server runs. Deck links
already handed out keep working until they expire (see *Decks are untrusted
code*).

**Cross-site requests.** Every non-GET request (on any path, so `/%61pi/…`
cannot slip past) and every WebSocket upgrade
must carry an `Origin` header naming the same host as the request; otherwise
403. JSON APIs accept only `application/json` (no `text/plain`, which a
cross-site form could send) and uploads only `application/zip` / `text/html`
on the admin route.

**Brute force.** A whole class often signs in at once from one school
address (NAT, or one IPv6 /64), so `/api/login` counts *failed* attempts
against an address, never right ones, and gives each browser a tighter budget
of its own. Each password is limited on its own (admin, global presenter, a
deck's own presenter or viewer password; decks without their own presenter
password share the global one):

| Limit | Admin | Presenter | Viewer |
| --- | --- | --- | --- |
| Failures per address, per minute / hour | 5 / 20 | 10 / 50 | 60 / 300 |
| Failures from all addresses together, per hour | 100 | 300 | 1 000 |
| Per browser: attempts in 5 s, failures in 15 min | 3, 10 | 3, 10 | 3, 10 |

A browser is told apart by the `sc_device` cookie, a random id set on its
first attempt; a script that drops it just starts over and is still held by
the address limits. A guess counts as a failure while it is being checked, so
guesses sent in parallel cannot slip past a limit. Once a limit is reached the
login answers `429` with `Retry-After` and `{"retryAfter": seconds}`, even
for the right password, and the page says when to try again and counts down on
its button. The admin's own machine (local direct) is never held back by the
all-addresses cap, which otherwise anyone could fill to lock the admin out.
Requests that cannot test a password (unknown scope or deck, no password set)
are answered first and count for nothing.

Checking a password (scrypt) costs CPU and 16 MB of memory, so at most 2 run
at once and up to 200 more wait their turn: a crowd only makes sign-ins a
little slower. Past that the login answers `503` with `{"error": "busy"}` and
`Retry-After` (an estimate of how long the queue takes to drain), counts for
nothing, and the page tries again by itself.

Every failed attempt is logged
at `warn` level as `login failed` with the address, scope and deck (never the
password), and a block as `login locked`. Behind a proxy (`--trust-proxy`) the
client address comes from `Cf-Connecting-IP` or the first `X-Forwarded-For`
entry; without it these headers are ignored. That is right for Cloudflare,
which overwrites `Cf-Connecting-IP`; another proxy must overwrite both
headers, or clients can pick their own address.

**Connections.** At most 500 live (WebSocket) connections per client address
and 1 200 in total, plus 100 more kept for presenters so a full audience
cannot lock them out; further ones are closed with code 4429 and the page
retries later. 500 leaves room for a large class behind one school address.

**Rooms and participants.** A deck's room is closed until the admin opens it.
In a closed room viewers get no deck link and their connection only waits to
be told the room opened; presenters may still enter. As with viewer
passwords, deck links handed out before the room closed keep serving the
deck's files (never its notes) until they expire. Each room takes at most
1–1 000 viewers (200 by default; extra connections are closed with 4409 and
retry) and 1–20 presenter devices (20 by default; a device is a session, or
the computer running slidecast, with a window that can drive the deck); the
admin is never refused.

A viewer without presenter rights joins as a participant: the server gives
it a random 32-byte token, which the page keeps in `localStorage` for that
deck and sends inside the WebSocket (never in a URL, so it cannot end up in
logs); the server stores only its SHA-256. Presenters see a separate random
id, never the token. Removing a participant bans its token until the room
closes, so reloading does not undo it; a new token (another browser) gets
in unless a presenter turned on *do not admit more people*. There is no ban
by IP address: a whole class may share one. The admin can remove a
presenter's device, which takes that deck (and the global grant) out of its
session. Abuse limits, all enforced by the server: new participants, 200 per
minute per address and twice the viewer limit (plus 50) per room; raising a
hand, 2 per 5 s and 4 per 30 s; renaming, 5 per 30 s; any participant
message, 30 per 10 s, beyond which the socket is closed.

Names (up to 40 characters) and hand notes (up to 280) are cleaned of control
and direction-override characters, shown as text (never HTML), kept in
memory only, sent only to presenters of that deck, and never written to disk
or logged. A participant whose page is gone is forgotten after two minutes;
closing the room, or restarting the server, forgets everyone.

**Contest mode** (0009). Names become required and unique in the room, and
the top 10 (names and points) appears on the projector when a presenter
shows it; each participant receives only its own points and place.
Presenters see the whole ranking and can download it as a CSV
(`/api/decks/<slug>/contest.csv`, presenter rights required); cells that a
spreadsheet would run as a formula (`=`, `+`, `-`, `@`) are prefixed with
`'`. Answer times are taken by the server on its monotonic clock when the
answer arrives, never from the device. Named participants who answered are
kept, offline, until the room closes, they are removed, or contest mode is
turned off; like everything else about polls, the ranking lives in memory
only.

**Shared pointer** (0010). Off by default, and only on decks that are also
`frozen`. Only presenter windows may send it (`{t:'ptr'}`, role and rights
re-checked on every message; participants and plain projector pages get
`forbidden`; a projector tab that controls the slides is a presenter window).
Everyone else in the room receives a small integer per presenter device
(its colour) and coordinates from 0 to 10 000, never a device id, session or
name. Positions are relayed and forgotten: never written to disk, logged or
put in the room's state. Limits: the presenter page sends at most about 15
positions a second, plus one every 1.5 s while the mouse is held still; the
server relays at most 30 a second per device and drops the rest, and skips
moves for sockets with more than 16 KiB queued. A deck's own code cannot send
it: the message goes over the page's WebSocket, which the sandboxed iframe
has no access to.

**Join screen** (0011). Only presenter windows may turn it on or off
(`{t:'share', on}`, rights re-checked on every message). Its content goes
only to windows with presenter rights in that room (the presenter view and
projector pages), and each send re-checks those rights: a window that lost
them is closed with 4401 instead. Participants never receive it. The
address shown is the admin's **Address for the audience** (only an http or
https origin, no path, no user or password), else the `Origin` of that
screen's own WebSocket (already checked against `Host`), else, for a screen
at a loopback name, this computer's private IPv4 address when the server
listens on all interfaces (bridges, VPNs and link-local addresses left
out). A crafted `Origin` can therefore change only what its own window
shows.

The viewer password is shown only if the admin ticks **Show the viewer
password on the join screen** for that deck. As only its hash exists, turning
it on asks for the current password, checked against the hash (admin only),
or takes a new one set while it is on. That copy is kept in clear in
`config.json`, next to the hash it belongs to: any change of that hash
(admin panel, `slidecast passwd`, also while the server runs) deletes it,
unless the new password was set for a room that still shows it; unticking
the box or deleting the deck deletes it, and the server rewrites a copy the
CLI wrote for a room that stopped showing it meanwhile. It is never sent to
the admin panel, never logged, and reaches screens only while the join
screen is on. Anyone who may present the deck can see it then, which is the
point: it is meant for the people in the room. Keep it off for decks whose
viewer password must stay with the admin.

**Polls.** A poll's text is read from the deck's `deck.json` by the server
when a presenter shows it, never taken from a message, and shown as text
(never HTML). Participants receive a poll only while it is on the screens,
its results only once a presenter shows them, and its right answers and
whether they got it right only once answers are also closed: nothing about
the right answers reaches them, or the projector's screen, while answers are
open. Projector windows that do not control the slides receive the counts
only once shown; one that controls them connects as a presenter, receives
them, and keeps them off its screen until shown. They can answer only that
poll, once per participant (a new answer replaces the previous one, from
any of its windows), with options, or a number or a text of up to 150
characters, that the server checks; at most 10 answers per 10 s. A participant is a browser, not a person: like any poll without
accounts, someone opening private windows, or a script, can answer more than
once, within the limit of new participants (200 per minute per address, and
the room's size); *do not admit more people* stops new participants. A
removed participant's answer is deleted; one whose page has been gone for
two minutes keeps it. Results are anonymous: presenters and projectors
receive only counts and, for number and text polls, what was typed, grouped
without names and shown as text (never HTML), and only while their session
may still present. A projector that does not control the slides never
receives the typed answers, nor the other accepted answers of a text poll;
one that controls them receives them like any presenter and keeps them off
its screen. Participants and projectors get a number or text poll's right
answer only once answers close and the results are shown. The
server keeps each participant's answer, by its random id, only to show it
back to them. Answers live in memory only, are never written to disk or
logged, and are forgotten when the room closes or the server restarts.

**Decks are untrusted code.** Each deck runs in `<iframe sandbox="allow-scripts">`
without `allow-same-origin`, so it gets an opaque origin: it cannot read
slidecast's cookies, storage or API. Every file under `/_deck/` is also sent with
`Content-Security-Policy: sandbox allow-scripts allow-popups
allow-popups-to-escape-sandbox; frame-ancestors 'self'`, so an HTML or SVG file
inside a deck stays sandboxed even when opened directly. The iframe gets its
files through a path token (HMAC-SHA256 of deck and expiry with a 32-byte
server secret, valid 7 days) issued only to clients allowed to view the deck;
a token claiming a later expiry than the server issues is refused. A token is
not tied to the deck's viewer password: after that password is set or
changed, links already handed out keep serving the deck's files (not its
notes) until they expire. The deck's `deck.json` (speaker notes) is never
served on that path, under any spelling (`DECK.JSON` on macOS or Windows) or
other link to the same file. Messages between the page and the deck carry no
secrets.

What a deck *can* do is send the bridge's own messages: "the user pressed
next", "I moved to step 5", "blank". In a viewer tab that controls the live
deck (the projector), those reach everyone, as real key presses inside the
deck must. So a hostile deck shown on the projector can move or blank its own
deck for the audience; it cannot touch other decks, notes or sessions.

**Pages.** slidecast's own pages send `Content-Security-Policy: default-src
'self'; script-src 'self'; style-src 'self'; …` (no inline scripts or styles),
`X-Content-Type-Options: nosniff` and `Referrer-Policy: same-origin`; admin
pages also forbid framing (`frame-ancestors 'none'`, `X-Frame-Options: DENY`).
Speaker notes are Markdown rendered with raw HTML disabled.

**Uploads.** Zip files are read entry by entry before anything is written:
absolute paths, `..`, backslashes, NUL bytes, symlinks, encrypted entries,
zip64, more than 5 000 entries or more than 300 MB uncompressed are rejected,
and inflating stops at each entry's declared size (zip bombs cannot lie their
way past it). The request body is limited to 100 MB. Files are written to a
staging folder and only then moved into place; a replaced or deleted deck is
moved to `trash/` in the state folder, never deleted. The zip is inflated in
memory before it is written, so a large upload briefly needs as much RAM as
its uncompressed size (up to 300 MB): mind it on a small Raspberry Pi.

An update from the admin panel is staged first: the new version is unpacked
(same checks) into a hidden `.stage-<id>` folder of the decks folder, which is
never listed as a deck. It lives at most 30 minutes, one per deck, and leftover
staging folders are removed when the server starts. While it waits, it is
served only at `/_stage/<id>/<token>/`, with a signed token whose subject
(`stage:<id>`) can never be a deck name, and with the same sandbox, headers and
`deck.json` refusal as any deck. Confirming re-reads the current notes under
the deck's lock and refuses (409) if the deck was replaced in the meantime.

**Download.** `GET /api/admin/decks/<slug>/download` is admin-only, and it is
the only way to read a deck's `deck.json` over HTTP. The zip leaves out hidden
files and folders (any path part starting with `.`) and anything that is not
a regular file, symlinks included.

**Deck files.** Paths are resolved and checked to stay inside the deck folder,
also after resolving symlinks. Hidden files and folders (any path part
starting with `.`, such as `.git/` or `.env`) are never served. A deck's
`index.html` is prepared (bridge injected, gzipped) once per file version, so
repeated requests for a large deck cannot stall the server.

**Secrets on disk.** The state folder is created with mode 0700 and its files
with mode 0600. `decks/` and `.slidecast/` are git-ignored so personal decks and
secrets do not end up in a repository by accident. The state folder never
defaults to a place inside the deck being served: run from inside a deck
folder, `serve` and `passwd` use `~/.config/slidecast`.

**At the edge.** With Cloudflare in front, Cloudflare Access on the admin
paths and a managed challenge on the sign-in pages stop most automated attacks
before they reach slidecast; see the Raspberry Pi guide.

## Reporting a vulnerability

Please report security problems privately through GitHub's
[*Report a vulnerability*](https://github.com/Pablomg02/slidecast/security/advisories/new)
form, not in a public issue.
Include what you found, how to reproduce it and its impact. You will get an
answer as soon as possible.
