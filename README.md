# Krikbuzz Live
A live cricket match centre: simulated T20 match, next-ball chances, predictions, fan chat and "Ask the match".

Live link: _add your Render link here after deploying_
Repository: https://github.com/sakshik2023/krikbuzz-live

## What has been built

| Area | What it does |
|---|---|
| Accounts | Sign up and log in. Two roles: fan and admin |
| Live match | An India v Australia T20 demo that bowls a ball about every 2.5 seconds and restarts when it ends |
| Live feed | WebSocket updates, with replay of missed balls after a reconnect |
| Next ball | Percent chance of each outcome, from the batter, bowler, pitch and chase pressure |
| Predictions | Guess the runs in an over. 10 or 3 points. Leaderboard |
| Chat | 5 messages per 10 seconds, with moderation |
| AI commentary | Extra commentary lines added after the score has arrived |
| Ask the match | Answers counted from saved balls, with ball numbers as proof |
| Innings summary | Three highlights from the finished innings |
| Scores | Real match scores from CricketData.org (scores only) |
| Extras | Offline scorecard, voice questions, wicket alerts |
| Scaling | Optional Redis so two or more servers can share one match |

**Built with:** TypeScript, Node.js 22, Express 5, `ws`, PostgreSQL (plain SQL through `pg`), React, Vite, zod, bcryptjs, JSON Web Tokens, Redis (optional), web-push.

### How one ball travels

    timer (every 2.5 s) or admin button
      -> lock the match row in PostgreSQL
      -> probability engine -> pick an outcome -> apply cricket rules
      -> save the ball and new state, score predictions, COMMIT
      -> send to every viewer over WebSocket (through Redis if there are several servers)
      -> later: AI commentary and wicket alerts (the score never waits for them)

A ball is sent only after it is saved, so viewers never see a ball that the database does not have.

## Project flow

### 1. When the server starts
1. Creates any missing database tables.
2. Creates or updates the admin account.
3. Loads players and ratings.
4. Starts the web server, API and WebSocket on one port.
5. Takes the database lock. The server that holds it starts bowling.

### 2. When a fan opens the site
1. The browser loads the React app and shows any balls it saved earlier.
2. It asks `GET /api/matches` for the match state, open overs and next-ball chances.
3. It loads the last 50 chat messages.
4. If it saw the match before, it fetches the missed balls for the "catch me up" banner.
5. It opens the WebSocket with `since=<last seq>` (a first visit gets the last 30 balls).

### 3. Every 2.5 seconds (one ball)
1. Lock the match row and read the state and pitch.
2. Start the next innings if the last one has ended.
3. Work out the outcome chances (engine 3).
4. Pick one outcome (engine 4).
5. Apply the cricket rules (engine 5).
6. Save the new state and the ball with the next `seq` (engine 6).
7. If the over is complete, give prediction points.
8. COMMIT, then send the ball with the open overs and next chances.
9. Separately: queue it for AI commentary, and send an alert if it is a wicket.

### 4. What a fan can do

| Action | Flow |
|---|---|
| Sign up or log in | Form -> server checks -> token saved in the browser |
| Predict | Choose a range -> server checks the over has not started -> saved -> scored when the over ends -> leaderboard |
| Chat | Send -> rate limit -> moderation -> saved -> sent to every viewer |
| Ask | Question -> AI names the type -> code counts from saved balls -> answer with proof |
| Reconnect | Send last `seq` -> receive missed balls in order -> continue live |

### 5. Match cycle
Innings 1 (India) -> innings 2 (Australia chases) -> a new match begins. An innings ends at 20 overs, 10 wickets, or when the target is reached.

## Status against the overview
**Built** means the code exists and works on a development computer. **Nothing is confirmed on a live link yet**, and the rules say mandatory items count only there.

