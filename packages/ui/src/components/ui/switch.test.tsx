import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Switch } from "./switch";

describe("Switch", () => {
  it("renders an unchecked switch", () => {
    render(<Switch aria-label="Morning brief" />);
    const el = screen.getByRole("switch", { name: "Morning brief" });
    expect(el).toHaveAttribute("data-state", "unchecked");
    expect(el.className).toContain("bg-input");
  });

  // On is the filled button's colour, so the two read as one kind of control.
  // Never the income green, which means dividends (DESIGN.md).
  it("checked state matches the filled button", () => {
    render(<Switch defaultChecked aria-label="Payday greetings" />);
    const el = screen.getByRole("switch", { name: "Payday greetings" });
    expect(el).toHaveAttribute("data-state", "checked");
    expect(el.className).toContain("data-[state=checked]:bg-primary");
    expect(el.className).not.toMatch(/data-\[state=checked\]:bg-(income|accent)/);
  });
});
