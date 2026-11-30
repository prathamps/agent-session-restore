import { describe, expect, it } from 'vitest';
import { TerminalRecord } from '../terminal-snapshot/snapshot';
import { planRestore as plan } from './planRestore';

const AGENT = { agent: 'claude', sessionId: '12175766-dff1-45b5-bfd7-18fba6f4ddcf', launchArgv: ['claude'] } as const;
const plain = (name: string): TerminalRecord => ({ name, cwd: '/work' });
const withAgent = (name: string): TerminalRecord => ({ name, cwd: '/work', agent: AGENT });
const planRestore = (saved: readonly TerminalRecord[], names: readonly string[]) => plan(saved, names.map((name) => ({ name })));

describe('restoring works with the terminals VS Code already brought back on its own', () => {
  it('creates nothing when nothing was saved', () => {
    expect(planRestore([], ['zsh'])).toEqual([]);
  });

  it('creates a saved terminal that is missing', () => {
    expect(planRestore([plain('api')], [])).toEqual([{ kind: 'create', record: plain('api') }]);
  });

  it('leaves a plain terminal alone when VS Code already revived it', () => {
    expect(planRestore([plain('api')], ['api'])).toEqual([]);
  });

  it('resumes the agent inside the revived terminal of the same name', () => {
    expect(planRestore([withAgent('api')], ['other', 'api'])).toEqual([
      { kind: 'resume-in-existing', record: withAgent('api'), existingIndex: 1 },
    ]);
  });

  it('creates a fresh terminal and resumes the agent there when none matches', () => {
    expect(planRestore([withAgent('api')], ['web'])).toEqual([{ kind: 'create', record: withAgent('api') }]);
  });

  it('claims each revived terminal only once when several share a name', () => {
    expect(planRestore([withAgent('zsh'), withAgent('zsh'), plain('zsh')], ['zsh', 'zsh'])).toEqual([
      { kind: 'resume-in-existing', record: withAgent('zsh'), existingIndex: 0 },
      { kind: 'resume-in-existing', record: withAgent('zsh'), existingIndex: 1 },
      { kind: 'create', record: plain('zsh') },
    ]);
  });

  it('reuses revived idle shells whose agent titles were lost instead of duplicating the tabs', () => {
    expect(plan([withAgent('one'), withAgent('two')], [{ name: 'pwsh', reusable: true }, { name: 'pwsh', reusable: true }])).toEqual([
      { kind: 'resume-in-existing', record: withAgent('one'), existingIndex: 0 },
      { kind: 'resume-in-existing', record: withAgent('two'), existingIndex: 1 },
    ]);
  });

  it('reserves named terminals before assigning unmatched agent records to idle shells', () => {
    expect(plan([withAgent('agent'), plain('pwsh')], [{ name: 'pwsh', reusable: true }, { name: 'pwsh', reusable: true }])).toEqual([
      { kind: 'resume-in-existing', record: withAgent('agent'), existingIndex: 1 },
    ]);
  });

  it('does not repurpose busy or custom-named shells or reuse one shell twice', () => {
    expect(plan([withAgent('one'), withAgent('two')], [{ name: 'build' }, { name: 'pwsh', reusable: true }])).toEqual([
      { kind: 'resume-in-existing', record: withAgent('one'), existingIndex: 1 },
      { kind: 'create', record: withAgent('two') },
    ]);
  });
});