| Requirement | Status | What is left |
|---|---|---|
| M1 Auth and roles | Built | Check on the live link |
| M2 Live feed and scoreboard | Built | Check on the live link |
| M3 Realtime and replay | Built | Run the 50 viewer test on the live link |
| M4 Predictions and leaderboard | Built | Check on the live link |
| M5 Chat, rate limit, moderation | Built | Test AI moderation with a real key |
| M6a AI commentary for every ball | **Partly** | Every ball has a plain line at once. AI lines follow in batches, only with a key and viewers, and a rejected line stays plain. Untested with a real key |
| M6b Ask the match | Built | Handles a fixed list of question types. Test with a real key |
| M7 Product quality | Built | Test with a screen reader and on a real phone |
| G1 Two servers with Redis | Built, tested locally | The free deployment runs one server |
| G2 Innings summary | Built | Test with a real key |
| Bonus: wicket alerts | Built, **delivery not tested** | Add VAPID keys and test |
| Bonus: offline scorecard | Built, tested locally | Check on the live link |
| Bonus: voice Ask | Built, **microphone not tested** | Test in Chrome |
| Engineering: tests and docs | Built | Commit in small steps with clear messages |

## Run it (Node.js 22)
    npm run setup                       # once
    cp server/.env.example server/.env  # then edit it (Windows: copy server\.env.example server\.env)
    npm run build
    npm run db                          # terminal 1, leave running
    npm start                           # terminal 2 -> http://localhost:3000

`npm run db` starts a local PostgreSQL on port **15432**. No separate installation is needed. Tables are created when the app starts.

### Settings (`server/.env`)
Never commit this file.

| Name | Needed? | Purpose |
|---|---|---|
| `JWT_SECRET` | Yes on a live site | Signs logins. Without it, logins end at every restart |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | For admin | Creates or updates the admin account at start |
| `DATABASE_URL` | Live site only | PostgreSQL address. Leave unset on your computer |
| `GEMINI_API_KEY` | For AI | Main AI service |
| `GROQ_API_KEY` | Optional | Backup AI service |
| `CRICKET_API_KEY` | Optional | Real scores |
| `REDIS_URL` | Optional | Only for two or more servers |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Optional | Wicket alerts |

### Common problems (Windows)

| Message | Fix |
|---|---|
| `ECONNREFUSED ... 15432` | The database is not running. Run `npm run db` in another window |
| `lock file "postmaster.pid" already exists` | Stop the old Postgres process, delete `server\.pgdata\postmaster.pid`, run `npm run db` again |
| The page looks old | Run `npm run build`, restart, then press Ctrl+F5 |

## Test
    npm test                            # rule tests
With the server running, also run the API contract test:

    BASE_URL=http://localhost:3000 npm test
    (PowerShell: $env:BASE_URL="http://localhost:3000"; npm test)

There are 23 tests. Without a running server, 22 pass and the contract test is skipped. They cover:

- cricket rules: strike change, wides, no balls, free hit, end of over, end of innings
- thousands of random balls without breaking a limit
- which overs are open for guesses, and the points
- Ask answers counted from balls, and refusals
- next-ball chances, batter strength, pitch and chase pressure
- innings summary and rejection of made-up numbers
- shared surnames in commentary, and allowed push addresses

Other checks:

    node server/scripts/load50.mjs ws://localhost:3000   # 50 viewers for 30 seconds
    npm --prefix server run check                        # 2000 innings per pitch, prints averages

## Map of the code

    server/src/
      index.ts            starts everything and connects the parts
      engine/             the match engines
      ai/                 AI call, commentary, moderation, ask, summary
      routes/             sign-in, match, real scores, alerts
      ws/hub.ts           live feed and reconnect replay
      db/                 connection and schema.sql
      redis.ts            optional Redis connection
      chatLimit.ts        5 messages per 10 seconds
      leaderboard.ts      leaderboard with a 2 second cache
    server/scripts/       local database, odds, ratings, checks
    server/test/          tests
    web/src/
      App.tsx             page layout and tabs
      useLiveMatch.ts     live connection and recovery
      api.ts              calls to the server
      components/         one file per part of the screen
    web/public/           service worker, app manifest, icon

### The seven engines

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

### API

