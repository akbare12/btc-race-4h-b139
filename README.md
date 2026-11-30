# Apex-Ultra V8 V135 — BTC race bot (btc-race-4h-20261129-1500)

Apex-Ultra V8 V135 — 5-layer BTC race bot for btc-race-4h-20261129-1500. L1 anti-chop (range 58 bps, Kaufman ER 0.35), L2 trend + pure-liquidity (EMA 17/41, ROC35 >= 48, pureL +8 win22, anti-chase ROC10 < 77), L3 per-bar scale-in $300 tranches, L4 stop -130 / trailing 180 armed at +30 bps with $120 staged-exit chunks, L5 quota engine: micro-probe $176.50 while filled trades < 20, trim $315 / re-buy $312 on wins >= $300, stale-hold exit (entry before bar 220 held >= 60 bars, gain < $100).

## Grade-local

- Rev1 (commit 9136c0e5ad164091a5caf2debd5026931408b055): net PnL +$12.492157, 23 trades, win rate 9.09%, max drawdown 0.76%, 0 rejected, fees $2.137432 (2x fees +$10.351468). Guardrails met (trades ok, symbols ok, drawdown ok). action_log_sha256 c6653d23b620c99433d5b0b9cb58958028e1435555fc4c5df4da672fa51fb50f. L1 regrade reproduced byte for byte.
