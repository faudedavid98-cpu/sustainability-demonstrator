import { Suspense, useLayoutEffect, useMemo } from 'react';
import { Canvas, useLoader } from '@react-three/fiber';
import type { Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import plantUrl from '../../../assets/3d/plant.glb?url';
import manifest from '../../../assets/3d/plant.manifest.json';
import { kioskConfig } from '../config';
import { CameraRig } from './CameraRig';
import { OVERVIEW_POSE, type SceneFocus } from './focus';
import { LabelProjector, type LabelAnchor } from './LabelProjector';
import { RouteFlow } from './RouteFlow';
import { useSceneEffects } from './useSceneEffects';

/** Label anchor points of all scene objects (manifest, AP7). */
export const SCENE_ANCHORS: LabelAnchor[] = Object.entries(manifest.anchors).map(([name, a]) => ({
  name,
  position: a.label as [number, number, number],
}));

/**
 * The generated plant model (AP7, tools/scene/build-plant.mjs).
 * Node names match `scene` in the demo data, so AP10 can look up objects
 * with `scene.getObjectByName('hardening_furnace')` for highlights and labels.
 */
function Plant({ focus, year }: { focus: SceneFocus; year: number }) {
  const gltf = useLoader(GLTFLoader, plantUrl, (loader) => loader.setMeshoptDecoder(MeshoptDecoder));

  useLayoutEffect(() => {
    gltf.scene.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      // flat floor parts only receive, everything else casts too
      mesh.castShadow = !['site', 'scope3'].includes(mesh.parent?.name ?? '');
      mesh.receiveShadow = true;
    });
  }, [gltf]);

  // route meshes carry the highlight of their route, other effects as in useSceneEffects
  const highlights = useMemo(() => {
    const map = new Map(focus.highlights);
    for (const r of focus.activeRoutes) map.set(r, { level: 'soft', scope: 3 });
    return map;
  }, [focus]);
  useSceneEffects(gltf.scene, { highlights, hiddenRoofs: focus.hiddenRoofs, year });

  return <primitive object={gltf.scene} />;
}

/**
 * The 3D plant with camera, highlights, roofs and supply routes (AP10).
 * `attractSince` (performance.now() of the start) runs the idle tour.
 */
export function PlantScene({
  focus,
  year,
  attractSince,
  labelElements,
}: {
  focus: SceneFocus;
  year: number;
  attractSince: number | null;
  labelElements?: Map<string, HTMLElement>;
}) {
  const cam = manifest.defaultCamera;
  return (
    <Canvas
      className="scene-canvas"
      dpr={kioskConfig.canvasDpr}
      shadows
      camera={{ position: cam.position as [number, number, number], fov: cam.fov, near: 0.5, far: 400 }}
      onCreated={({ camera, gl }) => {
        camera.lookAt(...(OVERVIEW_POSE.target as [number, number, number]));
        // roofs away: parts of the roof technology are cut off at roof height
        gl.localClippingEnabled = true;
        // development only: draw calls and triangles of the last frame for budget checks (docs/3d-szene.md)
        if (import.meta.env.DEV) (window as unknown as { __glInfo?: unknown }).__glInfo = gl.info;
      }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={['#f4f6fa']} />
      <fog attach="fog" args={['#f4f6fa', 90, 180]} />
      <hemisphereLight args={['#ffffff', '#c9d2e6', 1.6]} />
      <directionalLight
        position={[-20, 40, 18]}
        intensity={2.8}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-36}
        shadow-camera-right={36}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-camera-far={120}
        shadow-bias={-0.0005}
      />
      <CameraRig pose={focus.pose} attractSince={attractSince} />
      <Suspense fallback={null}>
        <Plant focus={focus} year={year} />
      </Suspense>
      <RouteFlow activeRoutes={focus.activeRoutes} />
      {labelElements && <LabelProjector anchors={SCENE_ANCHORS} elements={labelElements} />}
    </Canvas>
  );
}
