import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getAgentDir, type ExtensionAPI } from '@earendil-works/pi-coding-agent';

export default async function (pi: ExtensionAPI) {
  if (!process.env.ORCA_STRUCTURED_SESSION && !process.env.ORCA_TERMINAL_HANDLE) return;

  // Until dotfiles syncs the exclusions, Pi still loads the originals itself.
  const dir = getAgentDir();
  const settings = join(dir, 'settings.json');
  if (!existsSync(settings)) return;
  const { extensions } = JSON.parse(readFileSync(settings, 'utf8'));
  if (!Array.isArray(extensions)) return;

  for (const file of ['orca-agent-status.ts', 'orca-prefill.ts', 'orca-titlebar-spinner.ts']) {
    if (!extensions.includes(`-~/.pi/agent/extensions/${file}`)) continue;
    const path = join(dir, 'extensions', file);
    if (!existsSync(path)) continue;
    try {
      // Pi's jiti loader handles TypeScript and CommonJS helpers on reload.
      const { default: init } = await import(path);
      await init(pi);
    } catch (error) {
      console.error(`Failed to load ${path}`, error);
    }
  }
}
