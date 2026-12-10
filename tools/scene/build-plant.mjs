// Builds the template of the 3D model of "Musterwerk Metall GmbH" (AP7).
//
// Output:
//   assets/3d/plant.template.glb   template for Blender: layout, all named
//                                  groups with their extras, uncompressed.
//                                  Shared meshes import as linked duplicates.
//   assets/3d/plant.manifest.json  label anchors, camera focus points, routes,
//                                  attract-mode stations (read by the app)
//
// The finished model assets/3d/plant.glb is always made in Blender from this
// template and is never written here (decision "Bauweg 3D-Werk").
// After a Blender export run `npm run scene:check`: it compares plant.glb
// with the template and writes the measured stats into the manifest.
//
// Run: npm run scene:template
//
// Everything here is generated from code and carries no third-party licence. Units: 1 unit = 10 m. x = east, z = south (towards
// the viewer), y = up. Node names of emission sources match `scene` in
// db/demo/plant.mjs (AP6) so the app can map data to 3D objects.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup } from '@gltf-transform/functions';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const OUT_DIR = resolve(root, 'assets/3d');
const DEG = Math.PI / 180;

// ---------------------------------------------------------------------------
// Palette (aligned with docs/ux/design-tokens.json, placeholder design)
// ---------------------------------------------------------------------------
const PALETTE = {
  ground: { color: '#22302b', roughness: 1 },
  plot: { color: '#3d544a', roughness: 1 },
  lawn: { color: '#46684f', roughness: 1 },
  asphalt: { color: '#4a5653', roughness: 0.95 },
  marking: { color: '#c9d6cf', roughness: 0.9 },
  hall: { color: '#8fb3a4', roughness: 0.85 },
  hallDark: { color: '#5f7d71', roughness: 0.85 },
  roof: { color: '#a4c2b5', roughness: 0.9 },
  office: { color: '#c3d4cc', roughness: 0.8 },
  glass: { color: '#35535e', roughness: 0.25, metalness: 0.4 },
  warehouse: { color: '#cfdad4', roughness: 0.85 },
  door: { color: '#6b7c76', roughness: 0.8 },
  metal: { color: '#7d8c87', roughness: 0.5, metalness: 0.5 },
  chimney: { color: '#4e5d58', roughness: 0.8 },
  furnaceGlow: { color: '#ffb070', emissive: '#ff7a2a', emissiveStrength: 2.5 },
  pv: { color: '#3a6ea8', roughness: 0.35, metalness: 0.1 },
  pvFrame: { color: '#b8c4c0', roughness: 0.6, metalness: 0.6 },
  charger: { color: '#5fd39a', emissive: '#1f8a57', emissiveStrength: 1 },
  heatPump: { color: '#e6ece9', roughness: 0.6 },
  machine: { color: '#d7e0dc', roughness: 0.6 },
  machineAccent: { color: '#5fd39a', roughness: 0.6 },
  duct: { color: '#9aa8a3', roughness: 0.5, metalness: 0.6 },
  truckCab: { color: '#e6ece9', roughness: 0.6 },
  trailer: { color: '#aebdb6', roughness: 0.7 },
  tyre: { color: '#151b19', roughness: 0.9 },
  carA: { color: '#dfe6e2', roughness: 0.4, metalness: 0.2 },
  carB: { color: '#556661', roughness: 0.4, metalness: 0.2 },
  carC: { color: '#8aa6c1', roughness: 0.4, metalness: 0.2 },
  carD: { color: '#b86f55', roughness: 0.4, metalness: 0.2 },
  tree: { color: '#4f8a6b', roughness: 1 },
  trunk: { color: '#4b3d33', roughness: 1 },
  container: { color: '#7f9a8f', roughness: 0.7 },
  skip: { color: '#a98a4a', roughness: 0.8 },
  pylon: { color: '#9aa8a3', roughness: 0.5, metalness: 0.6 },
  transformer: { color: '#6f7f7a', roughness: 0.6, metalness: 0.3 },
  satBase: { color: '#2e3d37', roughness: 1 },
  satBuilding: { color: '#9aa9a3', roughness: 0.85 },
  satDark: { color: '#6c7b75', roughness: 0.85 },
  satGlow: { color: '#d7c6ff', emissive: '#b89af7', emissiveStrength: 1.5 },
  house: { color: '#c7b8a5', roughness: 0.9 },
  houseRoof: { color: '#8a5a48', roughness: 0.9 },
  route: { color: '#b89af7', emissive: '#b89af7', emissiveStrength: 0.8, doubleSided: true },
};

// ---------------------------------------------------------------------------
// glTF document helpers
// ---------------------------------------------------------------------------
const doc = new Document();
const buffer = doc.createBuffer();
const scene = doc.createScene('plant');

const materials = {};
function mat(key) {
  if (materials[key]) return materials[key];
  const p = PALETTE[key];
  const c = new THREE.Color(p.color).convertSRGBToLinear();
  const m = doc
    .createMaterial(key)
    .setBaseColorFactor([c.r, c.g, c.b, 1])
    .setRoughnessFactor(p.roughness ?? 0.8)
    .setMetallicFactor(p.metalness ?? 0);
  if (p.emissive) {
    const e = new THREE.Color(p.emissive).convertSRGBToLinear();
    const s = Math.min(1, p.emissiveStrength ?? 1);
    m.setEmissiveFactor([e.r * s, e.g * s, e.b * s]);
  }
  if (p.doubleSided) m.setDoubleSided(true);
  materials[key] = m;
  return m;
}

