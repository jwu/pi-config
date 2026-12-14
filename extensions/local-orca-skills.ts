import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { ExtensionAPI } from '@earendil-works/pi-coding-agent';

// settings.json excludes these files from automatic discovery. Keep using
// Orca's originals so updates take effect on startup and /reload.
export default function (pi: ExtensionAPI) {
  if (!process.env.ORCA_STRUCTURED_SESSION && !process.env.ORCA_TERMINAL_HANDLE) return;
  if (process.argv.includes('--no-skills') || process.argv.includes('-ns')) return;

  pi.on('resources_discover', () => ({
    skillPaths: ['orca-cli', 'orca-computer-use', 'orchestration']
      .map((name) => join(homedir(), '.agents', 'skills', name, 'SKILL.md'))
      .filter((path) => existsSync(path)),
  }));
}
