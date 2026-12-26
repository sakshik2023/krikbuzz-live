# Krikbuzz Live
A live cricket match centre: simulated T20 match, next-ball chances, predictions, fan chat and "Ask the match".

## Run it (Node.js 22)
    npm run setup                       # once
    cp server/.env.example server/.env  # then edit it (Windows: copy server\.env.example server\.env)
    npm run build
    npm run db                          # terminal 1, leave running
    npm start                           # terminal 2 -> http://localhost:3000

## Test
    npm test                            # rule tests
With the server running, also run the API contract test:

    BASE_URL=http://localhost:3000 npm test
    (PowerShell: $env:BASE_URL="http://localhost:3000"; npm test)

## Map of the code
- server/src/engine  scoring (cricket rules), pickBall, predictions, simulator (the loop)
- server/src/ws      live feed and reconnect replay
- server/src/routes  sign-in, matches, predictions, chat, ask
- server/src/ai      AI call, commentary, moderation, ask
- web/src            React screens

## Real matches
Set CRICKET_API_KEY to show real scores in the "Real matches" tab (cached 15 minutes, scores only).
The free CricketData.org terms are for personal, non-commercial use.

## Choices
- One ball every 2.5 s. `seq` never resets, also when the demo match restarts.
- Over 1 of the next innings can be guessed while the current innings is played.
- A right range scores 10, the neighbouring one 3. An over cut short is not scored.
- The AI never writes numbers in "Ask": it names the question, code counts from saved balls.

## Deploy free on Render
Push to GitHub, then Render -> New -> Blueprint -> choose the repo (render.yaml).
The free server sleeps after 15 idle minutes: add a free uptime monitor on /api/health.
Free Render PostgreSQL expires after 30 days.

## Limits
- `odds.sample.json` is made up. For real odds see server/scripts/buildOdds.ts (npm run odds).
- Without GEMINI_API_KEY or GROQ_API_KEY, commentary is plain text and Ask/moderation use simple rules.
- AI commentary is throttled (one line per 15 s, only with viewers) to stay inside free limits.
- One server only: chat rate limit and live connections are kept in memory.
