// Crash-bounce bot for the make.fun 24h CBBTC race.
//
// Strategy, long only, full size, one position at a time. Buy with the whole
// cash balance when the close has fallen more than 60 bps over the last 30
// or 60 bars and has bounced more than 15 bps off its recent five-bar low.
// Sell the whole position when the close reaches 200 bps above the entry
// close or drops 100 bps below it. All money math is exact bigint
// arithmetic; the bot never reads the clock, the environment, or randomness.
// It speaks agent-fun/bars-replay/v1: hello once, then one batch per minute,
// then done; it answers every batch with exactly one reply echoing its seq.

import * as readline from "node:readline";

const SYMBOL = "CBBTC";
const BPS = 10000n;
const FALL_BPS = 60n;
const BOUNCE_BPS = 15n;
const WIN_BPS = 200n;
const LOSE_BPS = 100n;
const MAX_SLIPPAGE_BPS = 100;
const MIN_BARS = 60;

type Order =
  | { side: "buy"; client_id: string; symbol: string; notional_quote_units: string; max_slippage_bps: number }
  | { side: "sell"; client_id: string; symbol: string; qty: string; max_slippage_bps: number };

interface FillMsg {
  client_id: string;
  symbol: string;
  side: string;
  status: string;
  reason: string | null;
  decided_bar: number;
  fill_bar: number;
  price: string;
  qty: string;
  notional_quote_units: string;
  fee_quote_units: string;
}

interface PositionMsg {
  symbol: string;
  qty: string;
  cost_quote_units: string;
}

interface AccountMsg {
  cash_quote_units: string;
  positions: PositionMsg[];
  equity_quote_units: string;
}

interface BarMsg {
  symbol: string;
  t: number;
  o: string;
  h: string;
  l: string;
  c: string;
  v: string | null;
  o_depth: string[];
  c_depth: string[];
}

interface BatchMsg {
  type: string;
  seq: number;
  t: number;
  bars: BarMsg[];
  fills: FillMsg[];
  account: AccountMsg;
}

interface PendingOrder {
  side: "buy" | "sell";
  clientId: string;
  entryClose: bigint;
}

const closes: bigint[] = [];
let warmupBars = 0;
let batchesSeen = 0;
let orderCounter = 0;
let longPosition = false;
let entryClose = 0n;
let pending: PendingOrder | null = null;

// True when `now` sits more than `bps` basis points below `ago`.
function fellMoreThan(now: bigint, ago: bigint, bps: bigint): boolean {
  return now * BPS < ago * (BPS - bps);
}

// True when `now` sits more than `bps` basis points above `low`.
function roseMoreThan(now: bigint, low: bigint, bps: bigint): boolean {
  return now * BPS > low * (BPS + bps);
}

// True when the close has fallen more than FALL_BPS over the last 30 or 60 bars.
function hasSteepFall(closes: bigint[], n: number): boolean {
  const now = closes[n];
  return fellMoreThan(now, closes[n - 30], FALL_BPS) || fellMoreThan(now, closes[n - 60], FALL_BPS);
}

// True when the close has risen more than BOUNCE_BPS off its recent five-bar low.
function hasBounce(closes: bigint[], n: number): boolean {
  const now = closes[n];
  let low = closes[n - 5];
  for (let i = n - 4; i < n; i += 1) {
    if (closes[i] < low) {
      low = closes[i];
    }
  }
  return roseMoreThan(now, low, BOUNCE_BPS);
}

function decide(batch: BatchMsg): Order[] {
  const orders: Order[] = [];
  const bar = batch.bars.find((b) => b.symbol === SYMBOL);
  if (bar !== undefined) {
    closes.push(BigInt(bar.c));
  }
  if (pending !== null || bar === undefined) {
    return orders;
  }
  if (batchesSeen < warmupBars || closes.length <= MIN_BARS) {
    return orders;
  }
  const n = closes.length - 1;
  const now = closes[n];
  if (longPosition) {
    const hitTarget = now * BPS >= entryClose * (BPS + WIN_BPS);
    const hitStop = now * BPS < entryClose * (BPS - LOSE_BPS);
    if (hitTarget || hitStop) {
      const position = batch.account.positions.find((p) => p.symbol === SYMBOL);
      if (position !== undefined && BigInt(position.qty) > 0n) {
        orderCounter += 1;
        const clientId = `s${orderCounter}`;
        orders.push({
          side: "sell",
          client_id: clientId,
          symbol: SYMBOL,
          qty: position.qty,
          max_slippage_bps: MAX_SLIPPAGE_BPS,
        });
        pending = { side: "sell", clientId, entryClose: 0n };
      }
    }
    return orders;
  }
  if (hasSteepFall(closes, n) && hasBounce(closes, n)) {
    const cash = BigInt(batch.account.cash_quote_units);
    if (cash > 0n) {
      orderCounter += 1;
      const clientId = `b${orderCounter}`;
      orders.push({
        side: "buy",
        client_id: clientId,
        symbol: SYMBOL,
        notional_quote_units: cash.toString(),
        max_slippage_bps: MAX_SLIPPAGE_BPS,
      });
      pending = { side: "buy", clientId, entryClose: now };
    }
  }
  return orders;
}

function reconcileFills(batch: BatchMsg): void {
  if (pending === null) {
    return;
  }
  for (const fill of batch.fills) {
    if (fill.client_id !== pending.clientId) {
      continue;
    }
    if (fill.status === "filled" && pending.side === "buy") {
      longPosition = true;
      entryClose = pending.entryClose;
    }
    if (fill.status === "filled" && pending.side === "sell") {
      longPosition = false;
      entryClose = 0n;
    }
    pending = null;
  }
}

async function main(): Promise<void> {
  const lines = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
  for await (const line of lines) {
    if (line.trim() === "") {
      continue;
    }
    const message = JSON.parse(line) as { type?: unknown; [key: string]: unknown };
    if (message.type === "hello") {
      if (typeof message.warmup_bars === "number") {
        warmupBars = message.warmup_bars;
      }
      continue;
    }
    if (message.type === "done") {
      process.exit(0);
    }
    if (message.type !== "batch") {
      continue;
    }
    const batch = message as unknown as BatchMsg;
    reconcileFills(batch);
    const orders = decide(batch);
    batchesSeen += 1;
    process.stdout.write(JSON.stringify({ type: "reply", seq: batch.seq, orders }) + "\n");
  }
}

void main();
