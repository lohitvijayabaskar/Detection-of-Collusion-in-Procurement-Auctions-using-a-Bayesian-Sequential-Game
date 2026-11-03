import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("recharts", async (orig) => {
  const actual = await orig<typeof import("recharts")>();
  const Sized = ({ children }: { children: React.ReactElement }) => <div style={{ width: 800, height: 300 }}>{children}</div>;
  return { ...actual, ResponsiveContainer: Sized };
});
vi.mock("./api");

import * as api from "./api";
import Scoreboard from "./Scoreboard";

const mocked = vi.mocked(api);
afterEach(() => vi.clearAllMocks());

describe("Scoreboard", () => {
  it("shows a loading state then the simulated chart", async () => {
    mocked.getScoreboard.mockResolvedValue({ simulated_macro_auc: { full_gbm: 0.862 }, real: null });
    render(<Scoreboard />);
    expect(screen.getByText("Loading...")).toBeInTheDocument();
    expect(await screen.findByRole("img", { name: /Macro AUC of each detector/ })).toBeInTheDocument();
  });

  it("withholds real tenders when the backend returns none", async () => {
    mocked.getScoreboard.mockResolvedValue({ simulated_macro_auc: { full_gbm: 0.862 }, real: null });
    render(<Scoreboard />);
    expect(await screen.findByText(/withheld in this build until the dataset licence has been checked/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows the real-tender table only when the backend enables it", async () => {
    mocked.getScoreboard.mockResolvedValue({
      simulated_macro_auc: { full_gbm: 0.862 },
      real: { "full_gbm|brazil": 0.8, "full_gbm|italy": 0.47, "CV screen (credited)|brazil": 0.894 },
    });
    render(<Scoreboard />);
    expect(await screen.findByRole("table")).toBeInTheDocument();
    expect(screen.getByText("0.800")).toBeInTheDocument();
    expect(screen.getByText("0.894")).toBeInTheDocument();
    expect(screen.getAllByText("-").length).toBeGreaterThan(0); // missing japan cells
    expect(screen.queryByText(/withheld/)).not.toBeInTheDocument();
  });

  it("shows the error when the scoreboard cannot be loaded", async () => {
    mocked.getScoreboard.mockRejectedValue(new Error("down"));
    render(<Scoreboard />);
    expect(await screen.findByText(/Could not load the scoreboard: down/)).toBeInTheDocument();
  });
});
