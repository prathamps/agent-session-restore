import * as vscode from 'vscode';
import { TerminalAgentDetector } from '../agents';
import { ProcessTree } from '../processes';
import { describeLiveTerminal, restorableTerminals } from './liveTerminals';
import { Snapshot, buildSnapshot, shellCwdsOf, shellPidsOf } from './snapshot';
import { SnapshotStore } from './snapshotStore';
import { decideWrite } from './writePolicy';

export interface TrackerOptions {
  readonly pollIntervalMs: number;
  readonly settleMs: number;
}

export class TerminalTracker implements vscode.Disposable {
  private lastSaved: Snapshot | undefined;
  private pollTimer: NodeJS.Timeout | undefined;
  private settleTimer: NodeJS.Timeout | undefined;
  private readonly listeners: vscode.Disposable[] = [];

  constructor(
    private readonly store: SnapshotStore,
    private readonly detector: TerminalAgentDetector,
    private readonly tree: ProcessTree,
    private readonly log: vscode.LogOutputChannel,
    private readonly options: TrackerOptions,
  ) {}

  start(): void {
    this.lastSaved = this.store.load();
    this.pollTimer = setInterval(() => void this.refresh(), this.options.pollIntervalMs);
    this.listeners.push(
      vscode.window.onDidOpenTerminal(() => void this.refresh()),
      vscode.window.onDidCloseTerminal(() => void this.refresh()),
      vscode.window.onDidChangeTerminalShellIntegration(() => void this.refresh()),
    );
    void this.refresh();
  }

  dispose(): void {
    clearInterval(this.pollTimer);
    clearTimeout(this.settleTimer);
    for (const listener of this.listeners) {
      listener.dispose();
    }
  }

  async refresh(): Promise<void> {
    try {
      const snapshot = await this.capture();
      const decision = decideWrite(this.lastSaved, snapshot);
      if (decision === 'immediate') {
        this.persist(snapshot);
      } else if (decision === 'deferred') {
        this.persistAfterSettle();
      }
    } catch (error) {
      this.log.warn(`Keeping the last snapshot: ${String(error)}`);
    }
  }

  private async capture(): Promise<Snapshot> {
    const terminals = await Promise.all(restorableTerminals().map(describeLiveTerminal));
    const sessionsByShell = await this.detector.sessionsByShell(shellPidsOf(terminals), shellCwdsOf(terminals));
    return buildSnapshot(terminals, sessionsByShell, (pid) => this.tree.cwdOf(pid), Date.now());
  }

  private persistAfterSettle(): void {
    if (this.settleTimer !== undefined) {
      return;
    }
    this.settleTimer = setTimeout(() => void this.persistIfStillChanged(), this.options.settleMs);
  }

  private async persistIfStillChanged(): Promise<void> {
    this.settleTimer = undefined;
    try {
      const snapshot = await this.capture();
      if (decideWrite(this.lastSaved, snapshot) !== 'skip') {
        this.persist(snapshot);
      }
    } catch (error) {
      this.log.warn(`Keeping the last snapshot: ${String(error)}`);
    }
  }

  private persist(snapshot: Snapshot): void {
    clearTimeout(this.settleTimer);
    this.settleTimer = undefined;
    this.lastSaved = snapshot;
    void this.store.save(snapshot);
    const withAgent = snapshot.terminals.filter((terminal) => terminal.agent !== undefined).length;
    this.log.info(`Saved ${snapshot.terminals.length} terminal(s), ${withAgent} running an agent.`);
  }
}
