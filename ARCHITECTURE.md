# Architecture

One Node.js process serves the website, the API and the WebSocket. PostgreSQL holds everything that must survive a
restart. Redis is only needed when more than one server runs.

```mermaid
flowchart LR
  subgraph Browser
    UI[React app] --- Card[scorecard.ts]
    SW[Service worker] --- LS[(localStorage)]
  end
  subgraph Server
    API[Express API] --> DB
    Sim[Ball simulator] -->|1 save, then COMMIT| DB[(PostgreSQL)]
    Sim -->|2 publish| Hub[WebSocket hub]
    Sim -.->|3 later| AI[AI commentary]
    AI -.->|checked line| Hub
  end
  Hub <-->|only with 2+ servers| Redis[(Redis pub/sub)]
  Hub -->|ball, commentary, chat| UI
  UI -->|sign in, predict, chat, ask| API
  AI -.-> LLM[Gemini, then Groq]
  API -.->|ask, moderation| LLM
```

## The life of one ball

1. Every 2.5 seconds the simulator opens a transaction and locks the match row (`SELECT ... FOR UPDATE`).
2. `probability.ts` works out the chances, `ballOutcome.ts` picks one, `rules.ts` turns old state + outcome into new state + ball.
3. It saves the ball as `last_seq + 1`, saves the state, scores predictions if the over is complete, and commits.
4. **Only then** is the ball sent. A fan can never see a ball that the database does not have.
5. The AI describes it later. The score never waits for the AI.

## Data model

| Table | Key | Notes |
|---|---|---|
| `matches` | `id` | `last_seq` and the current state. This row is the lock |
| `balls` | `(match_id, seq)` | The key makes a repeated number impossible. `data` is the full ball as JSON |
| `users` | `id`, unique `email` | bcrypt hash, role `fan` or `admin` |
| `predictions` | `(user_id, match_id, cycle, innings, over_no)` | The key makes a second guess impossible. `points`, `runs`, `cancelled` are filled when the over ends |
| `chat_messages`, `push_subscriptions`, `players` | | |

`cycle` counts how often the demo match has restarted. `seq` never restarts.

## How a reconnecting fan gets missed balls

1. The browser remembers the last `seq` it handled and reconnects with `?since=<seq>`.
2. The hub adds the fan to the list **first**, but holds new messages for them. If it read the database first, a ball bowled
   between the read and the join would be lost.
3. It sends every ball with `seq > since`, in order. The last 300 balls come from memory (`shared.ts`); only a fan who was
   away longer (over 12 minutes) needs a database read of their own.
4. It sends the held messages, skipping any ball already sent, and the fan is live.
5. The browser ignores a `seq` it has seen, and reconnects if it ever sees a gap.

**A rush of returning fans.** `shared.ts` lets everybody who asks at the same moment share one database answer: the match, the
scorecard, the chat and the last balls. An answer is thrown away when a new ball or message is sent, so it is never behind the
live feed. It also lives for one second at most, in case a message from another server is lost. Measured on one laptop with
`npm run rush`, 300 fans returning together: 2,725 database transactions before, 20 after; slowest fan 887 ms before, 175 ms after.

## How the AI is stopped from inventing stats

The AI never produces a number that reaches a fan unchecked.

| Feature | What the AI does | What code does |
|---|---|---|
| Ask | Only names the question type, player and over | Counts the answer from saved balls and lists the ball numbers. Unknown questions are refused |
| Commentary | Rewrites the facts of one ball | Refuses a line with a wrong number, a player not in that ball, or an event the ball does not prove (a "six" for a four, "bowled", "fifty"). It is retried once; otherwise the line written by code stays |
| Summary | Retells three facts | Picks the facts. Refuses text with another number or player |
| Moderation | Judges a message | A word list decides first. The AI has 1.8 s |

What this does **not** catch: a wrong description without a number, name or known event, such as "a gentle push" for a hard hit.

## Trade-offs

| Choice | Why | Cost |
|---|---|---|
| Simulator inside the API server | One thing to deploy | A server restart pauses the match for a few seconds |
| Database lock chooses the one bowling server | No extra service; a new server takes over when the lock is freed | Up to about 3 s without a ball |
| Ball stored as JSON | The stored ball is exactly the message that is sent and replayed | Queries need an index on expressions |
| Only the last 5 matches keep their balls | The match loops forever: about 34,000 balls a day would fill a free database, and `since=0` would return all of them | Older balls are gone. Points stay |
| `scorecard.ts` shared by server and browser | Both count the same way, and live balls need no extra request | The file must not import anything |
| Commentary by code first, AI after | Every ball has a line at once, even with no AI quota | Two styles of line; AI lines are marked |
| AI commentary in groups, only with viewers, with a daily limit | Free AI plans allow few calls, and Ask and moderation need them too | An AI line can arrive about 12 s after its ball |
| Balls waiting for the AI are held in memory, not in a job queue | Nothing extra to run. The database knows which lines are still by code, so the server that starts bowling picks up the last 20 | A line that failed twice may be tried again after a restart |
| Moderation limited to 1.8 s | Five slow checks took over 10 s, which switched the chat limit off | If the AI is slow, only the word list decides |
| Sign-up limit for the whole site, not per address | Behind the hosting proxy a bot can fake its address. Hashing passwords is slow, so a flood could stop the site | During a flood, new people must wait up to 5 minutes. Logging in still works |
| An over cut short is cancelled, not scored | Three balls are not a fair over | Those guesses earn nothing |
| Token in `localStorage` | Simple, and the API needs Bearer tokens | A script injection could read it. React escapes all text, and there is no raw HTML |

## Screen design

- **The score is never lost.** When the big scoreboard scrolls away, the header shows a small one (`MiniScore`).
- **Phone first.** The sections are at the bottom, near the thumb. On a wide screen they move beside the ball-by-ball list.
- **One colour means one thing.** Green can be pressed. A four, a six and a wicket look the same in every place (`chip()`).
- **The run chart has no library.** `RunChart.tsx` draws the scorecard as SVG, and its title says who is ahead.
- **Dark mode** follows the phone's setting: only the colour values at the top of `styles.css` change.

## What breaks first at 100,000 fans

Reasoning from the design, not a measurement.

1. **Connections on one server.** Each ball is one `send` per fan in one Node.js thread. Split fans over many servers; the
   Redis fan-out for that already exists in `hub.ts`.
2. **Everyone reconnecting at once** after a network drop. The browser waits a random time and the answers come from memory, so
   the database is safe, but one server must still accept and answer every connection. More servers share that work.
3. **Database connections.** Many servers with small pools add up: use a connection pooler and read copies.
4. **Leaderboard.** It adds up all points on each refresh, shared for 2 seconds. Keep running totals in a Redis sorted set.
5. **Chat.** Every message goes to every fan. Split it into rooms or send samples.
