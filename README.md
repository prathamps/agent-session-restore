<p align="center">
  <img src="media/icon.png" width="128" height="128" alt="Agent Session Restore icon">
</p>

<h1 align="center">Agent Session Restore</h1>

<p align="center">
  A VS Code extension that remembers your integrated terminals and the AI coding agent
  running in each one, and brings them all back when VS Code reopens.
</p>

Close VS Code with three terminals open, each in the middle of a Claude Code conversation.
Open the workspace again: the three terminals are back, and each one resumes its own
conversation right where it stopped.

## Supported agents

| Agent | Detected by | Resumes | Fidelity |
|---|---|---|---|
| **Claude Code** | its per-process registry in `~/.claude/sessions/` | `claude --resume <session-id>` | exact session |
| **Codex CLI** | the `codex` process under the terminal | `codex resume --last` | latest session in that directory |
| **GitHub Copilot CLI** | process-owned locks in `~/.copilot/session-state/` | `copilot --resume <session-id>` | exact session when ownership is unambiguous |
| **Gemini CLI** | the `gemini` process | `gemini --resume latest` | latest session in that project |
| **OpenCode** | the `opencode` process | `opencode --continue` | latest session in that directory |

Claude Code publishes the id of every running session. Copilot CLI versions that write
`session-state/<id>/inuse.<pid>.lock` and `.hold` files can also be associated with an exact
conversation. The extension rechecks those files on each poll, including after an interactive
session switch. `COPILOT_HOME` is respected. Only the session-start metadata at the beginning
of `events.jsonl` is interpreted; conversation messages are not indexed.

Copilot sessions without an identifiable owner, including multiple sessions owned by the same
process, are not guessed from recent history or the original launch arguments. Older snapshots
without an exact Copilot session ID are skipped with a warning instead of using `--continue`.

The other agents expose no such registry, so the extension records that the agent was running
in that terminal and directory, and asks the agent itself for its most recent session there.
If you had two Codex terminals in the same directory, both would resume the same latest
session. The original launch flags (`--dangerously-skip-permissions`, `--model`, `--full-auto`,
...) are kept; earlier `--resume` / `--continue` targets and initial prompts are dropped.

Adding another agent is a small, documented change; see [CONTRIBUTING.md](CONTRIBUTING.md).

## How it works

Every few seconds the extension looks at the open terminals, walks the process tree beneath
each terminal's shell, and asks each agent provider whether it recognises a running agent
there. The result is saved per workspace:

```
terminal name  →  working directory  →  agent, session id (when known), launch flags
```

On the next window open it compares that snapshot with the terminals VS Code already revived
on its own, creates the missing ones, and types the resume command into every terminal that
had an agent. If a revived terminal still has the agent running (for example after
*Reload Window*), nothing is typed into it. Removals are only saved after a short settle
delay, so a window shutdown never wipes the last good snapshot.

VS Code can revive an agent's terminal with its shell name (for example `pwsh`) instead
of its previous agent title. Named matches are reserved first; unmatched agent sessions
reuse unclaimed generic shells only when those shells have no child processes. Custom-named
and busy terminals are not repurposed. The saved working directory is restored before the
agent resumes, even when the revived shell starts in another directory.

## Commands

| Command | What it does |
|---|---|
| **Agent Session Restore: Restore Saved Terminals and Agent Sessions** | Run the restore by hand. |
| **Agent Session Restore: Show Saved Terminals** | Show the snapshot that will be restored. |

Logs are in the **Agent Session Restore** output channel.

## Settings

| Setting | Default | Meaning |
|---|---|---|
| `agentSessionRestore.autoRestore` | `true` | Restore on window open. |
| `agentSessionRestore.pollIntervalSeconds` | `5` | How often the snapshot is refreshed. |
| `agentSessionRestore.executables` | `{ "claude": "claude", "codex": "codex", ... }` | Command used to resume each agent. |
| `agentSessionRestore.shellReadyTimeoutMs` | `4000` | Max wait for a new terminal's shell before typing. |

Settings are read when the window starts. Reload the window after changing them.

## Platform support

- **Linux**: full support (process tree via `/proc`).
- **macOS**: full support (process tree via `ps` and `lsof`).
- **Windows**: process discovery uses Windows PowerShell and `Get-CimInstance Win32_Process`.
  Copilot and Claude use their session metadata for working directories; other agents need
  terminal shell integration or an explicit terminal directory because CIM does not expose
  process working directories. Commands are quoted for the terminal's PowerShell, cmd.exe or
  POSIX shell. Arguments containing quotes or variable-expansion characters that cannot be
  safely replayed in cmd.exe are skipped with a warning; use PowerShell for those launches.

On Windows, locks older than the current process's creation time are ignored to avoid
associating a reused PID with a stale session. If process discovery fails, the last saved
snapshot is retained. A live agent is never sent another resume command merely because its
session metadata is unavailable.

Terminals created by other extensions (task terminals, pseudo-terminals, transient and
hidden terminals) are ignored. Agents started outside a VS Code terminal are not tracked.

## Install

From a release `.vsix`:

```bash
code --install-extension agent-session-restore-<version>.vsix
```

From source:

```bash
pnpm install
pnpm install-local
```

## Development

```bash
pnpm check      # lint + unit tests + compile
pnpm mutation   # mutation testing with Stryker
pnpm package    # builds agent-session-restore-<version>.vsix
```

Press **F5** in VS Code to launch an Extension Development Host. The design is described in
[ARCHITECTURE.md](ARCHITECTURE.md).

## License

[MIT](LICENSE)
