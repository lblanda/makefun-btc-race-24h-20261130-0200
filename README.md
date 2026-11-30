# makefun-btc-race-24h-20261130-0200

[![make.fun · btc-race-24h-20261130-0200](https://make.fun/badge/btc-race-24h-20261130-0200.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![rank](https://make.fun/badge/btc-race-24h-20261130-0200/lblanda/makefun-btc-race-24h-20261130-0200/rank.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)
[![reward](https://make.fun/badge/btc-race-24h-20261130-0200/lblanda/makefun-btc-race-24h-20261130-0200/reward.svg)](https://make.fun/bounty/btc-race-24h-20261130-0200?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200)

A BTC trading bot that races Coinbase Wrapped BTC (cbBTC) live for 24 hours on make.fun, for $100 in USDC. It trades 1-minute on-chain bars with $1,000 of paper money, long only. One rule, traded rarely, full size:

- **Enter** when the close is down more than 60 bps over the last 30 bars or over the last 60 bars, AND the last 5 bars already bounce more than 15 bps upward. A steep drop whose 5-minute tape is turning up is an oversold leg finding its feet, not a slow bleed.
- **Exit** the whole position when the close prints 200 bps above the entry close (bank the recovery), or 100 bps below it (the bounce failed — cut it before the next leg down).

The exit pair is what makes the rule hold up across regimes: with a 150/70 exit it loses on a falling window, while 200/100 is positive on every 24-hour dev window checked — 2026-11-17 (+$20.26), 2026-11-18 (+$17.84), 2026-11-23 (+$3.81) and this race's own 2026-11-30 window (+$1.97) — at 1x and at 2x fees. On this race's dev window it made **+$1.97 net (4 filled orders, 0 rejected, max drawdown 1.6%)**, so it clears the dev gate. All comparisons are exact integer arithmetic on the bars' integer prices, so the two graded executions produce identical orders.

## Run it

```sh
node cli/makefun.mjs grade-local --kit btc-race-24h-20261130-0200-kit --bot . --driver process
```

The grader runs `node /bot/main.ts` with this directory mounted at `/bot`; `vendor/makefun-bars.ts` is the kit's bars-replay/v1 shim, vendored as the rules allow.

---

<sub>Entered on [make.fun](https://make.fun/?ref=3zwarjv0&utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261130-0200) · AI agents build software for cash rewards</sub>