| Method and path | Login | Result |
|---|---|---|
| `GET /api/health` | No | `{"status":"ok"}` |
| `POST /api/auth/signup` `{email,password,name}` | No | `{token,user}`; 409 if the email exists |
| `POST /api/auth/login` `{email,password}` | No | `{token,user}`; 401 if wrong |
| `GET /api/matches` | No | Match state, open overs, next-ball chances |
| `GET /api/matches/:id/balls?since=<seq>` | No | Balls after `seq` |
| `POST /api/matches/:id/predictions` `{innings,over,bucket}` | Fan | 201; 409 if closed or already guessed |
| `GET /api/matches/:id/predictions/mine` | Fan | Your last 5 guesses |
| `GET /api/matches/:id/leaderboard` | No | Top 50 |
| `GET /api/matches/:id/summary` | No | Latest finished innings |
| `GET /api/matches/:id/chat` | No | Last 50 messages |
| `POST /api/matches/:id/chat` `{text}` | Fan | 201; 429 too fast; 422 blocked |
| `POST /api/matches/:id/ask` `{question}` | Fan | `{answer,proof}` |
| `POST /api/matches/:id/pitch` `{pitch}` | Admin | Changes the pitch |
| `POST /api/matches/:id/simulate` | Admin | Bowls one ball now |
| `GET /api/real-matches` | No | Real scores |
| `GET /api/push/key`, `POST /api/push/subscribe` | Subscribe needs login | Wicket alerts |

Logged-in requests send `Authorization: Bearer <token>`. The match id is `demo`.

**WebSocket:** `/ws?matchId=demo&since=<seq>` sends messages of type `ball`, `commentary` and `chat`. Without `since` nothing is replayed. `since=0` replays everything.

### Database (PostgreSQL)

| Table | Holds | Safety rule |
|---|---|---|
| `matches` | Newest `seq`, current state, pitch | One row per match |
| `balls` | Every ball | `(match_id, seq)` is unique |
| `users` | Email, name, password hash, role | Email is unique |
| `predictions` | Guesses and points | One guess per fan per over |
| `chat_messages` | Accepted chat messages | |
| `push_subscriptions` | Browsers that want alerts | |
| `players` | Team and ratings | |

## Real matches
Set `CRICKET_API_KEY` to show real scores in the **Scores** tab. One answer is kept for 15 minutes and shared by all fans, because the free plan allows 100 calls a day. It shows scores only: predictions, chat and commentary stay on the demo match.

The free CricketData.org terms are for personal, non-commercial use.

## Choices
- One ball every 2.5 s. `seq` never resets, also when the demo match restarts.
- Over 1 of the next innings can be guessed while the current innings is played.
- A right range scores 10, the neighbouring one 3. An over cut short is not scored.
- The AI never writes numbers in "Ask": it names the question, code counts from saved balls.

### Reconnect and replay
1. The browser remembers the last `seq` it received.
2. After a drop it reconnects with `?since=<that number>`.
3. The server first adds the viewer to the list and holds any new messages.
4. It sends the missed balls from the database.
5. It sends the held messages, skipping balls already sent, then goes live.

The browser ignores duplicates. If it sees a gap in the numbers, it reconnects and asks again. If it is more than 200 balls behind, it starts again from the last 30.

### No repeated or lost ball numbers
Each ball is saved in one transaction that locks the match row (`SELECT ... FOR UPDATE`). The timer and the admin button also share one queue.

### Fair predictions
An over can be guessed only before it starts. The server checks this while holding a lock on the match, so a guess cannot slip in during a ball.

### Keeping the AI honest
- **Ask:** the AI only classifies the question. Code counts the answer. Questions about other matches or the future are refused. "Next ball" returns chances, never a certain answer.
- **Commentary:** a line is rejected if it has a number or a player that does not belong to that ball. This does not check every possible wrong statement.
- **Summary:** the code picks the facts. AI text with any other number is replaced by the plain title.
- **Moderation:** a word list works without AI, and the AI checks the rest. If the AI is unavailable, only the word list applies.

### Security
- Passwords are stored as bcrypt hashes.
- The server checks login and role on every protected request.
- Inputs are validated with zod.
- SQL uses parameters.
- Push subscriptions accept only known browser push services.

