# Krikbuzz Live

A live cricket match centre: a simulated T20 that never stops, with ball-by-ball commentary, predictions, fan chat,
a full scorecard and "Ask the match". Built for India AI Open, Round 2 (Full Stack Developer, Build).

- **Live link:** https://krikbuzz-live-krai.onrender.com
- **How it works and why:** [ARCHITECTURE.md](ARCHITECTURE.md)

## Test logins

| Role | Email | Password | Can also |
|---|---|---|---|
| Fan | rounik@example.com | sakshi@071125 | Predict, chat, ask |
| Admin | sakshi@example.com | rounik@061025 | Choose the pitch, bowl a ball |

These are made for reviewers from server settings. You can also sign up; every new account is a fan.

## Feature status

"Built" means it works on a development computer. The last column says what was really checked.

| Requirement | Status | Checked |
|---|---|---|
| M1 Auth and roles | Built | Contract test: 401 without login, 403 for a fan on `simulate`. 429 after 10 wrong passwords |
| M2 Live feed and scorecard | Built | 50 random matches: batters + extras always equal the score |
| M3 Realtime and replay | Built | 50 local viewers got every ball; a viewer that dropped out missed none |
| M4 Predictions and leaderboard | Built | Two full matches played through PostgreSQL, every over scored once |
| M5 Chat, rate limit, moderation | Built | Word list and limit tested. AI moderation tested with a stand-in AI only |
| M6 Commentary and Ask | Built | Guardrails tested, also with a stand-in AI that lies. **Not yet tested with a real key** |
| M7 Product quality | Built | 320 px, 390 px and desktop, light and dark. Keyboard, text contrast (4.5 or more) and labels checked. **Not tested with a screen reader** |
| G1 Two servers with Redis | Built | Tested on one computer in an earlier version. The free site runs one server |
| G2 Innings summary | Built | Yes |
| Bonus: offline scorecard (PWA) | Built | Yes, on a local server |
| Bonus: voice Ask | Built | **Microphone not tested** |
| Bonus: wicket alerts | Built, off without VAPID keys | **Delivery not tested** |

## Run it (Node.js 22)

    npm run setup                       # once
    cp server/.env.example server/.env  # then fill in what you need
    npm run build
    npm run db                          # terminal 1, leave running (a local PostgreSQL, nothing to install)
    npm start                           # terminal 2 -> http://localhost:3000

Every setting is explained in [server/.env.example](server/.env.example). No setting is required locally.

## Test

    npm test                                            # unit tests
    DB_TEST=1 npm test                                  # also plays matches through PostgreSQL (needs npm run db)
    BASE_URL=http://localhost:3000 npm --prefix server run contract     # the required API, against a running server
    node server/scripts/load50.mjs ws://localhost:3000  # 50 viewers and a reconnect, 30 seconds, prints PASS or FAIL
    npm --prefix server run rush                        # 300 fans reconnect together, counts database work, 35 seconds

GitHub runs all of these except the last on every push (`.github/workflows/test.yml`).

## Deploy

The live link must work until 31 January, so check the limits of free plans:

1. **Database: Supabase (free).** Create a project in Singapore. Copy the **Session pooler** address (port 5432, not 6543:
   the bowling lock needs a session). Add `?sslmode=no-verify` to the end; the connection is encrypted, but the
   certificate is not checked. A free *Render* database is deleted after 30 days, and a free *Neon* one has too few compute
   hours for a match that never stops.
2. **Site: Render.** New -> Blueprint -> this repository. Fill in `DATABASE_URL`, the accounts and `GEMINI_API_KEY`.
3. **Keep it awake.** A free Render service sleeps after 15 minutes without visitors. Let a free uptime monitor open
   `/api/health` every 5 minutes. The free plan has 750 hours a month: enough for one service, not for two.
4. **Check the live link** in a private window:

       BASE_URL=https://YOUR-SITE npm --prefix server run contract
       node server/scripts/load50.mjs wss://YOUR-SITE

## AI usage log

Built with AI tools, as the rules allow.

| Where | How AI was used | How it was checked |
|---|---|---|
| First version (match engine, API, live feed, website) | Claude (claude.ai chat) helped design the architecture and wrote the code from my brief | I ran it on my laptop, tried the screens, and rejected the first colour design |
| 27 Dec: review against the brief | Claude Code compared the code with the brief and ran it | Each problem was reproduced before it was fixed |
| 27 Dec: fixes and scorecard | Claude Code wrote the prediction scoring fix, commentary checks, more Ask question types, shared scorecard, database clean-up, tests, and these documents | Unit, database, contract and 50 viewer tests |
| 27 Dec: screen design | Claude Code redesigned the website: scoreboard, bottom navigation, run chart, dark mode | Screens compared before and after; keyboard and contrast checked |
| 27 Dec: reconnect rush and restarts | Claude Code added shared answers (`shared.ts`) and made AI commentary continue after a restart | Measured with 300 fans before and after; server crashed on purpose while balls waited |
| 27 Dec: limits for bots | Claude Code added limits for sign-up and Ask (`limits.ts`) | 500 sign-ups sent at once while a real fan logged in |
| In the product | Commentary, question type, moderation, summary wording | Code checks every AI reply. See ARCHITECTURE.md |

