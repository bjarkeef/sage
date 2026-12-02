import { describe, it, expect, vi, afterEach } from "vitest";
import { screen } from "@testing-library/react";
import { renderWithClient } from "../lib/test/render-with-client";
import { clientApiBase } from "../lib/api";
import { DemoReadOnlyNotice } from "./demo-read-only-notice";

function answer(status: number, body: unknown) {
  return vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json" },
    }),
  );
}

/** The function currently installed as `window.fetch`, read without
 *  detaching a method from its object. */
const installed = () => Object.getOwnPropertyDescriptor(window, "fetch")?.value as unknown;

describe("DemoReadOnlyNotice", () => {
  const real = Object.getOwnPropertyDescriptor(window, "fetch");
  afterEach(() => {
    if (real) Object.defineProperty(window, "fetch", real);
  });

  it("explains a refused write as the demo being read-only", async () => {
    window.fetch = answer(403, { error: "demo_read_only" });
    renderWithClient(<DemoReadOnlyNotice />);
    const res = await window.fetch(`${clientApiBase()}/transactions`, { method: "POST" });
    expect(res.status).toBe(403);
    expect(await screen.findByText("The demo is read-only")).toBeInTheDocument();
  });

  it("stays quiet for any other refusal", async () => {
    window.fetch = answer(403, { error: "forbidden" });
    renderWithClient(<DemoReadOnlyNotice />);
    await window.fetch(`${clientApiBase()}/transactions`, { method: "POST" });
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByText("The demo is read-only")).not.toBeInTheDocument();
  });

  it("puts fetch back when it unmounts", () => {
    const stub = answer(200, {});
    window.fetch = stub;
    const { unmount } = renderWithClient(<DemoReadOnlyNotice />);
    expect(installed()).not.toBe(stub);
    unmount();
    expect(installed()).toBe(stub);
  });
});