// Geometry cache: identical (geometry, material) pairs share one glTF mesh,
// which lets instance() turn repeats into EXT_mesh_gpu_instancing.
const meshCache = new Map();
function meshFor(cacheKey, geometryFactory, materialKey) {
  const key = `${cacheKey}|${materialKey}`;
  if (meshCache.has(key)) return meshCache.get(key);
  const base = geometryFactory();
  const g = base.index ? base.toNonIndexed() : base;
  g.computeVertexNormals();
  const pos = g.getAttribute('position').array;
  const nrm = g.getAttribute('normal').array;
  const prim = doc
    .createPrimitive()
    .setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(new Float32Array(pos)).setBuffer(buffer))
    .setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(new Float32Array(nrm)).setBuffer(buffer))
    .setMaterial(mat(materialKey));
  const uv = g.getAttribute('uv');
  if (uv && cacheKey.startsWith('route')) {
    prim.setAttribute('TEXCOORD_0', doc.createAccessor().setType('VEC2').setArray(new Float32Array(uv.array)).setBuffer(buffer));
  }
  const mesh = doc.createMesh().addPrimitive(prim);
  meshCache.set(key, mesh);
  return mesh;
}

function group(name, parent, { position = [0, 0, 0], rotationY = 0, extras } = {}) {
  const n = doc.createNode(name ?? '').setTranslation(position);
  if (rotationY) n.setRotation(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotationY).toArray());
  if (extras) n.setExtras(extras);
  (parent ?? scene).addChild(n);
  return n;
}

function place(parent, mesh, position, { rotation = [0, 0, 0], scale = [1, 1, 1] } = {}) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation));
  const n = doc.createNode().setMesh(mesh).setTranslation(position).setRotation(q.toArray()).setScale(scale);
  parent.addChild(n);
  return n;
}

// Primitive shapes. Boxes sit on y = 0 (position = base centre).
function box(parent, material, [w, h, d], [x, y, z], opts) {
  const mesh = meshFor('box', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), material);
  return place(parent, mesh, [x, y, z], { ...opts, scale: [w, h, d] });
}
function cyl(parent, material, [rTop, rBottom, h], [x, y, z], segments = 20, opts) {
  const key = `cyl${rTop / rBottom}:${segments}`;
  const mesh = meshFor(key, () => new THREE.CylinderGeometry(rTop / rBottom, 1, 1, segments).translate(0, 0.5, 0), material);
  return place(parent, mesh, [x, y, z], { ...opts, scale: [rBottom, h, rBottom] });
}
function cone(parent, material, [r, h], [x, y, z], segments = 8) {
  const mesh = meshFor(`cone${segments}`, () => new THREE.ConeGeometry(1, 1, segments).translate(0, 0.5, 0), material);
  return place(parent, mesh, [x, y, z], { scale: [r, h, r] });
}
function gable(parent, material, [w, h, d], [x, y, z]) {
  // triangular prism roof, ridge along x
  const mesh = meshFor('gable', () => {
    const s = new THREE.Shape([new THREE.Vector2(-0.5, 0), new THREE.Vector2(0.5, 0), new THREE.Vector2(0, 1)]);
    return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).translate(0, 0, -0.5).rotateY(Math.PI / 2);
  }, material);
  return place(parent, mesh, [x, y, z], { scale: [w, h, d] });
}

// Building with open interior: four wall slabs, floor, and a roof in its own
// node (`roofName`) so the app can fade the roof and show the interior.
function shell(parent, wallMat, roofMat, roofName, [w, h, d], [x, z], { t = 0.1, gableHeight = 0 } = {}) {
  box(parent, wallMat, [w, h, t], [x, 0, z + d / 2 - t / 2]);
  box(parent, wallMat, [w, h, t], [x, 0, z - d / 2 + t / 2]);
  box(parent, wallMat, [t, h, d - 2 * t], [x - w / 2 + t / 2, 0, z]);
  box(parent, wallMat, [t, h, d - 2 * t], [x + w / 2 - t / 2, 0, z]);
  box(parent, 'asphalt', [w - 2 * t, 0.02, d - 2 * t], [x, 0.01, z]);
  const roofNode = group(roofName, parent);
  if (gableHeight) gable(roofNode, roofMat, [w + 0.1, gableHeight, d + 0.1], [x, h, z]);
  else box(roofNode, roofMat, [w + 0.1, 0.08, d + 0.1], [x, h, z]);
  return roofNode;
}

// Roof clearance check: PV panels must not overlap roof equipment.
// Items are axis-aligned footprints [x0, x1, z0, z1] in world units.
const roofItems = { pv: [], equipment: [] };
function roofItem(kind, x, z, w, d) {
  roofItems[kind].push([x - w / 2, x + w / 2, z - d / 2, z + d / 2]);
}
function checkRoofClearance(margin = 0.1) {
  const hits = [];
  for (const a of roofItems.pv) {
    for (const b of roofItems.equipment) {
      if (a[0] < b[1] + margin && b[0] < a[1] + margin && a[2] < b[3] + margin && b[2] < a[3] + margin) hits.push([a, b]);
    }
  }
  if (hits.length) throw new Error(`roof clearance: ${hits.length} PV panels overlap roof equipment, e.g. ${JSON.stringify(hits[0])}`);
}

