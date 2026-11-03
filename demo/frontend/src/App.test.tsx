import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("recharts", async (orig) => {
  const actual = await orig<typeof import("recharts")>();
  const Sized = ({ children }: { children: React.ReactElement }) => <div style={{ width: 800, height: 300 }}>{children}</div>;
  return { ...actual, ResponsiveContainer: Sized };
});
vi.mock("./api");

import App from "./App";
import * as api from "./api";
import { makeMarket, makeResult, META } from "./test/fixtures";

const mocked = vi.mocked(api);
const OURS_ALL = ["full_gbm", "previous", "stat_auc", "rl_screens"];

async function runOnce() {
  render(<App />);
  const button = await screen.findByRole("button", { name: "Run market and score" });
  fireEvent.click(button);
  await screen.findByRole("status");
}

beforeEach(() => {
  mocked.getMeta.mockResolvedValue(META);
  mocked.getScoreboard.mockResolvedValue({ simulated_macro_auc: { full_gbm: 0.862, "pub:benford": 0.582 }, real: null });
  mocked.simulate.mockResolvedValue(makeMarket({ collusive: true }));
  mocked.score.mockResolvedValue(makeResult(25, OURS_ALL, ["previous"]));
});
afterEach(() => vi.clearAllMocks());

describe("App", () => {
  it("shows the backend error when the metadata cannot be loaded", async () => {
    mocked.getMeta.mockRejectedValue(new Error("Internal Server Error"));
    render(<App />);
    expect(await screen.findByText(/Cannot reach the backend: Internal Server Error/)).toBeInTheDocument();
  });

  it("loads the controls and asks the user to run a market", async () => {
    render(<App />);
    expect(await screen.findByRole("button", { name: "Run market and score" })).toBeInTheDocument();
    expect(screen.getByText(/press "Run market and score"/)).toBeInTheDocument();
  });

  it("simulates then scores with the chosen parameters", async () => {
    await runOnce();
    expect(mocked.simulate).toHaveBeenCalledWith(expect.objectContaining({ mechanism: "cover_bidding", n_firms: 12, n_tenders: 30, seed: 7 }));
    expect(mocked.score).toHaveBeenCalledTimes(1);
    expect(mocked.score.mock.calls[0][0].mechanism).toBe("cover_bidding");
  });

  it("says when our four detectors caught a cartel and lists every detector", async () => {
    await runOnce();
    expect(screen.getByRole("status")).toHaveTextContent("caught this cartel: 4 of 4 raised an alarm (run #1)");
    const table = screen.getAllByRole("table")[0];
    expect(within(table).getByText("full_gbm")).toBeInTheDocument();
    expect(within(table).getByText("variance_screen")).toBeInTheDocument(); // credited published method
    expect(within(table).getByText(/our re-implementations, credited/)).toBeInTheDocument();
  });

  it("says when a cartel evaded all four detectors", async () => {
    mocked.score.mockResolvedValue(makeResult(25, []));
    await runOnce();
    expect(screen.getByRole("status")).toHaveTextContent("evaded all four of our detectors");
  });

  it("reports an honest market with and without false alarms", async () => {
    mocked.simulate.mockResolvedValue(makeMarket({ collusive: false }));
    mocked.score.mockResolvedValue(makeResult(25, []));
    await runOnce();
    expect(screen.getByRole("status")).toHaveTextContent("none of our detectors raised a false alarm");
    mocked.score.mockResolvedValue(makeResult(25, ["full_gbm", "previous"]));
    fireEvent.click(screen.getByRole("button", { name: "Run market and score" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("a false alarm"));
  });

  it("reveals the cartel on request", async () => {
    await runOnce();
    expect(screen.queryByText(/Cartel members:/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText("Reveal the cartel"));
    expect(screen.getByText(/Cartel members: firms 2, 3, 5/)).toBeInTheDocument();
  });

  it("scrubbing back shows the latest checkpoint and a message before the first one", async () => {
    await runOnce();
    const scrub = screen.getByLabelText(/Tenders shown/);
    fireEvent.change(scrub, { target: { value: "17" } });
    expect(screen.getByText("Scores after 15 tenders")).toBeInTheDocument();
    fireEvent.change(scrub, { target: { value: "5" } });
    expect(screen.getAllByText("needs 10 tenders").length).toBeGreaterThan(0);
  });

  it("plays tender by tender and stops at the end", async () => {
    vi.useFakeTimers();
    try {
      render(<App />);
      await act(async () => { await vi.advanceTimersByTimeAsync(0); });
      fireEvent.click(screen.getByRole("button", { name: "Run market and score" }));
      await act(async () => { await vi.advanceTimersByTimeAsync(0); });
      fireEvent.click(screen.getByRole("button", { name: "Play tender by tender" }));
      expect(screen.getByLabelText(/Tenders shown/)).toHaveValue("1");
      await act(async () => { await vi.advanceTimersByTimeAsync(220 * 3); });
      expect(screen.getByLabelText(/Tenders shown/)).toHaveValue("4");
      await act(async () => { await vi.advanceTimersByTimeAsync(220 * 40); });
      expect(screen.getByLabelText(/Tenders shown/)).toHaveValue("25");
      expect(screen.getByRole("button", { name: "Pause" })).toBeDisabled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("shows an error from the backend and keeps the page usable", async () => {
    mocked.simulate.mockRejectedValue(new Error("cartel_size must be between 2 and n_firms"));
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Run market and score" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("cartel_size must be between 2 and n_firms");
    expect(screen.getByRole("button", { name: "Run market and score" })).toBeEnabled();
  });

  it("logs each run on the Play the cartel tab", async () => {
    await runOnce();
    fireEvent.click(screen.getByRole("tab", { name: "Play the cartel" }));
    const rows = screen.getAllByRole("row");
    expect(rows.length).toBe(2); // header plus one run
    expect(within(rows[1]).getByText("cover_bidding")).toBeInTheDocument();
    expect(within(rows[1]).getByText("4")).toBeInTheDocument();
  });

  it("opens the scoreboard and withholds the real-tender table", async () => {
    render(<App />);
    await screen.findByRole("button", { name: "Run market and score" });
    fireEvent.click(screen.getByRole("tab", { name: "Scoreboard" }));
    expect(await screen.findByText(/Real-tender scores are withheld/)).toBeInTheDocument();
    expect(screen.getByText(/Simulated markets: macro leave-one-mechanism-out AUC/)).toBeInTheDocument();
  });

  it("states the limits on the About tab", async () => {
    render(<App />);
    await screen.findByRole("button", { name: "Run market and score" });
    fireEvent.click(screen.getByRole("tab", { name: "About and limits" }));
    expect(screen.getByText(/none of our detectors beat the published coefficient-of-variation screen/)).toBeInTheDocument();
    expect(screen.getByText(/Uniform-markup collusion cannot be identified/)).toBeInTheDocument();
  });
});
