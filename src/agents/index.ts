import { ProcessTree } from '../processes';
import { AgentId, AgentProvider } from './agentProvider';
import { LATEST_IN_DIRECTORY_AGENTS } from './catalog';
import { ClaudeProvider } from './claude/claudeProvider';
import { SessionRegistry, claudeSessionsDir } from './claude/sessionRegistry';
import { LatestInDirectoryProvider } from './latestInDirectoryProvider';
import { CopilotProvider } from './copilot/copilotProvider';
import { CopilotSessionRegistry, copilotSessionsDir } from './copilot/sessionRegistry';

export function createAgentProviders(tree: ProcessTree): AgentProvider[] {
  const registry = new SessionRegistry(claudeSessionsDir(), (pid) => tree.isAlive(pid));
  const copilot = new CopilotProvider(new CopilotSessionRegistry(copilotSessionsDir()));
  return [new ClaudeProvider(registry), copilot, ...LATEST_IN_DIRECTORY_AGENTS.map((spec) => new LatestInDirectoryProvider(spec))];
}

export function providersById(providers: readonly AgentProvider[]): ReadonlyMap<AgentId, AgentProvider> {
  return new Map(providers.map((provider) => [provider.id, provider]));
}

export type { AgentId, AgentProvider, AgentSession, AgentSessionRecord } from './agentProvider';
export { AGENT_IDS, isAgentId, toSessionRecord } from './agentProvider';
export { TerminalAgentDetector } from './terminalAgentDetector';