// Manifest data collected while building
const anchors = {};
const routes = {};
function anchor(id, label, focus) {
  anchors[id] = { label, focus };
}

// ---------------------------------------------------------------------------
// Ground and site
// ---------------------------------------------------------------------------
const site = group('site');
cyl(site, 'ground', [70, 70, 0.1], [0, -0.12, 0], 64);
box(site, 'plot', [30, 0.06, 20], [0, -0.04, 0]);
// roads: main access from the south gate, ring road around the hall
box(site, 'asphalt', [1.4, 0.02, 7], [1.2, 0.02, 6.5]);
box(site, 'asphalt', [27, 0.02, 1.2], [0, 0.02, 2.9]);
box(site, 'asphalt', [1.2, 0.02, 12], [-12.6, 0.02, -3]);
box(site, 'asphalt', [25, 0.02, 1.2], [0, 0.02, -8.6]);
box(site, 'asphalt', [1.2, 0.02, 12], [12.6, 0.02, -3]);
// lawn strips
box(site, 'lawn', [6, 0.03, 4.4], [-9.5, 0.0, 6.2]);
box(site, 'lawn', [3.2, 0.03, 4.4], [12.8, 0.0, 6.2]);

// trees along the plot border (instanced)
const trees = group('trees', site);
const treeSpots = [];
for (let i = 0; i < 14; i++) treeSpots.push([-14.2 + i * 2.2, 9.3]);
for (let i = 0; i < 8; i++) treeSpots.push([-14.4, -8 + i * 2.2], [14.4, -8 + i * 2.2]);
for (let i = 0; i < 12; i++) treeSpots.push([-12.5 + i * 2.3, -9.6]);
treeSpots.forEach(([x, z], i) => {
  const s = 0.8 + ((i * 37) % 10) / 25;
  cyl(trees, 'trunk', [0.08, 0.08, 0.3 * s], [x, 0, z], 6);
  cone(trees, 'tree', [0.45 * s, 1.3 * s], [x, 0.25 * s, z], 7);
});

// ---------------------------------------------------------------------------
// Main hall: machining and assembly (org hall_machining)
// The roof is its own node so the app can fade it out and show the interior.
// ---------------------------------------------------------------------------
const HALL = { x: -2.5, z: -2.5, w: 13, d: 8, h: 1.3 };
const hall = group('hall_machining', null, { extras: { org: 'hall_machining' } });
const hallShell = group('hall_shell', hall);
// walls as four slabs (open interior)
const t = 0.12;
box(hallShell, 'hall', [HALL.w, HALL.h, t], [HALL.x, 0, HALL.z + HALL.d / 2]);
box(hallShell, 'hall', [HALL.w, HALL.h, t], [HALL.x, 0, HALL.z - HALL.d / 2]);
box(hallShell, 'hallDark', [t, HALL.h, HALL.d], [HALL.x - HALL.w / 2, 0, HALL.z]);
box(hallShell, 'hallDark', [t, HALL.h, HALL.d], [HALL.x + HALL.w / 2, 0, HALL.z]);
// window band and gates on the south facade
box(hallShell, 'glass', [HALL.w - 1, 0.18, 0.02], [HALL.x, 0.9, HALL.z + HALL.d / 2 + 0.07]);
for (let i = 0; i < 3; i++) box(hallShell, 'door', [0.8, 0.6, 0.02], [HALL.x - 4 + i * 4, 0, HALL.z + HALL.d / 2 + 0.07]);
// hall floor
box(hallShell, 'asphalt', [HALL.w - 0.2, 0.02, HALL.d - 0.2], [HALL.x, 0.01, HALL.z]);

// interior: CNC lines (Scope 2, machining)
const cnc = group('cnc_line', hall, { extras: { source: 'machining', scope: 2 } });
for (let row = 0; row < 3; row++) {
  for (let i = 0; i < 8; i++) {
    const x = HALL.x - 5 + i * 1.3;
    const z = HALL.z - 2.2 + row * 1.8;
    box(cnc, 'machine', [0.8, 0.45, 0.5], [x, 0, z]);
    box(cnc, 'machineAccent', [0.25, 0.12, 0.04], [x - 0.15, 0.25, z + 0.27]);
  }
}
anchor('cnc_line', [HALL.x, 1.6, HALL.z - 0.4], { position: [HALL.x + 2, 7, HALL.z + 9], target: [HALL.x, 0.3, HALL.z] });

// compressors (Scope 2, compressed air) in the north-east corner of the hall
const compressors = group('compressors', hall, { extras: { source: 'compressed_air', scope: 2 } });
for (let i = 0; i < 3; i++) {
  box(compressors, 'metal', [0.5, 0.5, 0.6], [HALL.x + 5.6, 0, HALL.z - 3.3 + i * 0.75]);
}
cyl(compressors, 'duct', [0.18, 0.18, 0.8], [HALL.x + 4.9, 0, HALL.z - 3.3], 14);
anchor('compressors', [HALL.x + 5.6, 1.6, HALL.z - 2.6], { position: [HALL.x + 9, 5, HALL.z + 3], target: [HALL.x + 5.6, 0.3, HALL.z - 2.6] });

