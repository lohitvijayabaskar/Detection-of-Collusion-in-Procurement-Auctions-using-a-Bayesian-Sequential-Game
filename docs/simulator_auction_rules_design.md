# Design proposal: Italy-style and Japan-style auction rules in the simulator (IMP-4)

Status: proposal only. Nothing in this document has been implemented or run. It needs the user's
approval before any code change, because it adds a new simulator design and new splits.

## Why

LIT-3, IMP-1, IMP-2 and IMP-3 show our four detectors stay near AUC 0.45-0.58 on Italy and Japan
and do not beat the variance screen or isolation forest. Sparse training (IMP-2) helped Brazil a
little and Italy not at all; shorter windows (IMP-3) changed nothing consistently. Two facts from
the real data (docs/experiment_log.md, D2) are still missing from the simulator:

- Italy is an average-bid auction. The winner is never the lowest bid (0 of 276 tenders), and
  `Bid_value` = 100 x PTE x (1 - rebate/100). Our win/loss, cover-tracking, repeat-win and gap
  features assume the lowest bid wins.
- Japan looks like a price-floor system: the lowest bid wins in 84 % of tenders, and bids pile up
  near a floor.

Whether this is the main cause is a hypothesis, not a finding. The proposal tests it.

## What would change

1. `MarketSpec` and `MarketConfig` get one new field, `rule`, with values `first_price` (default,
   current behaviour), `average_bid` and `price_floor`. With the default, the random-number stream
   and every existing table stay bit-identical, so existing splits, hashes and the locked results
   are untouched. This is checked by a test that compares an old table to a regenerated one.
2. `average_bid`: the buyer excludes the highest and lowest bids, computes the mean of the rest,
   and awards to the bid closest below it (disqualifying bids above it). Honest firms bid as now;
   the winner is chosen by the rule. Only the winner (and so the capacity backlog and the
   mechanisms' view of who won) changes.
3. `price_floor`: the buyer publishes a floor as a fraction of the estimate. Bids below it are
   disqualified, so honest firms clip to the floor, which creates the bunching seen in Japan.
4. Collusion mechanisms: first version reuses the existing eight mechanisms unchanged on top of
   the new rules. They were written for first-price auctions, so some will behave differently
   (for example cover bidding changes meaning under average-bid). Writing rule-specific
   mechanisms is a possible later step and is out of scope here.
5. New splits `tuning_italy`, `calib_italy`, `validation_italy` and the same for `japan`, each
   built like the sparse splits (honest sets plus the eight mechanisms). The `test` split is not
   used.

## Setting the parameters without leaking real labels

Rule parameters (floor ratio, rebate spread, bidders per tender) would be taken from label-free
summaries of the real tenders: bid-to-PTE ratio distributions and bidders-per-tender counts. No
collusion label is read. The summaries are written into the log before any run. This is a mild
form of tuning to the real data, and the log will say so. The real tenders are then scored once
with the pre-registered design; no design is chosen by looking at real AUC.

## Pre-registered hypotheses (to be copied to the log before running)

- H1 (guard): detectors trained on dense + sparse + new-rule markets keep dense macro LOMO AUC
  within 0.01 of the IMP-2 pooled fits, and keep false alarms on every honest set at or below
  10 %.
- H2: new-rule validation AUC (Italy-style, Japan-style) is above the IMP-2 pooled fits.
- H3: real tender AUC rises in the matching country (Italy for average-bid, Japan for floor) for
  at least three of four detectors. A failure here is reported as is.
- H4 (stated, not expected): any of our detectors beats the best simple screen in that country.
  I do not expect this, because the best screens score 0.62 (Italy) and 0.73 (Japan) and the
  detectors start at 0.45-0.58.

## Cost and risk

- Work: simulator change and tests, new splits, one retrain over seeds 0-2, one real-data score.
  I do not have a time estimate. I would run a small pilot first, time it, and ask before any run
  longer than about 2 hours.
- Risk 1: the real-data gap may be mostly label noise, small samples (Brazil 101 tenders) or
  other differences, in which case this changes little. The earlier steps gave only modest gains.
- Risk 2: editing `bidrig/datasets.py` and the simulator changes any design hash that covers
  them, so the frozen designs' hashes must be rechecked.
- Risk 3: new code needs tests (default-rule equivalence, rule outcomes, determinism).

## Approval needed

1. Go ahead with the simulator change and new splits as described.
2. Confirm the label-free parameter-setting rule above.
3. Confirm that a single real-data scoring run is allowed once H1 passes.
