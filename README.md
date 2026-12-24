# Secret Joker

A private, real-time multiplayer card game for 2–20 players. Built with Node.js and browser APIs, with no external runtime dependencies.

## Run

Requires Node.js 20 or newer.

```sh
npm start
```

Open http://localhost:3000. Create a room and share its invite link with players who can reach the same server. For LAN play, use the host computer's LAN address instead of localhost. Set the PORT environment variable to change the port.

```sh
npm test
```

## Playing

1. Set a name and avatar. Create a normal room or tournament, or join using a six-character code.
2. The host starts once at least two players have joined.
3. On your turn, draw from the deck or discard pile. Select a card and discard to end the turn. A card taken from the discard pile cannot immediately be discarded.
4. Select three or four cards forming a pure sequence and choose Reveal Secret Joker. The revealed card's rank becomes wild for everyone for the rest of the round.
5. To declare, select cards and assign them to each group. Select the remaining card and choose Declare / Show. Invalid declarations are rejected without a penalty.
6. Round summaries show deadwood and cumulative points. In tournaments, players reaching the score limit are eliminated.

## House rules

The implementation uses the rules supplied in the brief with these choices for unspecified details.

- The Secret Joker is a randomly drawn physical card reserved outside the deck. Its reveal is public.
- A declaration requires at least one pure sequence. Other groups may be sequences or sets, with distinct suits within a set. Aces may be low or high, with no wraparound.
- Deadwood is minimized over non-overlapping melds. Number cards score their face value, aces and face cards score 10, and revealed wildcards score zero.
- Normal games can continue for additional rounds. Tournament scores accumulate until one player remains.
- A disconnected host is replaced after roughly 30 seconds if another player is online. A disconnected player's turn is automatically drawn and discarded after roughly 90 seconds while others remain online.

## Architecture and limits

`engine.js` contains the authoritative rules. `server.js` serves the UI, accepts actions over HTTP, and streams per-player state over server-sent events. Other hands and the closed deck are withheld until the round summary. `app.js` manages local grouping, preferences, and reconnects. Profiles and history use local storage, and the active room session uses session storage so refreshes preserve the seat.

Rooms live in server memory and are lost on restart. Run one server process for this version. Internet deployment needs an always-on Node host with support for streaming responses. Horizontal scaling and durable room storage are not included.

## Deploy on Render

1. Push this project to a GitHub or GitLab repository.
2. In Render, choose **New → Blueprint** and connect the repository.
3. Review the service defined in `render.yaml` and apply the Blueprint.
4. Open the service's `onrender.com` URL after the deploy finishes. Share invite links from that URL.

Alternatively, create a **Web Service** with the Node runtime, build command `npm install && npm test`, start command `npm start`, and health check path `/health`. Render provides `PORT` automatically.

The Blueprint selects the free instance. Free services can spin down when idle. Any restart, redeploy or spin-down loses active rooms because they are held in memory. For longer sessions, consider an always-on instance and durable shared storage.

Tests cover deck scaling, melds, declarations, scoring and elimination, turn actions, and HTTP room creation/joining with private views.

## Card artwork

The traditional card faces and joker are from [The Public Domain Deck](https://github.com/AustinGabriel/Public-Domain-and-CC0-Playing-Cards), distributed under CC0. The license is included in `assets/cards/LICENSE.txt`. The emerald card back was designed for this project.
