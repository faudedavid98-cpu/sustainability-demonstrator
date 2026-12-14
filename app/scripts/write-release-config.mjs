// Writes app/src-tauri/tauri.release.conf.json for the release build in GitHub Actions.
// Merged over tauri.conf.json via `tauri build --config`. Turns on the self-updater.
//
// Usage: node app/scripts/write-release-config.mjs <version> <releases-repo>
// The public key comes from the environment variable TAURI_UPDATER_PUBKEY.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [version, releasesRepo] = process.argv.slice(2);
const pubkey = process.env.TAURI_UPDATER_PUBKEY?.trim();

if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) throw new Error(`invalid version: ${version}`);
if (!/^[\w.-]+\/[\w.-]+$/.test(releasesRepo ?? '')) throw new Error(`invalid releases repo: ${releasesRepo}`);
if (!pubkey) throw new Error('TAURI_UPDATER_PUBKEY is missing');

const releaseConfig = {
  version,
  bundle: { createUpdaterArtifacts: true },
  plugins: {
    updater: {
      pubkey,
      endpoints: [`https://github.com/${releasesRepo}/releases/latest/download/latest.json`],
      // passive: small progress window, no clicks needed, app restarts afterwards
      windows: { installMode: 'passive' },
    },
  },
  app: {
    security: {
      capabilities: [
        'default',
        {
          identifier: 'updater',
          description: 'Check for and install updates, restart afterwards (release builds only).',
          windows: ['main'],
          permissions: ['updater:default', 'process:allow-restart'],
        },
      ],
    },
  },
};

const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'src-tauri', 'tauri.release.conf.json');
writeFileSync(target, `${JSON.stringify(releaseConfig, null, 2)}\n`);
console.log(`wrote ${target} (version ${version})`);
