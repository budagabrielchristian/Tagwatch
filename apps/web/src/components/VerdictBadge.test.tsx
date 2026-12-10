import type { VerdictCode } from "@tagwatch/shared";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VerdictBadge } from "./VerdictBadge";

const LABELS: Record<VerdictCode, string> = {
  REALA: "Reducere reală",
  EXAGERATA: "Reducere exagerată",
  UMFLATA: "Reducere umflată",
  FALSA: "Reducere falsă",
  DATE_INSUFICIENTE: "Date insuficiente",
};

describe("VerdictBadge", () => {
  it.each(Object.entries(LABELS))("%s are eticheta în text, nu doar culoarea", (code, label) => {
    render(<VerdictBadge code={code as VerdictCode} />);
    expect(screen.getByText(label)).toBeInTheDocument();
  });

  it("iconița e decorativă pentru cititoarele de ecran", () => {
    const { container } = render(<VerdictBadge code="FALSA" />);
    expect(container.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });
});
