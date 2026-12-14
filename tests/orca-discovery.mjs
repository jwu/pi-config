import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync, copyFileSync, symlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createServer } from 'node:http';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

// Invoke with Node. Optional arguments point to Pi's dist/index.js and Orca's originals.
const [sdk, originals] = process.argv.slice(2).map((resolvePath) => resolve(resolvePath));
const source = resolve(import.meta.dirname, '../extensions');
const home = mkdtempSync(join(tmpdir(), 'pi Orca '));
const agentDir = join(home, '.pi/agent');
const dir = join(agentDir, 'extensions');
const files = ['orca-agent-status.ts', 'orca-prefill.ts', 'orca-titlebar-spinner.ts'];
const rules = files.map((file) => `-~/.pi/agent/extensions/${file}`);
const skills = ['orca-cli', 'orca-computer-use', 'orchestration'];
const posts = [];
const server = createServer(async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  posts.push(JSON.parse(body).payload.hook_event_name);
  res.end('{}');
});
try {
  for (const key of Object.keys(process.env))
    if (/^(ORCA_|PI_|HERDR|HC_)/.test(key)) delete process.env[key];
  Object.assign(process.env, { HOME: home, USERPROFILE: home, PI_CODING_AGENT_DIR: agentDir });
  process.chdir(home);
  const { DefaultResourceLoader } = await import(
    sdk ? pathToFileURL(sdk).href : '@earendil-works/pi-coding-agent'
  );
  mkdirSync(dir, { recursive: true });
  const pkg = join(home, 'pi-config');
  mkdirSync(join(pkg, 'extensions'), { recursive: true });
  copyFileSync(join(source, '../package.json'), join(pkg, 'package.json'));
  for (const file of ['local-orca-extensions.ts', 'local-orca-skills.ts'])
    symlinkSync(join(source, file), join(pkg, 'extensions', file));
  for (const name of skills) {
    const path = join(home, '.agents/skills', name);
    mkdirSync(path, { recursive: true });
    writeFileSync(join(path, 'SKILL.md'), `---\nname: ${name}\ndescription: Test\n---\nTest`);
  }
  const configure = (extensions) =>
    writeFileSync(
      join(agentDir, 'settings.json'),
      JSON.stringify({
        extensions,
        packages: [pkg],
        skills: skills.map((name) => `-~/.agents/skills/${name}/SKILL.md`),
      }),
    );
  let loader;
  async function reload(orca) {
    await loader.reload();
    const { extensions, errors, runtime } = loader.getExtensions();
    runtime.getSessionName = () => 'isolated';
    assert.deepEqual(errors, []);
    assert(!extensions.some((e) => files.some((file) => e.path.endsWith('/' + file))));
    assert.deepEqual(
      loader
        .getSkills()
        .skills.map((s) => s.name)
        .filter((n) => skills.includes(n)),
      [],
    );
    const handlers = (name) =>
      extensions
        .filter((e) => e.path.includes('local-orca-'))
        .flatMap((e) => e.handlers.get(name) ?? []);
    const paths = handlers('resources_discover').flatMap((fn) => fn().skillPaths);
    assert.equal(paths.length, orca ? 3 : 0);
    return handlers;
  }
  const fixture = (version) =>
    files.forEach((file) =>
      writeFileSync(
        join(dir, file),
        `globalThis.imported.push('${file}'); export default function(pi) { pi.on('session_start', () => '${version}') }`,
      ),
    );
  globalThis.imported = [];
  fixture('first');
  configure([]);
  process.env.ORCA_TERMINAL_HANDLE = 'test';
  loader = new DefaultResourceLoader({ cwd: home, agentDir });
  await loader.reload();
  assert.deepEqual(loader.getExtensions().errors, []);
  assert.deepEqual(globalThis.imported.sort(), files);
  delete process.env.ORCA_TERMINAL_HANDLE;
  globalThis.imported = [];
  configure(rules);
  loader = new DefaultResourceLoader({ cwd: home, agentDir });
  await reload(false);
  Object.assign(process.env, { HC_TERMINAL_ID: 'test', ORCA_PANE_KEY: 'fixture' });
  await reload(false);
  assert.deepEqual(globalThis.imported, []);
  delete process.env.HC_TERMINAL_ID;
  process.env.ORCA_STRUCTURED_SESSION = '1';
  assert.deepEqual(
    (await reload(true))('session_start').map((fn) => fn()),
    Array(3).fill('first'),
  );
  delete process.env.ORCA_STRUCTURED_SESSION;
  process.env.ORCA_TERMINAL_HANDLE = 'test';
  fixture('changed');
  assert.deepEqual(
    (await reload(true))('session_start').map((fn) => fn()),
    Array(3).fill('changed'),
  );
  assert.deepEqual(globalThis.imported, [...files, ...files]);
  for (const file of files) rmSync(join(dir, file));
  assert.equal((await reload(true))('session_start').length, 0);
  if (originals) {
    for (const file of files) copyFileSync(join(originals, file), join(dir, file));
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    Object.assign(process.env, {
      ORCA_PI_PREFILL: 'sample',
      ORCA_AGENT_HOOK_ENDPOINT: join(home, 'hook.env'),
    });
    writeFileSync(
      process.env.ORCA_AGENT_HOOK_ENDPOINT,
      `ORCA_AGENT_HOOK_PORT=${server.address().port}\nORCA_AGENT_HOOK_TOKEN=fixture\n`,
    );
    const titles = [],
      editor = [];
    const ctx = {
      hasUI: true,
      ui: { setTitle: (t) => titles.push(t), setEditorText: (t) => editor.push(t) },
      isIdle: () => true,
    };
    for (const reason of ['startup', 'reload']) {
      const handlers = await reload(true);
      const emit = async (type) => {
        for (const fn of handlers(type)) await fn({ type, reason, messages: [] }, ctx);
      };
      const before = titles.length;
      await emit('session_start');
      await emit('agent_start');
      await wait(150);
      await emit('agent_end');
      await emit('agent_settled');
      await wait(350);
      await emit('session_shutdown');
      assert(titles.slice(before).some((title) => /^[⠁-⣿] π - isolated/.test(title)));
      assert.deepEqual(editor, ['sample']);
    }
    assert.equal(posts.filter((p) => p === 'agent_start').length, 2);
    assert.equal(posts.filter((p) => p === 'agent_end').length, 2);
    console.log({ posts, editor, titles: titles.length });
  }
  console.log('Orca discovery and reload passed');
} finally {
  server.close();
  process.chdir(tmpdir());
  rmSync(home, { recursive: true, force: true });
}
