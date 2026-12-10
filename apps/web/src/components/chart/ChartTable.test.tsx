import type { PricePoint } from "@tagwatch/shared";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ChartTable, toPeriods } from "./ChartTable";

const history: PricePoint[] = [
  { day: "2026-12-01", priceBani: 10000, listPriceBani: null },
  { day: "2026-12-02", priceBani: 10000, listPriceBani: null },
  { day: "2026-12-03", priceBani: null, listPriceBani: null },
  { day: "2026-12-04", priceBani: 8000, listPriceBani: 10000 },
  { day: "2026-12-05", priceBani: 8000, listPriceBani: 10000 },
];

describe("toPeriods", () => {
  it("comprimă zilele cu același preț, cele mai noi primele", () => {
    expect(toPeriods(history)).toEqual([
      { from: "2026-12-04", to: "2026-12-05", priceBani: 8000, listPriceBani: 10000 },
      { from: "2026-12-03", to: "2026-12-03", priceBani: null, listPriceBani: null },
      { from: "2026-12-01", to: "2026-12-02", priceBani: 10000, listPriceBani: null },
    ]);
  });
});

describe("ChartTable", () => {
  it("arată aceleași date ca graficul, ca tabel", () => {
    render(<ChartTable history={history} currency="RON" range="all" />);
    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(3);
    expect(within(rows[0]!).getByText(/80\s*lei/)).toBeInTheDocument();
    expect(within(rows[0]!).getByText(/100\s*lei/)).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Fără stoc")).toBeInTheDocument();
  });
});
