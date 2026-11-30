# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

### Fixed

- Reuse idle shells revived under generic names instead of creating duplicate agent tabs
  when VS Code loses their previous titles. Reserve named terminals first and restore
  the saved working directory before resuming.

### Added

- Save open integrated terminals per workspace and recreate them on window open.
- Resume the exact Claude Code session that was running in each terminal.
- Resume the exact Copilot CLI session using process-owned session lock files.
- Discover Windows agent processes through CIM, including quoted paths and native executables.
- Quote resume commands for PowerShell and cmd.exe as well as POSIX shells.
- Retain the last snapshot on process-discovery failures and avoid resuming over a live agent
  whose session metadata cannot be read.
- Resume the most recent Codex CLI, Gemini CLI or OpenCode session in
  each terminal's directory.
- Keep the original launch flags when resuming; drop earlier resume targets and prompts.
- Commands to restore by hand and to show the saved snapshot.
- Settings for auto-restore, poll interval, per-agent executables and shell-ready timeout.
