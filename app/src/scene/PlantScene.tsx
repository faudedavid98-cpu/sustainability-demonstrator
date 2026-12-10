import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useLoader } from '@react-three/fiber';
import type { Group, Mesh } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import plantUrl from '../../../assets/3d/plant.glb?url';
import manifest from '../../../assets/3d/plant.manifest.json';
import { kioskConfig } from '../config';

/**
 * The generated plant model (AP7, tools/scene/build-plant.mjs).
 * Node names match `scene` in the demo data, so AP10 can look up objects
 * with `scene.getObjectByName('hardening_furnace')` for highlights and labels.
 */
function Plant({ idleSpin }: { idleSpin: boolean }) {
  const gltf = useLoader(GLTFLoader, plantUrl, (loader) => loader.setMeshoptDecoder(MeshoptDecoder));
  const group = useRef<Group>(null);

  useLayoutEffect(() => {
    gltf.scene.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      // flat floor parts only receive, everything else casts too
      mesh.castShadow = !['site', 'scope3'].includes(mesh.parent?.name ?? '');
      mesh.receiveShadow = true;
    });
  }, [gltf]);

  useFrame((_, delta) => {
    if (idleSpin && group.current) group.current.rotation.y += delta * 0.03;
  });

  return (
    <group ref={group}>
      <primitive object={gltf.scene} />
    </group>
  );
}

export function PlantScene({ idleSpin = false }: { idleSpin?: boolean }) {
  const cam = manifest.defaultCamera;
  const target = useMemo(() => cam.target as [number, number, number], [cam]);
  return (
    <Canvas
      className="scene-canvas"
      dpr={kioskConfig.canvasDpr}
      shadows
      camera={{ position: cam.position as [number, number, number], fov: cam.fov, near: 0.5, far: 400 }}
      onCreated={({ camera }) => camera.lookAt(...target)}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={['#0e1714']} />
      <fog attach="fog" args={['#0e1714', 80, 160]} />
      <hemisphereLight args={['#eaf5ef', '#2a3833', 2.2]} />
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
      <Suspense fallback={null}>
        <Plant idleSpin={idleSpin} />
      </Suspense>
    </Canvas>
  );
}