// extraction ducts (Scope 2) along the ceiling, exiting through the roof
const extraction = group('extraction', hall, { extras: { source: 'extraction', scope: 2 } });
box(extraction, 'duct', [10.5, 0.16, 0.16], [HALL.x - 0.4, 1.05, HALL.z - 1.3]);
box(extraction, 'duct', [10.5, 0.16, 0.16], [HALL.x - 0.4, 1.05, HALL.z + 0.5]);
// roof outlets in the technical zone at the east end of the roof (no PV there)
for (const z of [HALL.z - 1.3, HALL.z + 0.5]) {
  cyl(extraction, 'duct', [0.14, 0.14, 1.0], [HALL.x + 4.4, 1.05, z], 12);
  roofItem('equipment', HALL.x + 4.4, z, 0.4, 0.4);
}
anchor('extraction', [HALL.x + 4.4, 2.4, HALL.z - 0.4], { position: [HALL.x + 7, 6, HALL.z + 7], target: [HALL.x + 3.5, 0.8, HALL.z - 0.4] });

// roof (fadeable) with sawtooth skylights
const roof = group('hall_roof', hall);
box(roof, 'roof', [HALL.w + 0.1, 0.08, HALL.d + 0.1], [HALL.x, HALL.h, HALL.z]);
box(roof, 'hallDark', [HALL.w + 0.2, 0.12, 0.12], [HALL.x, HALL.h, HALL.z + HALL.d / 2]);

// rooftop PV (generator), instanced panels, tilted towards south
const pv = group('roof_pv', roof, { extras: { source: 'pv_roof', role: 'generator' } });
// Layout: west part of the roof, 11 columns x 7 rows in two fields with a
// maintenance aisle between rows 3 and 4; the east end (x > HALL.x + 3.3)
// is the technical zone for extraction outlets and AC units.
const pvRows = 7;
const pvCols = 11;
for (let r = 0; r < pvRows; r++) {
  for (let c = 0; c < pvCols; c++) {
    const x = HALL.x - HALL.w / 2 + 0.75 + c * 0.83;
    const z = HALL.z - HALL.d / 2 + 0.8 + r * 0.92 + (r >= 3 ? 0.5 : 0);
    box(pv, 'pv', [0.78, 0.03, 0.62], [x, HALL.h + 0.14, z], { rotation: [-15 * DEG, 0, 0] });
    roofItem('pv', x, z, 0.78, 0.62);
  }
}
anchor('roof_pv', [HALL.x - 2, HALL.h + 1.2, HALL.z], { position: [HALL.x + 3, 9, HALL.z + 8], target: [HALL.x, HALL.h, HALL.z] });

// AC units (Scope 1 fugitive) on the office roof and hall roof edge
const ac = group('ac_units', null, { extras: { source: 'air_conditioning', scope: 1 } });

// ---------------------------------------------------------------------------
// Hardening shop with furnace and chimney (largest Scope 1 source)
// ---------------------------------------------------------------------------
const hardening = group('hall_hardening', null, { extras: { org: 'hall_hardening' } });
const HS = { x: -11, z: -2.5 };
shell(hardening, 'hallDark', 'roof', 'hardening_roof', [2.6, 1.6, 4.2], [HS.x, HS.z]);
const furnace = group('hardening_furnace', hardening, { extras: { source: 'hardening_furnace', scope: 1 } });
cyl(furnace, 'chimney', [0.22, 0.3, 4.8], [HS.x - 0.6, 0, HS.z - 1.4], 20);
cyl(furnace, 'metal', [0.32, 0.32, 0.12], [HS.x - 0.6, 4.6, HS.z - 1.4], 20);
// glowing furnace mouth on the facade facing the yard
box(furnace, 'furnaceGlow', [1.4, 0.5, 0.02], [HS.x + 0.2, 0.25, HS.z + 2.11]);
box(furnace, 'metal', [0.6, 0.9, 1.2], [HS.x + 1.6, 0, HS.z - 1.1]); // burner unit
anchor('hardening_furnace', [HS.x - 0.6, 5.4, HS.z - 1.4], { position: [HS.x + 6, 5, HS.z + 7], target: [HS.x, 1, HS.z] });

// gas station (grouping node for natural gas): pressure regulator next to the hardening shop
const gasStation = group('gas_station', null, { extras: { source: 'gas_supply', scope: 1 } });
box(gasStation, 'metal', [0.7, 0.5, 0.5], [-11, 0, 1.4]);
cyl(gasStation, 'charger', [0.04, 0.04, 0.5], [-11.4, 0, 1.4], 8);
anchor('gas_station', [-11, 1.2, 1.4], { position: [-7, 4, 6], target: [-11, 0.3, 1.4] });

// ---------------------------------------------------------------------------
// Paint shop (Scope 2 paint line) east of the hall
// ---------------------------------------------------------------------------
const paint = group('hall_paint', null, { extras: { org: 'hall_paint' } });
const PS = { x: 7, z: -4.5 };
shell(paint, 'hall', 'roof', 'paint_roof', [3, 1.4, 4], [PS.x, PS.z]);
const paintLine = group('paint_line', paint, { extras: { source: 'paint_line', scope: 2 } });
for (let i = 0; i < 3; i++) cyl(paintLine, 'duct', [0.14, 0.16, 1.1], [PS.x - 0.8 + i * 0.8, 1.4, PS.z - 1.2], 14);
box(paintLine, 'metal', [1.2, 0.35, 0.8], [PS.x + 0.6, 1.4, PS.z + 0.8]); // exhaust air unit (on the roof)
anchor('paint_line', [PS.x, 3, PS.z - 0.5], { position: [PS.x + 5, 5, PS.z + 7], target: [PS.x, 0.8, PS.z] });

