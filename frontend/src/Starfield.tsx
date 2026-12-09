import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Line, OrbitControls, Stars } from "@react-three/drei";
import * as THREE from "three";
import type { GalaxyStar } from "./types";

const CLUSTER_COLORS = [
  "#38bdf8", "#a855f7", "#34d399", "#f472b6", "#f59e0b",
  "#ef4444", "#818cf8", "#2dd4bf", "#fb923c", "#e879f9",
];

interface SceneProps {
  stars: GalaxyStar[];
  selected: GalaxyStar | null;
  neighbors: GalaxyStar[];
  highlightedIds: Set<number>;
  onSelect: (star: GalaxyStar) => void;
}

function CameraRig({ target }: { target: GalaxyStar | null }) {
  const { camera } = useThree();
  const goalPos = useRef(new THREE.Vector3(0, 18, 92));
  const lookAt = useRef(new THREE.Vector3(0, 0, 0));

  useEffect(() => {
    if (target) {
      goalPos.current.set(target.x + 12, target.y + 8, target.z + 18);
      lookAt.current.set(target.x, target.y, target.z);
    } else {
      goalPos.current.set(0, 18, 92);
      lookAt.current.set(0, 0, 0);
    }
  }, [target]);

  useFrame((_, delta) => {
    const step = Math.min(1, delta * 3.2);
    camera.position.lerp(goalPos.current, step);
    camera.lookAt(lookAt.current);
  });

  return null;
}

function InstancedStars({ stars, selected, highlightedIds, onSelect }: Omit<SceneProps, "neighbors">) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const color = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh || stars.length === 0) return;
    stars.forEach((star, idx) => {
      const isSelected = selected?.id === star.id;
      const isHit = highlightedIds.has(star.id);
      const scale = isSelected ? 1.85 : isHit ? 1.35 : 0.72;
      dummy.position.set(star.x, star.y, star.z);
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(idx, dummy.matrix);

      const hex = isSelected
        ? "#ffffff"
        : CLUSTER_COLORS[star.cluster_id % CLUSTER_COLORS.length];
      color.set(hex);
      if (highlightedIds.size > 0 && !isHit && !isSelected) {
        color.multiplyScalar(0.28);
      }
      mesh.setColorAt(idx, color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [stars, selected, highlightedIds, dummy, color]);

  return (
    <instancedMesh
      ref={meshRef}
      args={[undefined, undefined, Math.max(stars.length, 1)]}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta > 5) return;
        if (e.instanceId !== undefined && stars[e.instanceId]) {
          onSelect(stars[e.instanceId]);
        }
      }}
    >
      <sphereGeometry args={[0.42, 12, 12]} />
      <meshBasicMaterial toneMapped={false} />
    </instancedMesh>
  );
}

function Constellations({ selected, neighbors }: { selected: GalaxyStar | null; neighbors: GalaxyStar[] }) {
  if (!selected || neighbors.length === 0) return null;
  return (
    <>
      {neighbors.map((n) => (
        <Line
          key={n.id}
          points={[
            [selected.x, selected.y, selected.z],
            [n.x, n.y, n.z],
          ]}
          color="#38bdf8"
          lineWidth={1.2}
          transparent
          opacity={0.55}
        />
      ))}
    </>
  );
}

export function Starfield(props: SceneProps) {
  const isTouch = typeof window !== "undefined" && ("ontouchstart" in window || navigator.maxTouchPoints > 0);
  return (
    <Canvas
      dpr={isTouch ? [1, 1.5] : [1, 2]}
      camera={{ position: [0, 18, 92], fov: 55 }}
      style={{ width: "100%", height: "100dvh", background: "#05070e", touchAction: "none" }}
    >
      <ambientLight intensity={0.6} />
      <Stars radius={160} depth={60} count={2500} factor={3} fade speed={0.4} />
      <InstancedStars
        stars={props.stars}
        selected={props.selected}
        highlightedIds={props.highlightedIds}
        onSelect={props.onSelect}
      />
      <Constellations selected={props.selected} neighbors={props.neighbors} />
      <CameraRig target={props.selected} />
      <OrbitControls
        enableDamping
        dampingFactor={0.07}
        minDistance={8}
        maxDistance={160}
        touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
      />
    </Canvas>
  );
}
