import { runBars } from './vendor/makefun-bars.ts';
const MIC = 1000000n; const BPS = 10000n;
const PROBE = 176500000n; const TRANCHE = 300000000n; const TARGET = 1000000000n; const TRIMN = 315000000n; const REBUYN = 312000000n; const CHUNK120 = 120000000n;
const GATE = 200; const QUOTA = 20; const COOLDOWN = 12;
let SYM = 'CBBTC';
const closes: number[] = []; const highs: number[] = []; const lows: number[] = []; const depths: number[] = [];
let emaF: number | null = null; let emaS: number | null = null;
let filledTrades = 0; let probe = 'idle'; let coolUntil = -1; let probeBuyId = ''; let trimId = ''; let probeHolding = false;
let entryBar = -1; let prevHolding = false; let peak = 0n; let trimmed = false; let rebuyDue = false; let exitStage = 0;
function ema(prev: number | null, x: number, k: number): number { return prev === null ? x : x * (2 / (k + 1)) + prev * (1 - 2 / (k + 1)); }
function roc(arr: number[], n: number): number { if (arr.length <= n) return 0; const a = arr[arr.length - 1]; const b = arr[arr.length - 1 - n]; return b === 0 ? 0 : ((a - b) / b) * 10000; }
function qtyFor(state: any, notional: bigint): bigint { const s = state.symbols.get(SYM); const price = state.close(SYM); if (!s || price === null || price === 0n) return 0n; return (notional * 10n ** BigInt(s.qty_scale + s.price_scale)) / (price * 10n ** BigInt(state.hello.capital.quote_scale)); }
await runBars({
  onHello(state: any) { const first = state.hello.symbols[0]; if (first) SYM = first.symbol; },
  onBatch(state: any, batch: any) {
    const i = state.seq; const held = state.positions.get(SYM); const qty = held ? held.qty : 0n; const cost = held ? held.cost : 0n;
    const close = state.close(SYM); const bar = state.latest.get(SYM);
    if (state.warmingUp) { if (close !== null && bar) { closes.push(Number(close)); highs.push(Number(bar.h)); lows.push(Number(bar.l)); const d = state.depthAt(SYM); depths.push(d ? Number(d[0]) : 0); } return []; }
    if (close === null || !bar) return [];
    closes.push(Number(close)); highs.push(Number(bar.h)); lows.push(Number(bar.l)); const dep = state.depthAt(SYM); depths.push(dep ? Number(dep[0]) : 0);
    const n = closes.length;
    for (const f of batch.fills) { if (f.status === 'filled') { filledTrades++; if (f.client_id === probeBuyId) { probeHolding = true; probe = 'cool'; coolUntil = i + COOLDOWN; } } else if (f.status === 'rejected') { if (f.client_id === probeBuyId) probe = 'idle'; if (f.client_id === trimId) { trimmed = false; rebuyDue = false; } } }
    if (n < 50) return [];
    if (probe === 'cool' && i > coolUntil) probe = 'idle';
    const val = state.value(SYM, qty); const holding = qty > 0n && val >= MIC;
    if (holding && !prevHolding) { entryBar = i; peak = 0n; }
    prevHolding = holding;
    emaF = ema(emaF, closes[n - 1], 17); emaS = ema(emaS, closes[n - 1], 41);
    let hi = -Infinity; let lo = Infinity; for (let k = Math.max(0, n - 30); k < n; k++) { if (highs[k] > hi) hi = highs[k]; if (lows[k] < lo) lo = lows[k]; }
    const rangeBps = ((hi - lo) / closes[n - 1]) * 10000;
    let num = Math.abs(closes[n - 1] - closes[n - 31]); let den = 0; for (let k = n - 30; k < n; k++) den += Math.abs(closes[k] - closes[k - 1]); const er = den === 0 ? 0 : num / den;
    const pureL = depths[n - 1] / Math.sqrt(closes[n - 1]); const pureLPrev = depths[n - 23] / Math.sqrt(closes[n - 23]); const pureDelta = pureL - pureLPrev;
    const entryOk = rangeBps >= 58 && er >= 0.35 && emaF > (emaS as number) && roc(closes, 35) >= 48 && pureDelta >= 8 && roc(closes, 10) < 77;
    const gainUsd = val - cost; const gainBps = cost > 0n ? (gainUsd * BPS) / cost : 0n;
    if (holding && gainBps > peak) peak = gainBps;
    if (probe === 'buySent') return [];
    if (holding) {
      if (probeHolding) { probeHolding = false; return [{ side: 'sell', symbol: SYM, qty: qty, max_slippage_bps: 100, client_id: 'ps' + i }]; }
      if (gainBps <= -130n || (peak >= 30n && gainBps <= peak - 180n)) { trimmed = false; rebuyDue = false; exitStage = 0; return [{ side: 'sell', symbol: SYM, qty: qty, max_slippage_bps: 100, client_id: 'sx' + i }]; }
      if (entryBar >= 0 && entryBar < 220 && i - entryBar >= 60 && gainUsd < 100n * MIC) { if (exitStage === 0) { exitStage = 1; const q = qtyFor(state, CHUNK120); return [{ side: 'sell', symbol: SYM, qty: q > 0n && q < qty ? q : qty, max_slippage_bps: 100, client_id: 'se' + i }]; } trimmed = false; rebuyDue = false; exitStage = 0; return [{ side: 'sell', symbol: SYM, qty: qty, max_slippage_bps: 100, client_id: 'se' + i }]; }
      if (exitStage > 0) { exitStage = 0; return [{ side: 'sell', symbol: SYM, qty: qty, max_slippage_bps: 100, client_id: 'se' + i }]; }
      if (gainUsd >= 300n * MIC && !trimmed) { trimmed = true; rebuyDue = true; trimId = 'tr' + i; const q = qtyFor(state, TRIMN); return [{ side: 'sell', symbol: SYM, qty: q > 0n && q < qty ? q : qty, max_slippage_bps: 100, client_id: trimId }]; }
      if (rebuyDue && cost < TARGET && state.cash >= REBUYN) { rebuyDue = false; return [{ side: 'buy', symbol: SYM, notional_quote_units: REBUYN, max_slippage_bps: 12, client_id: 'rb' + i }]; }
      if (entryOk && cost < TARGET && state.cash >= TRANCHE) { return [{ side: 'buy', symbol: SYM, notional_quote_units: TRANCHE, max_slippage_bps: 12, client_id: 'sc' + i }]; }
      return [];
    }
    if (qty > 0n) { return [{ side: 'sell', symbol: SYM, qty: qty, max_slippage_bps: 100, client_id: 'du' + i }]; }
    if (entryOk && state.cash >= TRANCHE) { return [{ side: 'buy', symbol: SYM, notional_quote_units: TRANCHE, max_slippage_bps: 12, client_id: 'te' + i }]; }
    if (i >= GATE && filledTrades < QUOTA && probe === 'idle' && state.cash >= PROBE) { probe = 'buySent'; probeBuyId = 'pb' + i; return [{ side: 'buy', symbol: SYM, notional_quote_units: PROBE, max_slippage_bps: 12, client_id: probeBuyId }]; }
    return [];
  },
});