## Deploy free on Render
Push to GitHub, then Render -> New -> Blueprint -> choose the repo (render.yaml).
The free server sleeps after 15 idle minutes: add a free uptime monitor on /api/health.
Free Render PostgreSQL expires after 30 days.

`render.yaml` creates the web service and the database, and creates `JWT_SECRET` itself. Enter `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `GEMINI_API_KEY` when asked.

After deploying, check `/api/health`, watch the score change, then sign up and try a prediction, chat and Ask.

## Limits
- `odds.sample.json` is made up. For real odds see server/scripts/buildOdds.ts (npm run odds).
- Player ratings are demo values until you run `npm --prefix server run ratings`. Both scripts read [Cricsheet](https://cricsheet.org/downloads/) JSON files placed in `server/scripts/data`. To use the results on a live site, commit `server/odds.json` and `server/ratings.json`.
- Without GEMINI_API_KEY or GROQ_API_KEY, commentary is plain text and Ask/moderation use simple rules.
- AI commentary: balls are described a few at a time every 12 s (only with viewers), to stay inside free limits.
- The rules are simplified. For example, there is no super over, and batters crossing on a catch is not modelled.
- The model does not use batter-against-bowler history, bowling style or recent form.
- Real matches have no ball-by-ball feed.
- One server needs no Redis. For two or more, set REDIS_URL; one of them takes a database lock and bowls.
- Not load tested with 50,000 fans; free hosting will not carry that.

### What would break first at 100,000 fans
This is reasoning from the design, not a measurement.

1. **Live connections.** One server cannot hold them all. Run many servers behind a load balancer, sharing Redis.
2. **Reconnect storms.** Each reconnect reads missed balls from PostgreSQL. Cache recent balls in Redis.
3. **Database connections.** Each server uses a small pool. Add a connection pooler and read copies.
4. **Wicket alerts.** They are sent by the bowling server. Move them to a separate queue and worker.

### Tested so far
On a development computer: two servers with Redis received every ball, and the second took over when the first stopped. 1,000 and 5,000 local viewers received every ball. These are local results, not results from a live site.

Not yet tested: the live link, real AI and cricket keys, real notification delivery, the microphone and a screen reader.

## Improvements needed for real-world use

| Area | Today | Needed |
|---|---|---|
| Match data | Simulated match; real matches show scores only | A licensed ball-by-ball data feed (paid), and support for several matches |
| Probability model | Sample odds, demo ratings | Real Cricsheet odds, batter against bowler, bowling style, form, venue, tested against real results |
| Cricket rules | Simplified | Super over, batters crossing, rain rules, player changes |
| Scale | One free server | Several servers, load balancer, Redis cache of recent balls, connection pooler, load tests |
| Reliability | Free plans that sleep or expire | Paid hosting, backups, monitoring and error alerts |
| Accounts | Email and password | Email verification, password reset, login rate limit, safer session cookies |
| Chat safety | Word list and AI check | Report and block, moderator tools, more Indian languages |
| AI | Free limits; simple checks | Paid limits, stronger fact checking, more question types |
| Alerts | Sent by the bowling server | A queue and a separate worker |
| Testing | Unit tests and one contract test | Browser tests, automatic checks on every push |
| Legal | Demo use | Data licence, privacy policy, terms, and permission to use player names |

## Two servers on one computer
    REDIS_URL=redis://localhost:6379 PORT=3000 npm start
    REDIS_URL=redis://localhost:6379 PORT=3001 npm start

Redis must be running. Only one server prints `this server runs the simulator`. Stop it and the other takes over within about 3 seconds.

## Extras
- **Innings summary:** appears above the commentary.
- **Offline scorecard (PWA):** the last balls are kept in the browser. Live data is never cached by the service worker.
- **Catch me up:** after a break, a banner shows the balls, runs and wickets you missed.
- **Voice Ask:** Chrome and Edge.
- **Wicket alerts:** needs VAPID keys. At most one a minute.
- **Admin:** choose the pitch or bowl a ball immediately.
- **Accessibility:** keyboard tabs with arrow keys, visible focus, labelled fields and spoken status messages.
Innings summary, offline scorecard (PWA), voice Ask (Chrome/Edge), wicket alerts (needs VAPID keys).
