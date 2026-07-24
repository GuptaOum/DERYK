import { useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Line } from '@react-three/drei';
import { X, Radar, Route, Box } from 'lucide-react';
import { PointCloudViewer } from './PointCloudViewer';
import { useMissionView } from '../hooks/useMissionView';

const WS_URL = (() => {
  const isLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
  if (isLocal) return 'ws://localhost:8000/ws/mission-view';
  const proto = window.location.protocol === 'https:' ? 'wss://' : 'ws://';
  return `${proto}${window.location.host}/ws/mission-view`;
})();

const VIEW_MODES = [
  { id: 'flight-path', label: 'Flight Path', icon: Route },
  { id: 'point-cloud', label: 'Point Cloud', icon: Radar },
  { id: '3d-view', label: '3D View', icon: Box },
];

function FlightPathLine({ points }) {
  if (points.length < 2) return null;
  return <Line points={points} color="#6495ED" lineWidth={2} />;
}

function DroneMarker({ position }) {
  if (!position) return null;
  return (
    <mesh position={position}>
      <sphereGeometry args={[0.25, 16, 16]} />
      <meshBasicMaterial color="#00e5ff" />
    </mesh>
  );
}

export default function MissionView({ onClose }) {
  const [mode, setMode] = useState('point-cloud');
  const { geometry, connectionState, telemetry, flightPath, pointCount } = useMissionView(WS_URL);

  const showPointCloud = mode === 'point-cloud' || mode === '3d-view';
  const showFlightPath = mode === 'flight-path' || mode === '3d-view';

  return (
    <div className="mission-view-panel fade-in">
      <div className="hud-corner tl" />
      <div className="hud-corner tr" />
      <div className="hud-corner bl" />
      <div className="hud-corner br" />
      <div className="hud-scan" />

      <div className="mission-view-toolbar">
        <div className="mission-view-modes">
          {VIEW_MODES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setMode(id)}
              title={label}
              className={`mission-view-mode-btn ${mode === id ? 'active' : ''}`}
            >
              <Icon size={14} strokeWidth={1.75} />
              <span>{label}</span>
            </button>
          ))}
        </div>
        <div className="mission-view-status">
          <span className={`mission-view-dot ${connectionState === 'CONNECTED' ? 'live' : ''}`} />
          {connectionState === 'CONNECTED' ? 'Live' : connectionState.toLowerCase()}
        </div>
        <button className="mission-view-close" onClick={onClose} title="Close mission view">
          <X size={16} strokeWidth={1.75} />
        </button>
      </div>

      <Canvas camera={{ position: [8, 8, 8], fov: 50 }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[10, 10, 5]} intensity={0.8} />
        {mode === '3d-view' && <gridHelper args={[40, 40, '#223344', '#111a22']} />}
        {showPointCloud && <PointCloudViewer geometry={geometry} pointSize={0.13} />}
        {showFlightPath && <FlightPathLine points={flightPath} />}
        {showFlightPath && telemetry?.position && <DroneMarker position={telemetry.position} />}
        <OrbitControls enableDamping dampingFactor={0.1} />
      </Canvas>

      {telemetry && (
        <div className="mission-view-telemetry">
          {Array.isArray(telemetry.position) && (
            <span>Pos: {telemetry.position.map((n) => Number(n).toFixed(1)).join(', ')}</span>
          )}
          {telemetry.battery != null && <span>Batt: {telemetry.battery}%</span>}
          {telemetry.mission_state && <span>{telemetry.mission_state}</span>}
        </div>
      )}
      {mode !== 'flight-path' && (
        <div className="mission-view-pointcount">{pointCount.toLocaleString()} pts</div>
      )}
    </div>
  );
}
