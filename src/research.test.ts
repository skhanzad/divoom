import { describe, it, expect } from "vitest";
import {
  bibliography,
  empty,
  listFor,
  pages,
  readingTime,
  stale,
} from "./research";
const example = {
  title: "Results & tasks",
  url: "https://arxiv.org/abs/2612.12345",
  date: "2026-12-10",
  source: "cs.AI",
  by: "Pat, Sam",
  summary: "Paper",
};
describe("Research desk", () => {
  it("paginates without cutting words or dropping long strings", () => {
    const text =
      "A very long title with " + "a".repeat(130) + " and a conclusion";
    const output = pages(text);
    expect(output.flat().every((l) => l.length <= 19)).toBe(true);
    expect(output.every((p) => p.length <= 5)).toBe(true);
    expect(output.flat().join("").replaceAll(" ", "")).toEqual(
      text.replaceAll(" ", ""),
    );
    expect(readingTime({ ...example, title: text }, 8)).toBeGreaterThanOrEqual(
      output.length * 4,
    );
  });
  it("prioritizes locally without changing source order", () => {
    const report = {
      ...empty,
      hot: [example, { ...example, title: "Robotics" }],
    };
    expect(listFor(report, "hot", "biology, ROBOT")[0].title).toBe("Robotics");
    expect(report.hot[0]).toBe(example);
  });
  it("provides source attribution in BibTeX", () => {
    const bib = bibliography(example);
    expect(bib).toContain("Pat and Sam");
    expect(bib).toContain("Results \\& tasks");
    expect(bib).toContain("eprint = {2612.12345}");
  });
  it("marks paused and failed sources", () => {
    expect(stale(empty, "hot")).toBe(true);
    const report = {
      ...empty,
      config: { ...empty.config, enabled: true },
      status: { hot: { time: Date.now() / 1000, running: false, error: "" } },
    };
    expect(stale(report, "hot")).toBe(false);
    report.status.hot.error = "Offline";
    expect(stale(report, "hot")).toBe(true);
  });
});
