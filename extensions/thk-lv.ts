import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';
import { selectAgentThinking, type AgentProfile } from '@johnnywu/pi-agent-profiles';

/** custom-agent 在 session_start 时发出；payload 为当前代理的 thinking 配置，未使用代理时为 undefined。 */
export const agentThinkingEvent = 'pi-config:agent-thinking';
export type AgentThinking = Pick<AgentProfile, 'name' | 'thinking' | 'thinkingLevels'>;

const levels = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh'] as const;

const ThkLvParams = {
  type: 'object',
  properties: {
    action: {
      type: 'string',
      enum: ['get', 'set'],
      description: 'get: report the current level and the allowed levels. set: change the level.',
    },
    level: {
      type: 'string',
      enum: levels,
      description: 'Required for set: reasoning level for the following model requests.',
    },
  },
  required: ['action'],
  additionalProperties: false,
} as any;

export default function (pi: ExtensionAPI): void {
  let agent: AgentThinking | undefined;
  pi.events.on(agentThinkingEvent, (payload) => {
    agent = payload as AgentThinking | undefined;
  });

  const allowed = () => agent?.thinkingLevels ?? [...levels];

  pi.registerTool({
    name: 'thk_lv',
    label: 'Thinking Level',
    description:
      'Get or set the reasoning level of this session. A new level applies from the next model request, including later steps of the current turn, and stays until changed again.',
    promptSnippet: 'Get or change this session’s reasoning level with thk_lv({ action, level? })',
    promptGuidelines: [
      'Raise the thinking level with thk_lv only for a step that needs deeper reasoning, and lower it again afterwards; each change can invalidate the prompt cache.',
    ],
    parameters: ThkLvParams,
    defaultActive: false,

    async execute(
      _toolCallId,
      params: { action: 'get' | 'set'; level?: string },
      _signal,
      _onUpdate,
      ctx,
    ) {
      if (params.action === 'get') {
        const current = pi.getThinkingLevel();
        const text = `Thinking level: ${current}. Allowed levels: ${allowed().join(', ')}.`;
        return { content: [{ type: 'text', text }], details: { current, allowed: allowed() } };
      }

      if (!params.level) throw new Error('thk_lv set requires a level.');
      // An agent's thinkingLevels limits the choice; without a profile any level is accepted.
      const requested = selectAgentThinking(
        agent ?? { name: 'session', thinking: 'off' },
        params.level,
      )!;
      const previous = pi.getThinkingLevel();
      pi.setThinkingLevel(requested);
      const current = pi.getThinkingLevel();
      const clamped =
        current !== requested ? ` (requested ${requested}, clamped by the model)` : '';
      const text = `Thinking level: ${previous} → ${current}${clamped}`;
      if (ctx.hasUI) ctx.ui.notify(text, 'info');
      return { content: [{ type: 'text', text }], details: { previous, current, requested } };
    },
  });
}
