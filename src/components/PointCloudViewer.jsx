// Ported from Lidar-Simulator's frontend/src/components/PointCloudViewer.tsx —
// renders a live-updating THREE.Points cloud from a shared BufferGeometry.
import { useRef, useEffect } from 'react';
import * as THREE from 'three';
import { useThree } from '@react-three/fiber';

export function PointCloudViewer({ geometry, pointSize = 0.13 }) {
  const { scene } = useThree();
  const pointsRef = useRef(null);
  const materialRef = useRef(null);

  useEffect(() => {
    const mat = new THREE.PointsMaterial({
      size: pointSize,
      color: new THREE.Color('#00e5ff'),
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.98,
      vertexColors: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    materialRef.current = mat;

    const pts = new THREE.Points(geometry, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 2;
    pointsRef.current = pts;
    scene.add(pts);

    return () => {
      scene.remove(pts);
      mat.dispose();
    };
  }, [geometry, scene]);

  useEffect(() => {
    const mat = materialRef.current;
    if (!mat) return;
    mat.size = pointSize;
    mat.needsUpdate = true;
  }, [pointSize]);

  return null;
}
