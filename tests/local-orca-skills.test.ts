import { expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Run in Pi's Node runtime with an isolated home, even when Bun caches homedir().
test('Orca discovery respects the session, installed skills and CLI opt-outs', () => {
  const home = mkdtempSync(join(tmpdir(), 'pi orca '));
  const discover = (session: Record<string, string>, ...args: string[]) => {
    const probe = `
      import init from './extensions/local-orca-skills.ts';
      let paths = [];
      init({ on(event, handler) {
        if (event === 'resources_discover') paths = handler().skillPaths;
      } });
      console.log(JSON.stringify(paths));
    `;
    const result = execFileSync('node', ['--input-type=module', '-e', probe, '--', 'pi', ...args], {
      cwd: join(import.meta.dir, '..'),
      env: {
        ...process.env,
        HOME: home,
        USERPROFILE: home,
        ORCA_STRUCTURED_SESSION: '',
        ORCA_TERMINAL_HANDLE: '',
        ...session,
      },
      encoding: 'utf8',
    });
    return JSON.parse(result);
  };

  try {
    const session = { ORCA_STRUCTURED_SESSION: '1' };
    expect(discover(session)).toEqual([]);
    const paths = ['orca-cli', 'orca-computer-use', 'orchestration', 'other'].map((name) => {
      const dir = join(home, '.agents', 'skills', name);
      mkdirSync(dir, { recursive: true });
      const path = join(dir, 'SKILL.md');
      writeFileSync(path, '');
      return path;
    });
    expect(discover({})).toEqual([]);
    expect(discover(session)).toEqual(paths.slice(0, 3));
    expect(discover({ ORCA_TERMINAL_HANDLE: 'test' })).toEqual(paths.slice(0, 3));
    expect(discover(session, '-ns')).toEqual([]);
    expect(discover(session, '--no-skills')).toEqual([]);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