**What broke, and the fix**

| Problem | Fix |
|---|---|
| An over that began with a wide was scored at once, from that wide alone (about 1 over in 25) | An over is complete only after a legal sixth ball |
| The commentary check accepted "a huge six" for a four | Every claim must be proven by the ball |
| "Kohli runs three" passed because the over was 4.3 | Numbers in words must be this ball's runs |
| "Who hit the most sixes?" gave the total number of sixes | Its own question type |
| A slow AI made five chat messages take over 10 s, so the chat limit never applied | Moderation has 1.8 s |
| Balls were kept forever, so the database would fill up and `since=0` would return everything | Balls of the last 5 matches are kept |

## The seven engines

| # | Engine | File | What it does |
|---|---|---|---|
| 1 | Data | `engine/data.ts`, `engine/players.ts` | Teams, players, ratings (0 to 100), pitch types. Ratings are stored in the `players` table |
| 2 | Match state | `engine/matchState.ts` | Score, wickets, balls, target, batters, free hit, innings and stage |
| 3 | Probability | `engine/probability.ts` | Likelihood of each outcome of the coming ball |
| 4 | Ball outcome | `engine/ballOutcome.ts` | Picks one outcome at random, weighted by likelihood |
| 5 | Rules | `engine/rules.ts` | Old state + outcome = new state and the ball to save |
| 6 | Saving and events | `engine/simulator.ts`, `ws/hub.ts` | The loop: play, save, score guesses, send |
| 7 | AI commentary | `ai/commentary.ts` | Describes balls after they are sent |

`engine/predictions.ts` holds the guessing rules. `engine/leader.ts` chooses which server bowls.

**How the probability works.** Outcomes are counted for three stages: powerplay (overs 1 to 6), middle (7 to 15) and death (16 to 20). Each count is then adjusted:

    weight = count x e^(adjustment)

| Factor | Effect |
|---|---|
| Better batter | Fewer wickets and dot balls, more boundaries |
| Better bowler | More wickets and dot balls, fewer boundaries |
| Batting pitch | More boundaries, fewer wickets |
| Bowling pitch | The opposite |
| Chase needing over 8 an over | More boundaries and more wickets |
| 7 or more wickets down | Fewer boundaries |
| Free hit | Only a run out can dismiss |

The chances are estimates from this model. Nobody can know the next ball.

## API

| Method and path | Login | Result |
|---|---|---|
| `GET /api/health` | No | `{"status":"ok"}` |
| `POST /api/auth/signup` `{email,password,name}` | No | `{token,user}`; 409 if the email exists |
| `POST /api/auth/login` `{email,password}` | No | `{token,user}`; 401 if wrong |
| `GET /api/matches` | No | Match state, open overs, next-ball chances, and which optional features are on |
| `GET /api/matches/:id/balls?since=<seq>` | No | Every stored ball after `seq` |
| `POST /api/matches/:id/predictions` `{innings,over,bucket}` | Fan | 201; 409 if closed or already guessed |
| `GET /api/matches/:id/predictions/mine` | Fan | Your last 5 guesses |
| `GET /api/matches/:id/leaderboard` | No | Top 50 |
| `GET /api/matches/:id/scorecard` | No | Batting, bowling, extras, fall of wickets of the current match |
| `GET /api/matches/:id/summary` | No | Latest finished innings |
| `GET /api/matches/:id/chat` | No | Last 50 messages |
| `POST /api/matches/:id/chat` `{text}` | Fan | 201; 429 too fast; 422 blocked |
| `POST /api/matches/:id/ask` `{question}` | Fan | `{answer,proof}` |
| `POST /api/matches/:id/pitch` `{pitch}` | Admin | Changes the pitch |
| `POST /api/matches/:id/simulate` | Admin | Bowls one ball now |
| `GET /api/real-matches` | No | Real scores |
| `GET /api/push/key`, `POST /api/push/subscribe` | Subscribe needs login | Wicket alerts |

Logged-in requests send `Authorization: Bearer <token>`. The match id is `demo`.

**WebSocket:** `/ws?matchId=demo&since=<seq>` sends messages of type `ball`, `commentary` and `chat`. Without `since` nothing is replayed. `since=0` replays every stored ball (the last 5 matches).

## Limits

- The match is simulated. Odds (`odds.sample.json`) and player ratings are demo values; `npm --prefix server run odds` and
  `run ratings` can count real ones from [Cricsheet](https://cricsheet.org/downloads/) files in `server/scripts/data`.
- Rules are simplified: no super over, and batters crossing on a catch is not modelled.
- The scorecard does not name the fielder of a catch, because the simulator does not choose one.
- Limits: 60 sign-ups in 5 minutes for the whole site, 5 chat messages in 10 seconds and 30 questions a minute for one fan.
  Ask uses the AI at most 100 times a day for one fan and 500 for the site; after that the built-in question reader answers.
  They stop simple bots, not a large attack. Without Redis they are kept in memory and start again after a restart.
- The password guessing limit is always kept in memory, per server.
- No email verification or password reset.
- With `CRICKET_API_KEY`, a "Real" tab shows real scores from CricketData.org (personal, non-commercial use), at most 15 minutes old.
