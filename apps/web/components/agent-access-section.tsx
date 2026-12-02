"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Button,
  Callout,
  DataRow,
  Field,
  Input,
  RowCell,
  RowGrid,
  RowHeader,
  SectionHeader,
} from "@sage/ui";
import { createApiToken, listApiTokens, mcpEndpointUrl, revokeApiToken } from "@/lib/api";
import { formatDate, formatRelativeTime } from "@/lib/format";
import { qk } from "@/lib/query/keys";
import type { CreatedApiTokenDTO } from "@/lib/types";

const codeClass = "rounded-badge bg-surface-active px-1 py-0.5 text-xs break-all";

/** The one command that connects Claude Code, with the secret filled in. */
export function claudeCodeCommand(endpoint: string, secret: string): string {
  return `claude mcp add --transport http sage ${endpoint} --header "Authorization: Bearer ${secret}"`;
}

/**
 * Personal access tokens for AI assistants that speak the Model Context
 * Protocol. The secret is shown once, straight after creation, and is gone on
 * the next render that is not this one: the server only keeps its hash.
 */
export function AgentAccessSection() {
  const queryClient = useQueryClient();
  const { data: tokens } = useQuery({ queryKey: qk.apiTokens(), queryFn: listApiTokens });
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedApiTokenDTO | null>(null);
  const [copied, setCopied] = useState(false);
  const endpoint = mcpEndpointUrl();

  async function handleCreate() {
    setError(null);
    setBusy(true);
    try {
      const token = await createApiToken(name.trim());
      setCreated(token);
      setCopied(false);
      setName("");
      await queryClient.invalidateQueries({ queryKey: qk.apiTokens() });
    } catch (err) {
      setError(
        err instanceof Error && err.message === "limit_reached"
          ? "You have reached the token limit. Revoke one you no longer use first."
          : "Could not create the token. Try again in a moment.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleRevoke(id: string) {
    setError(null);
    try {
      await revokeApiToken(id);
      if (created?.id === id) setCreated(null);
      await queryClient.invalidateQueries({ queryKey: qk.apiTokens() });
    } catch {
      setError("Could not revoke the token. Try again in a moment.");
    }
  }

  async function handleCopy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div id="agents" className="mt-8 scroll-mt-8">
      <SectionHeader title="Agent access" className="mb-0" />
      <p className="mt-1 text-xs text-muted-foreground">
        Let Claude or another AI assistant read your portfolio over the Model Context Protocol. A
        token can read holdings, dividends, performance, diversification, your goal and your
        transactions. It cannot change anything. Whatever the assistant reads is sent to the company
        that runs it, so connect only assistants you would show your book to.
      </p>

      <form
        className="mt-3 flex flex-wrap items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void handleCreate();
        }}
      >
        <Field label="Token name" htmlFor="api-token-name">
          <Input
            id="api-token-name"
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
            className="w-56"
          />
        </Field>
        <Button type="submit" variant="secondary" disabled={busy || name.trim() === ""}>
          {busy ? "Creating…" : "Create token"}
        </Button>
      </form>

      {created && (
        <Callout tone="success" className="mt-3 space-y-2">
          <p className="font-medium">Copy this token now. Sage will not show it again.</p>
          <p className="text-foreground">
            <code className={codeClass}>{created.secret}</code>
          </p>
          <p className="text-muted-foreground">To connect Claude Code, run:</p>
          <p className="text-foreground">
            <code className={codeClass}>{claudeCodeCommand(endpoint, created.secret)}</code>
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => void handleCopy(created.secret)}>
              Copy token
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void handleCopy(claudeCodeCommand(endpoint, created.secret))}
            >
              Copy command
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setCreated(null)}>
              Done
            </Button>
            {copied && <span className="self-center text-xs">Copied</span>}
          </div>
        </Callout>
      )}

      {error && <p className="mt-2 text-xs text-destructive">{error}</p>}

      {tokens && tokens.length > 0 && (
        <RowGrid columns="minmax(0,1.4fr) minmax(0,1fr) minmax(0,1fr) auto" className="mt-3">
          <RowHeader cells={["Token", "Created", "Last used", ""]} />
          {tokens.map((t) => (
            <DataRow key={t.id}>
              <RowCell variant="text" primary={t.name} secondary={`${t.prefix}…`} />
              <RowCell variant="text" primary={formatDate(t.createdAt.slice(0, 10))} />
              <RowCell
                variant="text"
                primary={t.lastUsedAt ? formatRelativeTime(t.lastUsedAt) : "Never"}
              />
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Revoke ${t.name}`}
                onClick={() => void handleRevoke(t.id)}
              >
                Revoke
              </Button>
            </DataRow>
          ))}
        </RowGrid>
      )}

      <p className="mt-2 text-xs text-muted-foreground">
        Endpoint: <code className={codeClass}>{endpoint}</code>. Other clients and the Claude plugin
        are covered in{" "}
        <a
          href="https://github.com/bjarkeef/sage/blob/main/docs/MCP.md"
          target="_blank"
          rel="noopener noreferrer"
          className="underline decoration-dotted underline-offset-2 hover:text-foreground"
        >
          docs/MCP.md
        </a>
        .
      </p>
    </div>
  );
}
