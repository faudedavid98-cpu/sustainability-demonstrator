import { useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import type { Group } from 'three';
import { kioskConfig } from '../config';

/**
 * Stand-in for the Blender plant model (AP7/AP10): a few blocks shaped like
 * a production hall, warehouse and charging park, slowly rotating.
 * Proves that R3F renders inside the kiosk shell and gives the FPS meter load.
 */
function Site() {
  const group = useRef<Group>(null);
  useFrame((_, delta) => {
    if (group.current) group.current.rotation.y += delta * 0.12;
  });

  return (
    <group ref={group}>
      <mesh position={[0, -0.05, 0]} receiveShadow>
        <boxGeometry args={[9, 0.1, 6]} />
        <meshStandardMaterial color="#dde3ee" />
      </mesh>
      {/* production hall */}
      <mesh position={[-1.5, 0.75, -0.5]} castShadow>
        <boxGeometry args={[4, 1.5, 2.5]} />
        <meshStandardMaterial color="#8fb3a4" />
      </mesh>
      {/* warehouse */}
      <mesh position={[2.3, 0.5, -1]} castShadow>
        <boxGeometry args={[2.2, 1, 1.8]} />
        <meshStandardMaterial color="#c9d6cf" />
      </mesh>
      {/* chimney */}
      <mesh position={[-3, 1.6, -1.2]} castShadow>
        <cylinderGeometry args={[0.18, 0.22, 3.2, 24]} />
        <meshStandardMaterial color="#6d7f78" />
      </mesh>
      {/* charging park */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[1.2 + i * 0.7, 0.3, 1.8]} castShadow>
          <boxGeometry args={[0.25, 0.6, 0.25]} />
          <meshStandardMaterial color="#91d624" emissive="#3d5c0a" />
        </mesh>
      ))}
    </group>
  );
}

export function PlaceholderScene() {
  return (
    <Canvas
      className="scene-canvas"
      dpr={kioskConfig.canvasDpr}
      shadows
      camera={{ position: [7, 5.5, 8], fov: 40 }}
      gl={{ antialias: true, powerPreference: 'high-performance' }}
    >
      <color attach="background" args={['#f4f6fa']} />
      <hemisphereLight args={['#dfeee7', '#c9d2e6', 0.8]} />
      <directionalLight position={[6, 10, 4]} intensity={1.6} castShadow shadow-mapSize={[2048, 2048]} />
      <Site />
    </Canvas>
  );
}
