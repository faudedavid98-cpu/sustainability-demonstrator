// Checks the finished 3D model (made in Blender) against the template (AP7).
//
//   assets/3d/plant.glb           finished model, exported from Blender
//   assets/3d/plant.template.glb  template from build-plant.mjs (the contract)
//   assets/3d/plant.manifest.json anchors and routes the app looks up by name
//
// Checks: every named group of the template exists exactly once in plant.glb,
// with the same extras, the same world position and the same named parent;
// every name in the manifest exists; route UVs still run 0..length;
// performance budget (triangles, draw calls, file size).
//
// Run: npm run scene:check   (also writes the measured stats into the manifest)

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const paths = {
  model: resolve(root, 'assets/3d/plant.glb'),
  template: resolve(root, 'assets/3d/plant.template.glb'),
  manifest: resolve(root, 'assets/3d/plant.manifest.json'),
};
export const BUDGET = { triangles: 300_000, drawCalls: 150, bytes: 5 * 1024 * 1024 };

/** True if the file is a Git LFS pointer (LFS content not checked out). */
export function isLfsPointer(path) {
  return readFileSync(path).subarray(0, 40).toString('latin1').startsWith('version https://git-lfs');
}

function namedNodes(doc) {
  const map = new Map();
  const dups = [];
  for (const n of doc.getRoot().listNodes()) {
    const name = n.getName();
    if (!name) continue;
    if (map.has(name)) dups.push(name);
    else map.set(name, n);
  }
  return { map, dups };
}

function namedParent(node) {
  for (let p = node.getParentNode(); p; p = p.getParentNode()) if (p.getName()) return p.getName();
  return '(root)';
}

export function measure(doc, bytes) {
  let triangles = 0;
  let drawCalls = 0;
  let instances = 0;
  for (const n of doc.getRoot().listNodes()) {
    const mesh = n.getMesh();
    if (!mesh) continue;
    const inst = n.getExtension('EXT_mesh_gpu_instancing');
    const count = inst ? inst.getAttribute('TRANSLATION').getCount() : 1;
    instances += count;
    for (const p of mesh.listPrimitives()) {
      drawCalls += 1;
      const ix = p.getIndices();
      triangles += ((ix ? ix.getCount() : p.getAttribute('POSITION').getCount()) / 3) * count;
    }
  }
  return { triangles: Math.round(triangles), drawCalls, instances, bytes };
}

export async function checkPlant() {
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const template = await io.read(paths.template);
  const model = await io.read(paths.model);
  const manifest = JSON.parse(readFileSync(paths.manifest, 'utf8'));
  const errors = [];

  const T = namedNodes(template).map;
  const { map: M, dups } = namedNodes(model);
  for (const d of dups) if (T.has(d)) errors.push(`name used twice: ${d}`);

  for (const [name, t] of T) {
    const m = M.get(name);
    if (!m) {
      errors.push(`missing: ${name}`);
      continue;
    }
    if (JSON.stringify(t.getExtras()) !== JSON.stringify(m.getExtras())) {
      errors.push(`extras changed: ${name} ${JSON.stringify(t.getExtras())} -> ${JSON.stringify(m.getExtras())}`);
    }
    const a = t.getWorldTranslation();
    const b = m.getWorldTranslation();
    if (a.some((v, i) => Math.abs(v - b[i]) > 1e-3)) errors.push(`moved: ${name} [${a}] -> [${b}]`);
    if (namedParent(t) !== namedParent(m)) errors.push(`parent changed: ${name} ${namedParent(t)} -> ${namedParent(m)}`);
  }

  const manifestNames = [...Object.keys(manifest.anchors), ...Object.keys(manifest.routes)];
  for (const name of manifestNames) if (!M.has(name)) errors.push(`manifest name not in model: ${name}`);

  for (const [name, route] of Object.entries(manifest.routes)) {
    let maxU = 0;
    M.get(name)?.traverse((n) => {
      for (const p of n.getMesh()?.listPrimitives() ?? []) {
        const uv = p.getAttribute('TEXCOORD_0');
        if (uv) for (let i = 0; i < uv.getCount(); i++) maxU = Math.max(maxU, uv.getElement(i, [])[0]);
      }
    });
    if (Math.abs(maxU - route.length) > 0.05) errors.push(`route uv: ${name} runs to ${maxU.toFixed(2)}, expected ${route.length}`);
  }

  const stats = measure(model, readFileSync(paths.model).length);
  for (const key of Object.keys(BUDGET)) {
    if (stats[key] >= BUDGET[key]) errors.push(`over budget: ${key} ${stats[key]} (limit ${BUDGET[key]})`);
  }
  return { errors, stats, manifest };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (isLfsPointer(paths.model)) {
    console.error('plant.glb is a Git LFS pointer. Run: git lfs pull');
    process.exit(1);
  }
  const { errors, stats, manifest } = await checkPlant();
  for (const e of errors) console.error(`ERROR ${e}`);
  console.log(`plant.glb: ${(stats.bytes / 1024).toFixed(0)} KB, ${stats.triangles} triangles, ${stats.drawCalls} draw calls, ${stats.instances} object instances`);
  if (errors.length) process.exit(1);
  manifest.stats = stats;
  writeFileSync(paths.manifest, JSON.stringify(manifest, null, 2) + '\n');
  console.log('ok, stats written to plant.manifest.json');
}