// ---------------------------------------------------------------------------
// Boiler house (hall heating, gas) and heat pump (from 2026)
// ---------------------------------------------------------------------------
const boiler = group('boiler_house', null, { extras: { source: 'hall_heating', scope: 1 } });
box(boiler, 'hallDark', [1.8, 0.9, 1.4], [-6, 0, -7.4]);
cyl(boiler, 'chimney', [0.12, 0.15, 2.1], [-6.6, 0, -7.6], 14);
anchor('boiler_house', [-6.3, 2.6, -7.5], { position: [-3, 5, -1], target: [-6, 0.5, -7.4] });

const heatPump = group('heat_pump', null, { extras: { source: 'heat_pump', scope: 2, activeFrom: '2026-01-01' } });
for (let i = 0; i < 2; i++) {
  box(heatPump, 'heatPump', [0.9, 0.55, 0.5], [-3.8 + i * 1.1, 0, -7.4]);
  cyl(heatPump, 'duct', [0.16, 0.16, 0.03], [-3.8 + i * 1.1, 0.55, -7.4], 16);
}
anchor('heat_pump', [-3.25, 1.4, -7.4], { position: [-1, 4, -2.5], target: [-3.3, 0.3, -7.4] });

// emergency generator (diesel) container
const generator = group('emergency_generator', null, { extras: { source: 'emergency_generator', scope: 1 } });
box(generator, 'container', [1.6, 0.55, 0.6], [3.5, 0, -7.6]);
cyl(generator, 'chimney', [0.05, 0.05, 0.5], [4.1, 0.55, -7.7], 8);
anchor('emergency_generator', [3.5, 1.4, -7.6], { position: [6, 4, -3], target: [3.5, 0.3, -7.6] });

// transformer station and grid connection (Scope 2 grouping)
const transformer = group('transformer', null, { extras: { source: 'electricity_plant', scope: 2 } });
box(transformer, 'transformer', [1.2, 0.6, 0.9], [11.5, 0, -7.4]);
for (let i = 0; i < 3; i++) cyl(transformer, 'metal', [0.05, 0.05, 0.3], [11.2 + i * 0.3, 0.6, -7.4], 8);
// pylons leading off-site
for (const [x, z] of [[14.2, -11], [18.5, -13.5]]) {
  box(transformer, 'pylon', [0.12, 3.2, 0.12], [x, 0, z]);
  box(transformer, 'pylon', [1.4, 0.08, 0.08], [x, 2.9, z]);
}
anchor('transformer', [11.5, 1.6, -7.4], { position: [14, 5, -2], target: [11.5, 0.3, -7.4] });

// ---------------------------------------------------------------------------
// Office building with AC units on its roof
// ---------------------------------------------------------------------------
const office = group('office', null, { extras: { org: 'office' } });
box(office, 'office', [5, 1.9, 2.2], [-8.5, 0, 4.6]);
for (let f = 0; f < 3; f++) box(office, 'glass', [4.6, 0.3, 0.02], [-8.5, 0.3 + f * 0.55, 5.71]);
box(office, 'hallDark', [1, 0.5, 0.3], [-8.5, 0, 5.85]); // entrance canopy
for (let i = 0; i < 4; i++) {
  box(ac, 'metal', [0.55, 0.3, 0.45], [-10.2 + i * 1.1, 1.9, 4.4]);
  cyl(ac, 'duct', [0.16, 0.16, 0.02], [-10.2 + i * 1.1, 2.2, 4.4], 14);
}
for (let i = 0; i < 2; i++) {
  box(ac, 'metal', [0.55, 0.3, 0.45], [HALL.x + 4.4 + i * 1.0, HALL.h + 0.08, HALL.z + 2.6]);
  roofItem('equipment', HALL.x + 4.4 + i * 1.0, HALL.z + 2.6, 0.55, 0.45);
}
checkRoofClearance();
anchor('ac_units', [-8.5, 2.9, 4.4], { position: [-5, 5, 9], target: [-8.5, 1.8, 4.4] });

// ---------------------------------------------------------------------------
// Warehouse (separate site, Scope 1 heating + Scope 2 electricity)
// ---------------------------------------------------------------------------
const warehouse = group('warehouse', null, { extras: { source: ['warehouse_heating', 'electricity_warehouse'], org: 'warehouse' } });
const WH = { x: 9.3, z: 0 };
shell(warehouse, 'warehouse', 'roof', 'warehouse_roof', [6, 1.2, 4], [WH.x, WH.z - 0.5], { t: 0.08, gableHeight: 0.35 });
const docks = [];
for (let i = 0; i < 4; i++) {
  const x = WH.x - 2.2 + i * 1.45;
  box(warehouse, 'door', [0.75, 0.6, 0.02], [x, 0, WH.z + 1.51]);
  docks.push(x);
}
anchor('warehouse', [WH.x, 2.4, WH.z - 0.5], { position: [WH.x + 1, 5, WH.z + 7], target: [WH.x, 0.6, WH.z] });

