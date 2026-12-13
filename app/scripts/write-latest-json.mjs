// Writes latest.json, the file the self-updater reads from the public release repository.
// Usage: node app/scripts/write-latest-json.mjs <version> <releases-repo> <installer.exe> <output.json>
// Expects the signature next to the installer (<installer.exe>.sig, made by `tauri build`).
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';

const [version, releasesRepo, installer, output] = process.argv.slice(2);
if (!version || !releasesRepo || !installer || !output) throw new Error('usage: <version> <releases-repo> <installer> <output>');

const latest = {
  version,
  notes: `Version ${version}`,
  pub_date: new Date().toISOString(),
  platforms: {
    'windows-x86_64': {
      signature: readFileSync(`${installer}.sig`, 'utf8').trim(),
      url: `https://github.com/${releasesRepo}/releases/download/v${version}/${basename(installer)}`,
    },
  },
};
writeFileSync(output, `${JSON.stringify(latest, null, 2)}\n`);
console.log(`wrote ${output}`);
