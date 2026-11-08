import { useState } from "react";

import { postBuyer } from "./api";
import type { BuyerResult } from "./types";

export const RULES: { id: string; label: string }[] = [
  { id: "first_price", label: "First price" },
  { id: "average_bid", label: "Average bid (Italian-style)" },
  { id: "price_floor", label: "Price floor (Japanese-style)" },
];
const pct1 = (x: number) => `${(100 * x).toFixed(1)}%`;
const pct0 = (x: number) => `${Math.round(100 * x)}%`;
const signed = (x: number) => `${x >= 0 ? "+" : "-"}${Math.abs(100 * x).toFixed(1)}%`;

/** Pure: a plain sentence comparing what an honest market costs under the rules tried so far. */
export function honestPriceReading(tried: BuyerResult[]): string {
  if (tried.length < 2) return "";
  const sorted = [...tried].sort((a, b) => a.kinds.honest.price - b.kinds.honest.price);
  const cheap = sorted[0];
  const dear = sorted[sorted.length - 1];
  const label = (r: BuyerResult) => RULES.find((x) => x.id === r.rule)?.label ?? r.rule;
  const gap = dear.kinds.honest.price / cheap.kinds.honest.price - 1;
  return `With no cartel at all, the buyer pays ${pct1(dear.kinds.honest.price)} of the estimate under ${label(dear)} and ${pct1(cheap.kinds.honest.price)} under ${label(cheap)}: ${pct1(gap)} more just from the rule.`;
}

/** The buyer's side: pick an auction rule and see the price paid with and without a cartel. */
export default function Buyer() {
  const [rule, setRule] = useState("first_price");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tried, setTried] = useState<BuyerResult[]>([]);

  const play = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await postBuyer(rule);
      setTried((t) => [...t.filter((x) => x.rule !== r.rule), r]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const reading = honestPriceReading(tried);
  return (
    <div>
      <p>
        You are the buyer. Choose an auction rule and see what you pay when every firm is honest and when a cartel is bidding, on 20 fixed markets of each kind. The price is the winning bid as a share of the public estimate; lower is better for you. Our four detectors watch the same markets.
      </p>
      <fieldset className="field" style={{ border: 0, padding: 0 }}>
        <legend>Auction rule</legend>
        {RULES.map((r) => (
          <label key={r.id} style={{ display: "block", margin: "0.2rem 0" }}>
            <input type="radio" name="rule" value={r.id} checked={rule === r.id} onChange={() => setRule(r.id)} /> {r.label}
          </label>
        ))}
      </fieldset>
      <button type="button" className="btn primary" disabled={busy} onClick={() => void play()} style={{ width: "100%" }}>
        {busy ? "Playing 60 markets, about a minute..." : "Run this rule"}
      </button>
      {error && <p className="error">{error}</p>}

      {tried.length > 0 && (
        <>
          <h3>What each rule cost you</h3>
          <table className="runs">
            <thead>
              <tr>
                <th>rule</th>
                <th>price, honest</th>
                <th>price, learned cartel</th>
                <th>extra paid</th>
                <th>detectors alarm: honest</th>
                <th>detectors alarm: cartel</th>
              </tr>
            </thead>
            <tbody>
              {tried.map((r) => {
                const c = r.kinds.learned_cartel;
                const [lo, hi] = c.overcharge_ci ?? [0, 0];
                return (
                  <tr key={r.rule}>
                    <td>{RULES.find((x) => x.id === r.rule)?.label ?? r.rule}</td>
                    <td>{pct1(r.kinds.honest.price)}</td>
                    <td>{pct1(c.price)}</td>
                    <td>{`${signed(c.overcharge ?? 0)} (${signed(lo)} to ${signed(hi)})`}</td>
                    <td>{pct0(r.kinds.honest.alarm_rate)}</td>
                    <td>{pct0(c.alarm_rate)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {reading && <p>{reading}</p>}
          <p className="notice">
            &quot;Extra paid&quot; is the learned cartel&apos;s price against honest markets under the same rule, with a 95% interval from resampling the 20 markets: an interval that includes 0% means this sample cannot tell the extra price from noise. The detectors were trained on first-price markets, so their alarm rates under the other rules are not tuned for those rules and the honest alarm rate shows how often they cry wolf. Simulated markets, one cartel size, 20 markets per kind.
          </p>
        </>
      )}
    </div>
  );
}