// ---------------------------------------------------------------------------
// Vehicles
// ---------------------------------------------------------------------------
function truck(parent, [x, z], rotationY = 0) {
  const g = group(null, parent, { position: [x, 0, z], rotationY });
  box(g, 'truckCab', [0.5, 0.45, 0.45], [0, 0.08, 0.95]);
  box(g, 'trailer', [0.5, 0.55, 1.6], [0, 0.1, -0.15]);
  for (const zz of [0.9, -0.5, -0.75]) cyl(g, 'tyre', [0.09, 0.09, 0.52], [0.26, 0.09, zz], 10, { rotation: [0, 0, Math.PI / 2] });
  return g;
}
function car(parent, [x, z], color, rotationY = 0) {
  const g = group(null, parent, { position: [x, 0, z], rotationY });
  box(g, color, [0.2, 0.1, 0.42], [0, 0.03, 0]);
  box(g, color, [0.18, 0.08, 0.22], [0, 0.13, -0.02]);
  return g;
}
function van(parent, [x, z], rotationY = 0) {
  const g = group(null, parent, { position: [x, 0, z], rotationY });
  box(g, 'carA', [0.24, 0.24, 0.55], [0, 0.03, 0]);
  return g;
}
function forklift(parent, [x, z], rotationY = 0) {
  const g = group(null, parent, { position: [x, 0, z], rotationY });
  box(g, 'charger', [0.14, 0.12, 0.2], [0, 0.02, 0]);
  box(g, 'metal', [0.14, 0.28, 0.02], [0, 0.02, 0.12]);
  return g;
}

// fleet (grouping) with cars, vans, forklifts
const fleet = group('fleet', null, { extras: { source: 'fleet', scope: 1 } });
const fleetCars = group('fleet_cars', fleet, { extras: { source: 'fleet_cars', scope: 1 } });
for (let i = 0; i < 6; i++) car(fleetCars, [-11.6 + i * 0.4, 7.4], i % 2 ? 'carA' : 'carB');
const fleetVans = group('fleet_vans', fleet, { extras: { source: 'fleet_vans', scope: 1 } });
for (let i = 0; i < 3; i++) van(fleetVans, [-8.6 + i * 0.5, 7.4]);
const forklifts = group('forklifts', fleet, { extras: { source: 'forklifts', scope: 1 } });
for (let i = 0; i < 3; i++) forklift(forklifts, [WH.x - 1.5 + i * 1.6, WH.z + 2.1], i * 0.7);
anchor('fleet', [-9.8, 1.2, 7.4], { position: [-7, 4, 12], target: [-9.8, 0.2, 7.4] });
anchor('fleet_cars', [-10.6, 1, 7.4], { position: [-8, 3.5, 11.5], target: [-10.6, 0.1, 7.4] });
anchor('fleet_vans', [-8.1, 1, 7.4], { position: [-6, 3.5, 11.5], target: [-8.1, 0.1, 7.4] });
anchor('forklifts', [WH.x, 1, WH.z + 2.1], { position: [WH.x + 1, 4, WH.z + 7], target: [WH.x, 0.1, WH.z + 2] });

// trucks: inbound at the warehouse docks (Scope 3 cat. 4), outbound at the gate (cat. 9)
const trucksIn = group('trucks_in', null, { extras: { source: 'inbound_transport', scope: 3 } });
truck(trucksIn, [docks[0], WH.z + 2.6], Math.PI);
truck(trucksIn, [docks[1], WH.z + 2.6], Math.PI);
anchor('trucks_in', [docks[0] + 0.7, 1.4, WH.z + 2.6], { position: [WH.x - 2, 4, WH.z + 8], target: [docks[0], 0.3, WH.z + 2.6] });
const trucksOut = group('trucks_out', null, { extras: { source: 'outbound_transport', scope: 3 } });
truck(trucksOut, [docks[3], WH.z + 2.6], Math.PI);
truck(trucksOut, [1.2, 8.2], 0);
anchor('trucks_out', [1.2, 1.4, 8.2], { position: [4, 4, 13], target: [1.2, 0.3, 8.2] });

// goods receiving: steel coils and aluminium bars at the hall's west gate (Scope 3 cat. 1)
const goodsIn = group('goods_in', null, { extras: { source: 'purchased_goods', scope: 3 } });
for (let i = 0; i < 5; i++) cyl(goodsIn, 'metal', [0.22, 0.22, 0.25], [-7.4 + i * 0.55, 0.22, 2.2], 16, { rotation: [Math.PI / 2, 0, 0] });
for (let i = 0; i < 3; i++) box(goodsIn, 'pvFrame', [1.4, 0.08, 0.3], [-4.4, i * 0.09, 2.2]);
anchor('goods_in', [-6.2, 1.2, 2.2], { position: [-4, 4, 7], target: [-6.2, 0.2, 2.2] });

// waste yard (Scope 3 cat. 5): skips behind the paint shop
const waste = group('waste_yard', null, { extras: { source: 'waste', scope: 3 } });
for (let i = 0; i < 3; i++) box(waste, 'skip', [0.9, 0.35, 0.5], [9.6 + i * 1.05, 0, -7.4]);
anchor('waste_yard', [10.6, 1.2, -7.4], { position: [12, 4, -2.5], target: [10.6, 0.2, -7.4] });

