import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, waitFor, fireEvent } from "@testing-library/react";
import { renderWithClient, makeTestQueryClient } from "@/lib/test/render-with-client";

const { listMock, createMock, revokeMock } = vi.hoisted(() => ({
  listMock: vi.fn(),
  createMock: vi.fn(),
  revokeMock: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  listApiTokens: listMock,
  createApiToken: createMock,
  revokeApiToken: revokeMock,
  mcpEndpointUrl: () => "http://sage.local:3001/mcp",
}));

import { AgentAccessSection, claudeCodeCommand } from "./agent-access-section";

const SECRET = "sage_pat_invented-secret-for-the-test-only-000000";

describe("AgentAccessSection", () => {
  beforeEach(() => {
    listMock.mockReset().mockResolvedValue([]);
    createMock.mockReset();
    revokeMock.mockReset().mockResolvedValue(undefined);
  });

  it("names the token field with a visible label and disables create until named", () => {
    renderWithClient(<AgentAccessSection />, makeTestQueryClient());
    const input = screen.getByLabelText("Token name");
    const button = screen.getByRole("button", { name: "Create token" });
    expect(button).toBeDisabled();
    fireEvent.change(input, { target: { value: "Claude Desktop" } });
    expect(button).toBeEnabled();
  });

  it("shows the secret and the connect command once, after creation", async () => {
    createMock.mockResolvedValue({
      id: "t1",
      name: "Claude Desktop",
      prefix: "sage_pat_inve",
      createdAt: "2026-12-02T10:00:00.000Z",
      lastUsedAt: null,
      secret: SECRET,
    });
    renderWithClient(<AgentAccessSection />, makeTestQueryClient());
    fireEvent.change(screen.getByLabelText("Token name"), { target: { value: "Claude Desktop" } });
    fireEvent.click(screen.getByRole("button", { name: "Create token" }));

    expect(await screen.findByText(SECRET)).toBeInTheDocument();
    expect(createMock).toHaveBeenCalledWith("Claude Desktop");
    expect(
      screen.getByText(claudeCodeCommand("http://sage.local:3001/mcp", SECRET)),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.queryByText(SECRET)).not.toBeInTheDocument();
  });

  it("lists tokens without their secrets and revokes one", async () => {
    listMock.mockResolvedValue([
      {
        id: "t1",
        name: "Laptop",
        prefix: "sage_pat_abcd",
        createdAt: "2026-11-01T10:00:00.000Z",
        lastUsedAt: null,
      },
    ]);
    renderWithClient(<AgentAccessSection />, makeTestQueryClient());
    expect(await screen.findByText("Laptop")).toBeInTheDocument();
    expect(screen.getByText("sage_pat_abcd…")).toBeInTheDocument();
    expect(screen.getByText("Never")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Revoke Laptop" }));
    await waitFor(() => expect(revokeMock).toHaveBeenCalledWith("t1"));
  });

  it("explains the limit when the server refuses another token", async () => {
    createMock.mockRejectedValue(new Error("limit_reached"));
    renderWithClient(<AgentAccessSection />, makeTestQueryClient());
    fireEvent.change(screen.getByLabelText("Token name"), { target: { value: "One more" } });
    fireEvent.click(screen.getByRole("button", { name: "Create token" }));
    expect(await screen.findByText(/reached the token limit/)).toBeInTheDocument();
  });

  it("builds a Claude Code command with the bearer header", () => {
    expect(claudeCodeCommand("https://x/mcp", "sage_pat_s")).toBe(
      'claude mcp add --transport http sage https://x/mcp --header "Authorization: Bearer sage_pat_s"',
    );
  });
});
