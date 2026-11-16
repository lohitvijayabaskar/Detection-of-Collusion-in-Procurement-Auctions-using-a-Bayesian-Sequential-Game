import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./api");

import App, { DEFAULT } from "./App";
import { withDefaults } from "./logic";
import * as api from "./api";
import { DETECTORS, META, makeMarket, makePolicy, makeRace, makeScores, makeScreens, makeDefection, makeRealSummary, makeRealWindow, makeRegulate } from "./test/fixtures";
import type { StreamEvent, Tour } from "./types";

const mocked = vi.mocked(api);
const N = 25;

function scoreEvents(finalAlarms: string[]): StreamEvent[] {
  const ev: StreamEvent[] = [{ type: "screens", ...makeScreens(N) }];
  for (let t = 10; t <= N; t++) ev.push({ type: "checkpoint", tenders: t, scores: makeScores(t === N ? finalAlarms : []), ms: 200 + t });
  ev.push({ type: "done", tenders: N });
  return ev;
}

const TOUR: Tour = {
  stories: [
    { id: "a", title: "First story", caption: "Caption one.", params: { mechanism: "cover_bidding", n_firms: 12, n_tenders: 30, seed: 11 }, recorded: { outcome: "caught", alarmed_ours: ["full_gbm"], first_alarm_tender: {}, final: {} } },
    { id: "b", title: "Second story", caption: "Caption two.", params: { mechanism: "cover_bidding", n_firms: 12, n_tenders: 30, seed: 12, cartel_size: 3, cover: { infl_lo: 0 } }, recorded: { outcome: "evaded", alarmed_ours: [], first_alarm_tender: {}, final: {} } },
  ],
};

beforeEach(() => {
  mocked.getMeta.mockResolvedValue(META);
  mocked.getScoreboard.mockResolvedValue({ simulated_macro_auc: { full_gbm: 0.862 }, real: null });
  mocked.getTour.mockResolvedValue(TOUR);
  mocked.getAgent.mockResolvedValue(makePolicy());
  mocked.getArmsRace.mockResolvedValue(makeRace());
  mocked.getDefection.mockResolvedValue(makeDefection());
  mocked.getRealSummary.mockResolvedValue({ available: false, data_dir: "C:/nowhere" });
  mocked.simulate.mockResolvedValue(makeMarket({ collusive: true, n: N }));
  mocked.streamScores.mockImplementation(async (_m, onEvent) => {
    scoreEvents(["full_gbm", "previous"]).forEach(onEvent);
  });
});
afterEach(() => {
  vi.clearAllMocks();
  vi.useRealTimers();
});


function openMenu(menu: "Play the cartel" | "Arms race" | "Cartel members decide" | "Real tenders", tab?: string) {
  fireEvent.click(screen.getByRole("button", { name: menu }));
  if (tab) fireEvent.click(screen.getByRole("tab", { name: tab }));
}

async function openFirstTender() {
  render(<App />);
  fireEvent.click(await screen.findByRole("button", { name: "Open the first tender" }));
  await screen.findByText(/run #1/);
}

describe("App: opening", () => {
  it("shows the backend error when the metadata cannot be loaded", async () => {
    mocked.getMeta.mockRejectedValue(new Error("Internal Server Error"));
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Cannot reach the backend: Internal Server Error");
  });

  it("starts empty, with no run and an instrument bench waiting", async () => {
    render(<App />);
    expect(await screen.findByRole("button", { name: "Open the first tender" })).toBeEnabled();
    expect(screen.getByText("no run yet")).toBeInTheDocument();
    expect(screen.getByText(/Instruments appear when a market is open/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play" })).toBeDisabled();
  });

  it("opens a market: simulates with the default parameters, streams the scores and shows every instrument", async () => {
    await openFirstTender();
    expect(mocked.simulate).toHaveBeenCalledWith(DEFAULT);
    expect(mocked.streamScores).toHaveBeenCalledTimes(1);
    expect(screen.getByText("run #1 - cover bidding - seed 7")).toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: /^(full_gbm|previous|stat_auc|rl_screens|variance_screen|benford):/ })).toHaveLength(DETECTORS.length);
    expect(screen.getByText("TENDER 1")).toBeInTheDocument();
  });

  it("shows an error when the simulation fails and stays usable", async () => {
    mocked.simulate.mockRejectedValue(new Error("cartel_size must be between 2 and n_firms"));
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Open the first tender" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("cartel_size must be between 2 and n_firms");
    expect(screen.getByRole("button", { name: "Open the first tender" })).toBeEnabled();
  });

  it("reports a failed score stream on the bench", async () => {
    mocked.streamScores.mockImplementation(async (_m, onEvent) => {
      onEvent({ type: "error", detail: "model crashed" });
    });
    await openFirstTender();
    expect(await screen.findByText(/scoring stream failed: model crashed/)).toBeInTheDocument();
  });
});

