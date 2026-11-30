# Architecture

Agent Session Restore is a small **hexagonal (ports and adapters)** extension: a pure,
unit-tested core surrounded by thin adapters for VS Code, the operating system's process
table, and each AI coding agent's own session storage. Dependencies point inward; the
core imports nothing from `vscode`, `node:fs` or `node:child_process`.

```
                 ┌──────────────────────────── VS Code adapters ────────────────────────────┐
                 │ extension.ts (composition root, commands, settings)                     │
                 │ terminal-snapshot/terminalTracker  terminal-snapshot/snapshotStore      │
                 │ terminal-snapshot/liveTerminals    restore/terminalRestorer             │
                 └───────────────┬─────────────────────────────────────┬────────────────────┘
                                 │                                     │
   ┌───────────── core ──────────▼─────────────────────────────────────▼──────────────────┐
   │ terminal-snapshot/snapshot   buildSnapshot, isSnapshot                                │
   │ terminal-snapshot/writePolicy   when a snapshot is worth persisting                    │
   │ restore/planRestore          create vs. resume-in-existing                             │
   │ restore/executables          per-agent command names from settings                     │
   │ agents/agentProvider         the AgentProvider port                                    │
   │ agents/commandLine           rebuild a launch command line with a resume target        │
   │ agents/terminalAgentDetector shells → descendant processes → providers → sessions      │
   │ processes/processTree        the ProcessTree port + pure tree walking                  │
   └───────────────┬────────────────────────────────────────────┬──────────────────────────┘
                   │                                            │
   ┌───────────────▼──── agent adapters ───────────┐   ┌────────▼──── OS adapters ─────────┐
   │ agents/claude/*   registry-backed provider     │   │ processes/procfsProcessTree (Linux)│
   │ agents/catalog    Codex, Copilot, Gemini,      │   │ processes/psProcessTree (macOS)    │
   │                   OpenCode program-name specs  │   │ processes/index (platform pick)    │
   │ agents/latestInDirectoryProvider               │   └────────────────────────────────────┘
   └────────────────────────────────────────────────┘
```

## Ports

### `AgentProvider` (`src/agents/agentProvider.ts`)

One implementation per supported agent. A provider does two things:

- `detect(processes)` — given the processes running beneath the open terminal shells, return
  the agent sessions it recognises (pid, cwd, optional session id and name, launch argv).
- `resumeCommand(executable, record)` — turn a saved record back into a shell command.

Providers declare their **fidelity**:

| Fidelity | Meaning | Providers |
|---|---|---|
| `exact-session` | The exact conversation is resumed by id. | Claude Code, Copilot CLI |
| `latest-in-directory` | The agent's own "most recent session here" command is used. | Codex, Gemini CLI, OpenCode |

Claude Code can be exact because it writes `~/.claude/sessions/<pid>.json` for every running
process. Copilot's registry adapter associates `inuse.<pid>.lock` and `.hold` files with
session-start metadata. Its provider requires a unique owned session, rejects locks older
than a Windows process, and never falls back to the latest conversation. The two exact-session
providers share UUID validation but keep their storage-specific registry readers separate.
Other agents are recorded by program name and directory.

Adding an agent that resumes by directory is one entry in `src/agents/catalog.ts`: program
names to recognise, resume arguments, and a `FlagPolicy` saying which launch flags to drop,
drop with their value, or keep with their value. Adding an agent with exact sessions means a
new class implementing `AgentProvider`, placed in its own folder like `agents/claude/`.

### `ProcessTree` (`src/processes/processTree.ts`)

The only view of the operating system the core needs: the pid/ppid table, a process's argv,
its working directory, optional creation time, and whether a pid is alive. Linux reads `/proc`;
macOS shells out to `ps` and `lsof`; Windows queries CIM once per process snapshot, caches
decoded command lines and creation times, and falls back to terminal-reported working
directories. Other platforms get an empty tree.

## Data flow

1. **Track** — every poll, `TerminalTracker` lists restorable terminals (name, shell pid,
   shell-integration cwd), asks `TerminalAgentDetector` which agent session each shell owns,
   and builds a `Snapshot`. `writePolicy` decides whether to persist it: additions and
   changes immediately, removals after a settle delay so a window shutdown never wipes the
   last good snapshot.
2. **Persist** — `SnapshotStore` writes to `workspaceState`, so each workspace keeps its own.
3. **Restore** — on activation, `planRestore` diffs the saved records against the terminals
   VS Code already revived. Missing terminals are created; terminals that had an agent get
   the provider's resume command typed in, unless an agent is already running there.
   The actual shell process determines quoting, including the PowerShell call operator.
   Live-agent detection does not depend on session metadata being readable.

## Invariants

- The core never touches `vscode`; everything in `src/**` that imports `vscode` is an adapter.
- A session id reaches the shell only if it matched a strict UUID pattern at parse time.
- Commands are built from tokens the original process was launched with, never from free
  text, and every token is shell-quoted.
- Snapshots carry a `version`; a snapshot from an unknown version is ignored, never migrated
  in place.
- No comments in source. A name or an extracted function carries the explanation.

## Evolution triggers

- Another exact-session registry with the same storage format → share its reader.
- Per-agent settings beyond the executable → move `executables` into a per-provider config
  object owned by the provider.
- Windows process directories → use a process adapter if one becomes available; keep CIM
  discovery batched and asynchronous.
