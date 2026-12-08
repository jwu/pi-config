import { describe, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import thkLvExtension, { agentThinkingEvent } from '../extensions/thk-lv.ts';

function load(supported: readonly string[] = ['off', 'minimal', 'low', 'medium', 'high', 'xhigh']) {
  let tool: any;
  let level = 'off';
  const listeners = new Map<string, (payload: unknown) => void>();
  const notices: string[] = [];
  let start: (() => Promise<void>) | undefined;
  const pi = {
    on: (_name: 'session_start', handler: () => Promise<void>) => (start = handler),
    events: { on: (name: string, cb: (payload: unknown) => void) => listeners.set(name, cb) },
    registerTool: (definition: unknown) => (tool = definition),
    getThinkingLevel: () => level,
    // 模拟 Pi 按模型能力钳制等级。
    setThinkingLevel: (next: string) => {
      level = supported.includes(next) ? next : supported[supported.length - 1]!;
    },
  };
  thkLvExtension(pi as never);
  const ctx = { hasUI: true, ui: { notify: (text: string) => notices.push(text) } };
  const call = (params: unknown) => tool.execute('call-1', params, undefined, undefined, ctx);
  return {
    tool,
    notices,
    start: () => start!(),
    emit: (payload: unknown) => listeners.get(agentThinkingEvent)?.(payload),
    get: () => call({ action: 'get' }),
    set: (requested?: string) => call({ action: 'set', level: requested }),
    level: () => level,
  };
}

describe('thk-lv extension', () => {
  test('registers an inactive tool so profiles opt in', () => {
    const { tool } = load();
    expect(tool.name).toBe('thk_lv');
    expect(tool.defaultActive).toBe(false);
  });

  test('gets the current level and the allowed levels', async () => {
    const extension = load();
    expect((await extension.get()).content[0].text).toBe(
      'Thinking level: off. Allowed levels: off, minimal, low, medium, high, xhigh.',
    );
    extension.emit({ name: 'coder', thinking: 'medium', thinkingLevels: ['medium', 'high'] });
    const result = await extension.get();
    expect(result.content[0].text).toBe('Thinking level: off. Allowed levels: medium, high.');
    expect(result.details).toEqual({ current: 'off', allowed: ['medium', 'high'] });
    expect(extension.notices).toEqual([]);
  });

  test('sets the session level and reports the previous and current level', async () => {
    const extension = load();
    const result = await extension.set('high');
    expect(extension.level()).toBe('high');
    expect(result.content[0].text).toBe('Thinking level: off → high');
    expect(result.details).toEqual({ previous: 'off', current: 'high', requested: 'high' });
    expect(extension.notices).toEqual(['Thinking level: off → high']);
  });

  test('reports a level the model clamps', async () => {
    const extension = load(['off', 'low', 'medium', 'high']);
    const result = await extension.set('xhigh');
    expect(result.content[0].text).toBe(
      'Thinking level: off → high (requested xhigh, clamped by the model)',
    );
  });

  test('limits set to the active agent thinkingLevels until the agent is cleared', async () => {
    const extension = load();
    extension.emit({ name: 'coder', thinking: 'medium', thinkingLevels: ['medium', 'high'] });
    await extension.set('high');
    await expect(extension.set('xhigh')).rejects.toThrow(
      'Thinking level "xhigh" is not allowed for agent "coder"',
    );
    expect(extension.level()).toBe('high');

    extension.emit(undefined);
    await extension.set('xhigh');
    expect(extension.level()).toBe('xhigh');
  });

  test.each(['subagent', 'hc_subagent'])(
    'enforces ticket limits in a %s child',
    async (launcher) => {
      const dir = await mkdtemp(join(tmpdir(), 'pi-thk-lv-'));
      const previousArgv = process.argv;
      const previousProfile = process.env.PI_SUBAGENT_PROFILE;
      try {
        process.argv = ['node', 'pi'];
        delete process.env.PI_SUBAGENT_PROFILE;
        if (launcher === 'subagent') {
          const profilePath = join(dir, 'agent-profile.json');
          await writeFile(
            profilePath,
            JSON.stringify({
              name: 'ticket',
              thinking: 'high',
              thinkingLevels: ['high', 'xhigh'],
            }),
          );
          process.env.PI_SUBAGENT_PROFILE = profilePath;
        } else {
          const filePath = join(dir, 'ticket.md');
          const source =
            '---\nname: ticket\ndescription: Ticket agent\nthinkingLevels: high, xhigh\n---\n';
          await writeFile(filePath, source);
          const digest = createHash('sha256').update(source).digest('hex');
          process.argv.push('--hc-agent-profile', JSON.stringify({ filePath, digest, depth: 1 }));
        }

        const extension = load();
        await extension.start();
        extension.emit(undefined);
        expect((await extension.get()).details.allowed).toEqual(['high', 'xhigh']);
        await extension.set('high');
        await expect(extension.set('low')).rejects.toThrow(
          'Thinking level "low" is not allowed for agent "ticket"',
        );
        expect(extension.level()).toBe('high');
        await extension.set('xhigh');
        expect(extension.level()).toBe('xhigh');

        if (launcher === 'hc_subagent') {
          await writeFile(join(dir, 'ticket.md'), 'changed');
          await extension.start();
          await expect(extension.set('low')).rejects.toThrow(
            'The HC agent definition changed after launch',
          );
          expect(extension.level()).toBe('xhigh');

          process.argv[3] = JSON.stringify({ depth: 1 });
          await extension.start();
          await extension.set('low');
          expect(extension.level()).toBe('low');
        }
      } finally {
        process.argv = previousArgv;
        if (previousProfile === undefined) delete process.env.PI_SUBAGENT_PROFILE;
        else process.env.PI_SUBAGENT_PROFILE = previousProfile;
        await rm(dir, { recursive: true, force: true });
      }
    },
  );

  test('rejects set without a level or with an unknown level', async () => {
    await expect(load().set()).rejects.toThrow('thk_lv set requires a level.');
    await expect(load().set('max')).rejects.toThrow('Invalid thinking level "max"');
  });
});