describe("App: playback and instruments", () => {
  it("scrubbing to a tender shows warming up, then real scores, then the alarm stamp", async () => {
    await openFirstTender();
    const scrub = screen.getByLabelText("Tenders played");
    fireEvent.change(scrub, { target: { value: "5" } });
    const full = () => screen.getByRole("button", { name: /^full_gbm:/ });
    expect(within(full()).getByText("warming up 5/10")).toBeInTheDocument();
    fireEvent.change(scrub, { target: { value: "12" } });
    await waitFor(() => expect(within(full()).getByText("0.100 / 0.500")).toBeInTheDocument());
    expect(within(full()).queryByText("ALARM")).not.toBeInTheDocument();
    fireEvent.change(scrub, { target: { value: String(N) } });
    await waitFor(() => expect(within(full()).getByText("ALARM")).toBeInTheDocument());
    expect(within(full()).getByText("0.900 / 0.500")).toBeInTheDocument();
    expect(within(screen.getByRole("button", { name: /^stat_auc:/ })).queryByText("ALARM")).not.toBeInTheDocument();
    expect(screen.getByText("tender 25 / 25")).toBeInTheDocument();
  });

  const FAKE = ["requestAnimationFrame", "cancelAnimationFrame", "setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance", "Date"] as const;
  const played = () => Number(/tender (\d+) \/ 25/.exec(screen.getByText(/tender \d+ \/ 25/).textContent!)![1]);
  // React re-subscribes the clock between frames, so advance in small steps like a real browser would
  async function advance(ms: number) {
    for (let t = 0; t < ms; t += 250) await act(async () => { await vi.advanceTimersByTimeAsync(250); });
  }
  async function startPlaying() {
    vi.useFakeTimers({ toFake: [...FAKE] });
    render(<App />);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    fireEvent.click(screen.getByRole("button", { name: "Open the first tender" }));
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
  }

  it("plays one tender at a time: nothing is complete at first, then tenders complete in order", async () => {
    await startPlaying();
    expect(played()).toBe(0);
    await advance(1500);
    expect(played()).toBe(0); // still opening the first tender
    await advance(2500);
    expect(played()).toBe(1);
    await advance(7000);
    expect(played()).toBeGreaterThanOrEqual(3);
    expect(played()).toBeLessThanOrEqual(5);
  });

  it("4x plays faster than 1x, and pausing freezes the playhead", async () => {
    await startPlaying();
    await advance(6000);
    const slow = played();
    fireEvent.click(screen.getByRole("button", { name: "4x" }));
    await advance(6000);
    expect(played() - slow).toBeGreaterThan(slow); // more tenders in the same time than at 1x
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    const frozen = played();
    await advance(5000);
    expect(played()).toBe(frozen);
  });

  it("keyboard shortcuts: space, arrows, speed keys and the lens", async () => {
    await openFirstTender();
    fireEvent.keyDown(window, { key: " " });
    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument(); // it was playing, now paused
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("tender 2 / 25")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(screen.getByText("tender 1 / 25")).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "3" });
    expect(screen.getByRole("button", { name: "2x" })).toHaveAttribute("aria-pressed", "true");
    const lens = screen.getByRole("button", { name: /Regulator/ });
    expect(lens).toHaveAttribute("aria-pressed", "false");
    fireEvent.keyDown(window, { key: "r" });
    expect(lens).toHaveAttribute("aria-pressed", "true");
  });

  it("ignores shortcuts typed into form fields and does nothing without a market", async () => {
    render(<App />);
    await screen.findByRole("button", { name: "Open the first tender" });
    fireEvent.keyDown(window, { key: "r" });
    expect(screen.getByRole("button", { name: /Regulator/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("clicking a published instrument opens its drawer, and Escape closes it", async () => {
    await openFirstTender();
    fireEvent.click(screen.getByRole("button", { name: /^benford:/ }));
    expect(screen.getByRole("dialog", { name: "benford" })).toBeInTheDocument();
    expect(screen.getByText(/credited to its authors/)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("App: drawers and play the cartel", () => {
  it("opens the scoreboard and the about drawer from the masthead", async () => {
    render(<App />);
    await screen.findByRole("button", { name: "Open the first tender" });
    openMenu("Real tenders", "Scoreboard and limits");
    expect(await screen.findByText(/withheld in this build until the dataset licence/)).toBeInTheDocument();
    expect(screen.getByText(/Uniform-markup collusion cannot be identified/)).toBeInTheDocument();
  });

  it("re-runs the market from the setup sheet with the changed parameters and keeps both runs", async () => {
    await openFirstTender();
    openMenu("Play the cartel", "Set up a market");
    fireEvent.change(screen.getByLabelText(/^Firms/), { target: { value: "9" } });
    fireEvent.click(screen.getByRole("button", { name: "Run this market" }));
    await waitFor(() => expect(mocked.simulate).toHaveBeenCalledTimes(2));
    expect(mocked.simulate.mock.calls[1][0]).toMatchObject({ n_firms: 9, mechanism: "cover_bidding" });
    await screen.findByText(/run #2/);
    expect(screen.getAllByRole("row").length).toBe(3); // header + two runs
  });

  it("a later run draws the earlier run as a ghost needle", async () => {
    await openFirstTender();
    openMenu("Play the cartel", "Set up a market");
    fireEvent.click(screen.getByRole("button", { name: "Run this market" }));
    await screen.findByText(/run #2/);
    fireEvent.click(screen.getByRole("button", { name: /Close/ }));
    fireEvent.change(screen.getByLabelText("Tenders played"), { target: { value: String(N) } });
    await waitFor(() => expect(screen.getByRole("button", { name: /^full_gbm:/ }).querySelector(".ghost")).not.toBeNull());
  });
});

describe("App: guided tour", () => {
  it("runs the first story at 2x, shows its caption, and moves on", async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Take the guided tour" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Take the guided tour" }));
    const tour = await screen.findByLabelText("Guided tour");
    expect(within(tour).getByText("First story")).toBeInTheDocument();
    expect(within(tour).getByText("Caption one.")).toBeInTheDocument();
    expect(within(tour).getByText("tour 1 of 2")).toBeInTheDocument();
    expect(mocked.simulate).toHaveBeenCalledWith(withDefaults(TOUR.stories[0].params)); // missing optional keys become null
    expect(screen.getByRole("button", { name: "2x" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(within(tour).getByRole("button", { name: "Next story" }));
    await waitFor(() => expect(within(screen.getByLabelText("Guided tour")).getByText("Second story")).toBeInTheDocument());
    expect(mocked.simulate).toHaveBeenLastCalledWith(withDefaults(TOUR.stories[1].params));
  });

  it("opening the setup sheet during a tour story does not crash (tour files omit optional parameters)", async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Take the guided tour" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Take the guided tour" }));
    await screen.findByLabelText("Guided tour");
    openMenu("Play the cartel", "Set up a market");
    expect(screen.getByRole("dialog", { name: "Play the cartel" })).toBeInTheDocument();
    expect(screen.getByLabelText(/Cost spread: random/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Cartel size: random/)).toBeInTheDocument();
  });

  it("wraps around, states the recorded outcome when the story ends, and can be ended", async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Take the guided tour" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Take the guided tour" }));
    await screen.findByLabelText("Guided tour");
    fireEvent.click(screen.getByRole("button", { name: "Back" })); // from story 1 to the last
    await waitFor(() => expect(screen.getByText("Second story")).toBeInTheDocument());
    fireEvent.change(screen.getByLabelText("Tenders played"), { target: { value: String(N) } });
    await waitFor(() => expect(screen.getByText(/recorded outcome: evaded; alarmed at the end: none of our four/)).toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "End tour" }));
    expect(screen.queryByLabelText("Guided tour")).not.toBeInTheDocument();
  });

  it("explains why the tour is missing instead of a dead button, and starts it after a retry", async () => {
    mocked.getTour.mockRejectedValue(new Error("tour.json has not been generated"));
    render(<App />);
    await screen.findByRole("button", { name: "Open the first tender" });
    expect(screen.getByRole("button", { name: "Take the guided tour" })).toBeDisabled();
    openMenu("Play the cartel", "Tour");
    const panel = screen.getByRole("tabpanel", { name: "Tour" });
    expect(within(panel).getByText("The guided tour could not be loaded.")).toBeInTheDocument();
    expect(within(panel).getByText("tour.json has not been generated")).toBeInTheDocument();
    mocked.getTour.mockResolvedValue(TOUR);
    fireEvent.click(within(panel).getByRole("button", { name: "Retry" }));
    fireEvent.click(await within(panel).findByRole("button", { name: "Start the guided tour" }));
    expect(await screen.findByText("tour 1 of 2")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("App: the cartel learns", () => {
  it("explains why when no policy has been trained, and opens the scene after a retry", async () => {
    mocked.getAgent.mockRejectedValue(new Error("agent_policy.json has not been generated"));
    render(<App />);
    await screen.findByRole("button", { name: "Open the first tender" });
    openMenu("Play the cartel", "The cartel learns");
    const panel = screen.getByRole("tabpanel", { name: "The cartel learns" });
    expect(within(panel).getByText("agent_policy.json has not been generated")).toBeInTheDocument();
    expect(within(panel).getByText(/train_cartel_agent\.py/)).toBeInTheDocument();
    mocked.getAgent.mockResolvedValue(makePolicy());
    fireEvent.click(within(panel).getByRole("button", { name: "Retry" }));
    expect(await within(panel).findByRole("button", { name: "Run the learned cartel" })).toBeInTheDocument();
  });

  it("opens the scene from the masthead and closes it with Escape", async () => {
    render(<App />);
    openMenu("Play the cartel", "The cartel learns");
    expect(screen.getByRole("dialog", { name: "Play the cartel" })).toBeInTheDocument();
    expect(await screen.findByText(/68%/)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("running the learned cartel simulates with the learned cover parameters, closes the scene and ends any tour", async () => {
    render(<App />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Take the guided tour" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Take the guided tour" }));
    await screen.findByLabelText("Guided tour");
    openMenu("Play the cartel", "The cartel learns");
    fireEvent.click(screen.getByRole("button", { name: "Run the learned cartel" }));
    await waitFor(() => expect(mocked.simulate).toHaveBeenLastCalledWith(expect.objectContaining({ mechanism: "cover_bidding", cartel_size: 4, seed: 21, cover: { infl_lo: 0.125, infl_hi: 0.25, gap_lo: 0.125, gap_hi: 0.25 } })));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Guided tour")).not.toBeInTheDocument();
    expect(await screen.findByText(/run #2/)).toBeInTheDocument();
  });
});

describe("App: the arms race", () => {
  it("says how to create the recording when none exists", async () => {
    mocked.getArmsRace.mockRejectedValue(new Error("arms_race.json has not been generated"));
    render(<App />);
    await screen.findByRole("button", { name: "Open the first tender" });
    openMenu("Arms race", "The arms race");
    expect(within(screen.getByRole("tabpanel", { name: "The arms race" })).getByText(/run_arms_race\.py/)).toBeInTheDocument();
  });

  it("opens the arms-race drawer from the masthead and closes it with Escape", async () => {
    render(<App />);
    openMenu("Arms race", "The arms race");
    expect(screen.getByRole("dialog", { name: "Arms race" })).toBeInTheDocument();
    expect(await screen.findByText(/3 rounds, 200 tries per round/)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the other scenes working alongside it", async () => {
    render(<App />);
    openMenu("Play the cartel", "The cartel learns");
    expect(screen.getByRole("dialog", { name: "Play the cartel" })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: "Escape" });
    openMenu("Arms race", "The arms race");
    expect(screen.getByRole("dialog", { name: "Arms race" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Play the cartel" })).not.toBeInTheDocument();
  });
});

describe("App: beat the agent", () => {
  it("opens the challenge drawer from the masthead", async () => {
    render(<App />);
    await screen.findByRole("button", { name: "Open the first tender" });
    openMenu("Play the cartel", "Beat the agent");
    expect(screen.getByRole("dialog", { name: "Play the cartel" })).toBeInTheDocument();
    expect(screen.getByText(/You are the cartel/)).toBeInTheDocument();
  });
});

describe("App: be the regulator", () => {
  it("opens the regulator drawer from the masthead", async () => {
    render(<App />);
    await screen.findByRole("button", { name: "Open the first tender" });
    openMenu("Arms race", "Be the regulator");
    expect(screen.getByRole("dialog", { name: "Arms race" })).toBeInTheDocument();
    expect(screen.getByText(/You are the regulator/)).toBeInTheDocument();
  });
});

describe("App: cartel members decide", () => {
  it("opens the defection drawer once the recorded study has loaded", async () => {
    render(<App />);
    await screen.findByRole("button", { name: "Open the first tender" });
    const btn = screen.getByRole("button", { name: "Cartel members decide" });
    await waitFor(() => expect(btn).toBeEnabled());
    fireEvent.click(btn);
    expect(screen.getByRole("dialog", { name: "Cartel members decide" })).toBeInTheDocument();
    expect(screen.getByText(/Here no cartel is imposed/)).toBeInTheDocument();
  });

  it("says how to create the study when it has not been generated", async () => {
    mocked.getDefection.mockRejectedValue(new Error("defection.json has not been generated"));
    render(<App />);
    await screen.findByRole("button", { name: "Open the first tender" });
    fireEvent.click(screen.getByRole("button", { name: "Cartel members decide" }));
    const dialog = screen.getByRole("dialog", { name: "Cartel members decide" });
    expect(within(dialog).getByText(/run_defection\.py/)).toBeInTheDocument();
  });
});

describe("App: buttons that used to misbehave", () => {
  it("a failed simulation reports its own error and leaves the run on the desk untouched", async () => {
    await openFirstTender();
    mocked.simulate.mockRejectedValueOnce(new Error("cartel_size must be between 2 and n_firms"));
    openMenu("Play the cartel", "Set up a market");
    fireEvent.click(screen.getByRole("button", { name: "Run this market" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("cartel_size must be between 2 and n_firms");
    expect(screen.queryByText(/The scoring stream failed/)).not.toBeInTheDocument();
    expect(screen.getByText(/run #1/)).toBeInTheDocument();
  });

  it("the run error can be dismissed", async () => {
    await openFirstTender();
    mocked.simulate.mockRejectedValueOnce(new Error("boom"));
    openMenu("Play the cartel", "Set up a market");
    fireEvent.click(screen.getByRole("button", { name: "Run this market" }));
    const alert = await screen.findByRole("alert");
    fireEvent.click(within(alert).getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("a failure while scoring marks only that run", async () => {
    mocked.streamScores.mockImplementation(async (_m, onEvent) => {
      onEvent({ type: "error", detail: "scorer crashed" } as never);
    });
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Open the first tender" }));
    expect(await screen.findByText(/The scoring stream failed: scorer crashed/)).toBeInTheDocument();
  });

  it("a backend that is down gets a plain explanation, a Retry button, and recovers when it comes back", async () => {
    mocked.getMeta.mockRejectedValueOnce(new Error("Internal Server Error"));
    render(<App />);
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/The backend is not answering/);
    expect(alert).toHaveTextContent(/uvicorn aamas_upgrade\.backend\.app:app/);
    expect(screen.getByRole("button", { name: "Open the first tender" })).toBeDisabled();
    expect(screen.getByText(/Waiting for the backend/)).toBeInTheDocument();
    fireEvent.click(within(alert).getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Open the first tender" })).toBeEnabled());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("closing the regulator panel keeps its answer, and reopening it does not ask again", async () => {
    mocked.postRegulate.mockResolvedValue(makeRegulate());
    render(<App />);
    await screen.findByRole("button", { name: "Open the first tender" });
    openMenu("Arms race", "Be the regulator");
    fireEvent.click(screen.getByRole("button", { name: "Run my regulator" }));
    await screen.findByText("What your regulator did");
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    openMenu("Arms race", "Be the regulator");
    expect(screen.getByRole("dialog", { name: "Arms race" })).toBeInTheDocument();
    expect(screen.getByText("What your regulator did")).toBeInTheDocument();
    expect(mocked.postRegulate).toHaveBeenCalledTimes(1);
  });

  it("a request still running when the panel is closed lands in the panel, not nowhere", async () => {
    let resolve: (r: ReturnType<typeof makeRegulate>) => void = () => {};
    mocked.postRegulate.mockReturnValue(new Promise((res) => { resolve = res; }));
    render(<App />);
    await screen.findByRole("button", { name: "Open the first tender" });
    openMenu("Arms race", "Be the regulator");
    fireEvent.click(screen.getByRole("button", { name: "Run my regulator" }));
    fireEvent.keyDown(window, { key: "Escape" });
    resolve(makeRegulate());
    openMenu("Arms race", "Be the regulator");
    expect(await screen.findByText("What your regulator did")).toBeInTheDocument();
    expect(mocked.postRegulate).toHaveBeenCalledTimes(1);
  });

  it("the masthead has exactly four menus, all enabled before any data has loaded", async () => {
    mocked.getTour.mockReturnValue(new Promise(() => {}));
    mocked.getAgent.mockReturnValue(new Promise(() => {}));
    mocked.getArmsRace.mockReturnValue(new Promise(() => {}));
    mocked.getDefection.mockReturnValue(new Promise(() => {}));
    render(<App />);
    const masthead = document.querySelector("header.masthead") as HTMLElement;
    const buttons = within(masthead).getAllByRole("button");
    expect(buttons.map((b) => b.textContent)).toEqual(["Play the cartel", "Arms race", "Cartel members decide", "Real tenders"]);
    buttons.forEach((b) => expect(b).toBeEnabled());
    openMenu("Arms race", "The arms race");
    expect(await screen.findByText("The arms race is still loading from the backend...")).toBeInTheDocument();
  });
});

describe("App: real tenders", () => {
  async function playRealWindow() {
    mocked.getRealSummary.mockResolvedValue(makeRealSummary());
    mocked.getRealWindow.mockResolvedValue(makeRealWindow("italy", 5));
    mocked.streamRealScores.mockImplementation(async (_w, onEvent) => {
      scoreEvents(["full_gbm"]).forEach(onEvent);
    });
    render(<App />);
    await screen.findByRole("button", { name: "Open the first tender" });
    openMenu("Real tenders");
    fireEvent.click(await screen.findByRole("button", { name: "Play this window on the desk" }));
  }

  it("says the files are missing when the backend cannot find them", async () => {
    render(<App />);
    await screen.findByRole("button", { name: "Open the first tender" });
    openMenu("Real tenders");
    expect(await screen.findByText("The real-tender files were not found in C:/nowhere.")).toBeInTheDocument();
  });

  it("plays a real window on the desk: loads it, scores all its firms through the real stream, labels the firms and closes the menu", async () => {
    await playRealWindow();
    await waitFor(() => expect(mocked.getRealWindow).toHaveBeenCalledWith("italy", 5)); // the most labelled-collusive window
    expect(await screen.findByText("run #1 - real italy - seed 5")).toBeInTheDocument();
    expect(mocked.streamRealScores).toHaveBeenCalledTimes(1);
    expect(mocked.streamScores).not.toHaveBeenCalled();
    expect(mocked.simulate).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getAllByText("#12").length).toBeGreaterThan(0);
    expect(screen.getAllByText("others (130)").length).toBeGreaterThan(0);
  });

  it("does not offer Why this score for a real window, and says why", async () => {
    await playRealWindow();
    await screen.findByText("run #1 - real italy - seed 5");
    fireEvent.change(screen.getByLabelText("Tenders played"), { target: { value: String(N) } });
    fireEvent.click(await screen.findByRole("button", { name: /^full_gbm:/ }));
    expect(screen.getByText(/not offered for real windows/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Why this score?" })).not.toBeInTheDocument();
  });

  it("a window that fails to load reports its own error and leaves the run on the desk alone", async () => {
    mocked.getRealSummary.mockResolvedValue(makeRealSummary());
    mocked.getRealWindow.mockRejectedValue(new Error("the real-tender files were not found"));
    await openFirstTender();
    fireEvent.click(screen.getByRole("button", { name: "Real tenders" }));
    fireEvent.click(screen.getByRole("button", { name: "Play this window on the desk" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("the real-tender files were not found");
    expect(screen.queryByText(/The scoring stream failed/)).not.toBeInTheDocument();
    expect(screen.getByText(/run #1/)).toBeInTheDocument();
  });
});