// ---------------------------------------------------------------------------
// Car park (Scope 3 cat. 7 commuting) and charging park (Scope 2)
// ---------------------------------------------------------------------------
const carPark = group('car_park', null, { extras: { source: 'commuting', scope: 3 } });
box(carPark, 'asphalt', [9, 0.02, 4.2], [-4.6, 0.02, 6.6]);
const carColors = ['carA', 'carB', 'carC', 'carD'];
for (let r = 0; r < 2; r++) {
  for (let i = 0; i < 16; i++) {
    if ((i * 7 + r * 3) % 5 === 0) continue; // gaps
    car(carPark, [-8.4 + i * 0.5, 5.4 + r * 1.9 + (r ? 0 : 0.4)], carColors[(i + r) % 4], r ? Math.PI : 0);
  }
}
for (let i = 0; i < 17; i++) box(carPark, 'marking', [0.02, 0.01, 0.45], [-8.65 + i * 0.5, 0.035, 5.8]);
anchor('car_park', [-4.6, 1, 6.6], { position: [-3, 5, 13], target: [-4.6, 0.1, 6.6] });

const charging = group('charging_park', null, { extras: { source: 'charging_park', scope: 2 } });
box(charging, 'asphalt', [8, 0.02, 3.6], [7.2, 0.02, 6.7]);
for (let r = 0; r < 2; r++) {
  for (let i = 0; i < 10; i++) {
    const x = 3.8 + i * 0.75;
    const z = r ? 8.1 : 5.3;
    box(charging, 'charger', [0.12, 0.38, 0.1], [x, 0, z]);
    box(charging, 'marking', [0.02, 0.01, 0.5], [x + 0.37, 0.035, r ? 7.7 : 5.7]);
    if ((i + r) % 3 !== 2) car(charging, [x + 0.37 - 0.18, r ? 7.6 : 5.8], carColors[(i * 3 + r) % 4], r ? Math.PI : 0);
  }
}
// solar carport roof over the charging rows
box(charging, 'pv', [7.6, 0.05, 0.9], [7.2, 0.75, 5.5], { rotation: [-8 * DEG, 0, 0] });
box(charging, 'pv', [7.6, 0.05, 0.9], [7.2, 0.75, 7.9], { rotation: [8 * DEG, 0, 0] });
for (let i = 0; i < 5; i++) {
  box(charging, 'pvFrame', [0.06, 0.75, 0.06], [3.6 + i * 1.8, 0, 5.1]);
  box(charging, 'pvFrame', [0.06, 0.75, 0.06], [3.6 + i * 1.8, 0, 8.3]);
}
anchor('charging_park', [7.2, 1.8, 6.7], { position: [8, 5, 13], target: [7.2, 0.3, 6.7] });

// ---------------------------------------------------------------------------
// Scope 3 satellites at the scene edge with routes into the plant
// ---------------------------------------------------------------------------
const scope3 = group('scope3', null, { extras: { scope: 3 } });

function satellite(name, [x, z], extras) {
  const g = group(name, scope3, { position: [x, 0, z], extras });
  cyl(g, 'satBase', [4.2, 4.4, 0.25], [0, -0.1, 0], 48);
  return g;
}

// steel mill (cat. 1)
const steel = satellite('supplier_steel', [-23, -15], { source: 'steel', scope: 3, category: 1 });
box(steel, 'satBuilding', [4, 1.4, 2], [0.4, 0, 0.8]);
cyl(steel, 'satDark', [0.6, 0.9, 3.2], [-1.6, 0, -1.1], 18);
cyl(steel, 'satGlow', [0.5, 0.5, 0.1], [-1.6, 3.2, -1.1], 18);
for (let i = 0; i < 3; i++) cyl(steel, 'satDark', [0.18, 0.22, 3.6], [0.6 + i * 0.9, 0, -1.2], 12);
anchor('supplier_steel', [-23, 5, -15], { position: [-16, 8, -5], target: [-23, 1, -15] });

// aluminium smelter (cat. 1)
const alu = satellite('supplier_aluminium', [23, -15], { source: 'aluminium', scope: 3, category: 1 });
box(alu, 'satBuilding', [5.5, 0.8, 1.1], [0, 0, -0.9]);
box(alu, 'satBuilding', [5.5, 0.8, 1.1], [0, 0, 0.6]);
for (let i = 0; i < 3; i++) cyl(alu, 'satDark', [0.45, 0.45, 1.5], [-1.6 + i * 1.1, 0, 2.3], 16);
cyl(alu, 'satDark', [0.16, 0.2, 3], [2.2, 0, 2.2], 12);
anchor('supplier_aluminium', [23, 3.8, -15], { position: [16, 8, -5], target: [23, 0.8, -15] });

// customers (cat. 9 transport, cat. 12 end of life)
const customers = satellite('customers', [20.5, 12.5], { source: ['outbound_transport', 'end_of_life'], scope: 3, category: [9, 12] });
box(customers, 'satBuilding', [5, 1.5, 3], [0, 0, -0.4]);
gable(customers, 'satDark', [5.1, 0.5, 3.1], [0, 1.5, -0.4]);
truck(customers, [-1.2, 1.9], Math.PI / 2);
anchor('customers', [20.5, 3.4, 12.5], { position: [14, 8, 22], target: [20.5, 0.8, 12.5] });

