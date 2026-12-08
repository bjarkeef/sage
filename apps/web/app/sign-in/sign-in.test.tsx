import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent, waitFor } from "@testing-library/react";
import { renderWithClient } from "../../lib/test/render-with-client";

const replace = vi.fn();
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn(), replace }),
}));
vi.mock("../../lib/api", () => ({
  getPublicConfig: vi.fn().mockResolvedValue({
    allowSignup: true,
    hasAccounts: true,
    demo: false,
    news: true,
    mode: "open",
  }),
  enterDemo: vi.fn(),
}));
vi.mock("../../lib/auth-client", () => ({
  authClient: { signIn: { email: vi.fn() } },
}));

import SignInPage from "./page";
import * as api from "../../lib/api";
import { authClient } from "../../lib/auth-client";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(api.getPublicConfig).mockResolvedValue({
    allowSignup: true,
    hasAccounts: true,
    demo: false,
    news: true,
    mode: "open",
  });
  vi.mocked(authClient.signIn.email).mockResolvedValue({ error: null });
});

describe("SignInPage", () => {
  /** `/` lands here, so on an instance nobody has claimed this page greeted the
   *  very first self-hoster with "Welcome back" and a sign-in form for an
   *  account that could not exist, with registration as a small link below. */
  it("sends the first visitor to sign-up when no account exists yet", async () => {
    vi.mocked(api.getPublicConfig).mockResolvedValue({
      allowSignup: true,
      hasAccounts: false,
      demo: false,
      news: true,
      mode: "open",
    });

    renderWithClient(<SignInPage />);

    await waitFor(() => expect(replace).toHaveBeenCalledWith("/sign-up"));
  });

  it("stays put once the instance has an account", async () => {
    renderWithClient(<SignInPage />);

    expect(await screen.findByLabelText("Email")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  /** A closed instance has an owner by definition, but if the flags ever
   *  disagree, bouncing someone to a registration page that refuses them is
   *  the worse failure. */
  it("does not redirect when signups are closed", async () => {
    vi.mocked(api.getPublicConfig).mockResolvedValue({
      allowSignup: false,
      hasAccounts: false,
      demo: false,
      news: true,
      mode: "invite_only",
    });

    renderWithClient(<SignInPage />);

    expect(await screen.findByLabelText("Email")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("names its inputs with real labels", async () => {
    // The forms contract: these were placeholder-only, so the name vanished on
    // the first keystroke and never existed for a screen reader at all.
    renderWithClient(<SignInPage />);
    expect(await screen.findByLabelText("Email")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toBeInTheDocument();
  });

  it("signs in with what was typed", async () => {
    renderWithClient(<SignInPage />);
    fireEvent.change(await screen.findByLabelText("Email"), {
      target: { value: "a@b.test" },
    });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "hunter2hunter2" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() =>
      expect(authClient.signIn.email).toHaveBeenCalledWith({
        email: "a@b.test",
        password: "hunter2hunter2",
      }),
    );
  });

  it("reports a rejected sign-in as an alert", async () => {
    vi.mocked(authClient.signIn.email).mockResolvedValue({
      error: { message: "Invalid email or password." },
    });
    renderWithClient(<SignInPage />);
    // Both fields are `required`, and jsdom enforces constraint validation on
    // submit — leaving them empty blocks the handler and tests nothing.
    fireEvent.change(await screen.findByLabelText("Email"), { target: { value: "a@b.test" } });
    fireEvent.change(screen.getByLabelText("Password"), { target: { value: "wrongpassword" } });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password.");
  });

  it("says how recovery works, because there is no email reset", async () => {
    // Sage ships no SMTP by design. Without this line a locked-out user has
    // nothing to try; with it they know to go to the operator.
    renderWithClient(<SignInPage />);
    expect(await screen.findByText(/no email reset/i)).toBeInTheDocument();
  });

  it("says registration is closed rather than silently dropping the link", async () => {
    vi.mocked(api.getPublicConfig).mockResolvedValue({
      allowSignup: false,
      hasAccounts: true,
      demo: false,
      news: true,
      mode: "invite_only",
    });
    renderWithClient(<SignInPage />);
    expect(await screen.findByText(/registration is closed/i)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sign up" })).not.toBeInTheDocument();
  });

  it("offers sign-up when the instance is open", async () => {
    renderWithClient(<SignInPage />);
    expect(await screen.findByRole("link", { name: "Sign up" })).toBeInTheDocument();
  });
});

describe("SignInPage on the public demo", () => {
  beforeEach(() => {
    vi.mocked(api.getPublicConfig).mockResolvedValue({
      allowSignup: false,
      hasAccounts: true,
      demo: true,
      news: false,
      mode: "invite_only",
    });
    vi.mocked(api.enterDemo).mockResolvedValue(undefined);
  });

  it("offers one button, says the portfolio is invented, and asks for no password", async () => {
    renderWithClient(<SignInPage />);
    expect(await screen.findByRole("button", { name: "Explore the demo" })).toBeInTheDocument();
    expect(screen.getByText(/an investor we made up/i)).toBeInTheDocument();
    expect(screen.getByText(/read-only/i)).toBeInTheDocument();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
  });

  it("gives the privacy notice before the button, naming the operator when there is one", async () => {
    vi.mocked(api.getPublicConfig).mockResolvedValue({
      allowSignup: false,
      hasAccounts: true,
      demo: true,
      news: false,
      demoOperator: "Example ApS, privacy@example.com",
      mode: "invite_only",
    });
    renderWithClient(<SignInPage />);
    await screen.findByRole("button", { name: "Explore the demo" });
    expect(screen.getByText("Privacy")).toBeInTheDocument();
    expect(screen.getByText(/Entering sets two cookies/)).toBeInTheDocument();
    expect(screen.getByText(/held in memory for about a minute/)).toBeInTheDocument();
    expect(
      screen.getByText("This demo is run by Example ApS, privacy@example.com."),
    ).toBeInTheDocument();
  });

  it("enters the demo and goes to the overview", async () => {
    renderWithClient(<SignInPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Explore the demo" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/"));
    expect(api.enterDemo).toHaveBeenCalledOnce();
  });

  it("says so when the demo is being rebuilt", async () => {
    vi.mocked(api.enterDemo).mockRejectedValue(
      new Error("The demo is being rebuilt. Try again in a minute."),
    );
    renderWithClient(<SignInPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Explore the demo" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/being rebuilt/);
    expect(push).not.toHaveBeenCalled();
  });
});
