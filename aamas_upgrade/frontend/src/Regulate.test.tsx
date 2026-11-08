import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./api");

import * as api from "./api";
import Regulate from "./Regulate";
import { makeRegulate } from "./test/fixtures";

const mocked = vi.mocked(api);
afterEach(() => vi.clearAllMocks());
const run = () => fireEvent.click(screen.getByRole("button", { name: "Run my regulator" }));

describe("Regulate", () => {
  it("explains the rules and starts at the project setting", () => {
    render(<Regulate />);
    expect(screen.getByText(/You are the regulator/)).toBeInTheDocument();
    expect(screen.getByLabelText("Each detector may alarm on 5% of honest markets")).toBeInTheDocument();
    expect(screen.getByLabelText("Act when at least 1 of 4 detectors alarm")).toBeInTheDocument();
  });

  it("sends the chosen false-alarm level and number of detectors that must agree", async () => {
    mocked.postRegulate.mockResolvedValue(makeRegulate());
    render(<Regulate />);
    fireEvent.change(screen.getByLabelText(/Each detector may alarm on/), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText(/Act when at least/), { target: { value: "3" } });
    expect(screen.getByLabelText("Each detector may alarm on 20% of honest markets")).toBeInTheDocument();
    run();
    await screen.findByText("What your regulator did");
    expect(mocked.postRegulate).toHaveBeenCalledWith(0.2, 3);
  });

  it("shows what was acted on per kind next to the project setting, and both net scores", async () => {
    mocked.postRegulate.mockResolvedValue(makeRegulate());
    render(<Regulate />);
    run();
    await screen.findByText("What your regulator did");
    const rows = screen.getAllByRole("row");
    expect(rows).toHaveLength(4);
    expect(within(rows[1]).getAllByRole("cell").map((c) => c.textContent)).toEqual(["honest markets", "3 of 20", "15%", "20%"]);
    expect(within(rows[3]).getAllByRole("cell").map((c) => c.textContent)).toEqual(["learned cartel", "9 of 20", "45%", "60%"]);
    expect(screen.getByText(/Net score:/).textContent).toContain("24");
    expect(screen.getByText(/scores 27 on the same markets/)).toBeInTheDocument();
  });

  it("draws every setting as a dot and the visitor's own as a highlighted dot", async () => {
    mocked.postRegulate.mockResolvedValue(makeRegulate());
    render(<Regulate />);
    run();
    const svg = await screen.findByRole("img", { name: /Learned-cartel catch rate/ });
    expect(svg.querySelectorAll("circle")).toHaveLength(4); // 3 settings + the visitor
    expect(screen.getByTestId("mine")).toBeInTheDocument();
    expect(screen.getByText(/steps of 5 points/)).toBeInTheDocument();
  });

  it("disables the button while it works and shows a server error without breaking", async () => {
    let reject: (e: Error) => void = () => {};
    mocked.postRegulate.mockReturnValue(new Promise((_, rej) => { reject = rej; }));
    render(<Regulate />);
    run();
    expect(screen.getByRole("button", { name: "Acting on 60 markets..." })).toBeDisabled();
    reject(new Error("model not ready"));
    await waitFor(() => expect(screen.getByText("model not ready")).toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Run my regulator" })).toBeEnabled();
  });
});