// commuting and business travel (cat. 6, 7): small town with houses and a bus
const town = satellite('commuting_town', [-20.5, 12.5], { source: ['commuting', 'business_travel'], scope: 3, category: [6, 7] });
const houses = [[-2, -1.5], [-0.6, -2], [0.9, -1.6], [2.2, -0.6], [-2.3, 0.3], [-0.8, 0.1], [0.8, 0.4], [1.9, 1.6], [-1.2, 1.9]];
for (const [hx, hz] of houses) {
  box(town, 'house', [0.8, 0.55, 0.7], [hx, 0, hz]);
  gable(town, 'houseRoof', [0.86, 0.35, 0.76], [hx, 0.55, hz]);
}
const bus = group(null, town, { position: [0.2, 0, 2.7], rotationY: Math.PI / 2 });
box(bus, 'charger', [0.4, 0.4, 1.4], [0, 0.06, 0]);
anchor('commuting_town', [-20.5, 2.6, 12.5], { position: [-14, 8, 22], target: [-20.5, 0.6, 12.5] });

// routes: flat ribbons with u running 0..length (app animates flowing dashes)
function route(name, points, extras) {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0.06, z)), false, 'centripetal');
  const n = 80;
  const width = 0.22;
  const pts = curve.getSpacedPoints(n);
  const pos = [];
  const uvs = [];
  const idx = [];
  let len = 0;
  for (let i = 0; i <= n; i++) {
    const p = pts[i];
    const tangent = curve.getTangentAt(i / n);
    const side = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize().multiplyScalar(width / 2);
    if (i > 0) len += p.distanceTo(pts[i - 1]);
    pos.push(p.x - side.x, p.y, p.z - side.z, p.x + side.x, p.y, p.z + side.z);
    uvs.push(len, 0, len, 1);
    if (i < n) {
      const a = i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(idx);
  const node = group(name, scope3, { extras: { ...extras, length: +len.toFixed(2) } });
  place(node, meshFor(`route:${name}`, () => g, 'route'), [0, 0, 0]);
  routes[name] = { ...extras, length: +len.toFixed(2), points: pts.filter((_, i) => i % 8 === 0 || i === n).map((p) => [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)]) };
}
route('route_steel', [[-19.5, -12.5], [-17, -11], [-15.5, -10.4], [-12.6, -8.6], [-12.6, 0], [-7.4, 2.2]], { from: 'supplier_steel', to: 'goods_in' });
route('route_aluminium', [[19.5, -12.5], [17, -11], [15.5, -10.4], [12.6, -8.6], [12.6, 2.9], [docks[0], 2.6]], { from: 'supplier_aluminium', to: 'trucks_in' });
route('route_customers', [[1.2, 9], [1.2, 10.5], [6, 11.6], [11, 12.2], [16.5, 12.4]], { from: 'trucks_out', to: 'customers' });
route('route_commuting', [[-16.5, 12.4], [-12, 12], [-8, 11], [-5, 9.6], [-4.6, 8.6]], { from: 'commuting_town', to: 'car_park' });

// ---------------------------------------------------------------------------
// Write the template
// ---------------------------------------------------------------------------
// Only dedup: instance/join/prune would drop the named groups (hall_roof,
// roof_pv, car_park, ...) that the app looks up by name.
await doc.transform(dedup());

let triangles = 0;
for (const mesh of doc.getRoot().listMeshes()) {
  const uses = mesh.listParents().filter((p) => p.propertyType === 'Node').length;
  for (const p of mesh.listPrimitives()) {
    const ix = p.getIndices();
    triangles += ((ix ? ix.getCount() : p.getAttribute('POSITION').getCount()) / 3) * uses;
  }
}

mkdirSync(OUT_DIR, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const glb = await io.writeBinary(doc);
writeFileSync(resolve(OUT_DIR, 'plant.template.glb'), glb);

// Attract mode: five stations matching the statements in docs/ux-design.md
const attract = [
  { id: 'overview', position: [0, 38, 44], target: [0, 0, 0.5] },
  { id: 'scope3_edge', position: [-34, 22, 30], target: [-6, 0, 2] },
  { id: 'hardening_furnace', ...anchors.hardening_furnace.focus },
  { id: 'trend', position: [18, 18, 24], target: [0, 0, 0] },
  { id: 'roof_pv', ...anchors.roof_pv.focus },
];

const manifest = {
  $comment: 'Generated by tools/scene/build-plant.mjs (AP7), stats by tools/scene/check-plant.mjs. Do not edit by hand. Units: 1 = 10 m.',
  model: 'plant.glb',
  units: '1 unit = 10 m',
  defaultCamera: { position: [0, 38, 44], target: [0, 0, 0.5], fov: 34 },
  anchors,
  routes,
  attract,
};
// stats describe the finished plant.glb; they are measured by scene:check
const manifestPath = resolve(OUT_DIR, 'plant.manifest.json');
if (existsSync(manifestPath)) {
  const old = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (old.stats) manifest.stats = old.stats;
}
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');

console.log(`plant.template.glb: ${(glb.byteLength / 1024).toFixed(0)} KB, ${Math.round(triangles)} triangles`);
