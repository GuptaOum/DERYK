// Connects to DERYK's own /ws/mission-view bridge (backend/mission_view.py) and
// exposes a live point-cloud geometry, flight-path history, and telemetry —
// a trimmed-down, DERYK-specific replacement for Lidar-Simulator's useSimulator.ts.
import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { decodeLidarFrame } from '../lidar/packet';

const MAX_POINTS = 46080;
const MAX_FLIGHT_PATH_POINTS = 2000;
const BACKOFF_INITIAL_MS = 500;
const BACKOFF_MAX_MS = 10000;

// Cheap distance-based colour ramp: blue (near) -> cyan -> amber -> red (far).
function colorForDistance(dist, maxDist, out) {
  const t = Math.min(dist / maxDist, 1);
  if (t < 0.5) {
    const s = t * 2;
    out[0] = 0; out[1] = s; out[2] = 1 - s * 0.3;
  } else {
    const s = (t - 0.5) * 2;
    out[0] = s; out[1] = 1 - s * 0.5; out[2] = 0.2 * (1 - s);
  }
}

export function useMissionView(wsUrl) {
  const [connectionState, setConnectionState] = useState('DISCONNECTED');
  const [telemetry, setTelemetry] = useState(null);
  const [flightPath, setFlightPath] = useState([]);
  const [pointCount, setPointCount] = useState(0);

  const geometryRef = useRef(null);
  if (!geometryRef.current) {
    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 3), 3);
    posAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    const colAttr = new THREE.BufferAttribute(new Float32Array(MAX_POINTS * 3), 3);
    colAttr.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('color', colAttr);
    geo.setDrawRange(0, 0);
    geometryRef.current = geo;
  }

  const wsRef = useRef(null);
  const backoffRef = useRef(BACKOFF_INITIAL_MS);
  const reconnectTimerRef = useRef(null);
  const flightPathRef = useRef([]);

  const applyFrame = useCallback((raw) => {
    const geo = geometryRef.current;
    const posAttr = geo.getAttribute('position');
    const colAttr = geo.getAttribute('color');
    const n = Math.min(Math.floor(raw.length / 3), MAX_POINTS);
    const tmp = [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const x = raw[i * 3], y = raw[i * 3 + 1], z = raw[i * 3 + 2];
      posAttr.array[i * 3] = x;
      posAttr.array[i * 3 + 1] = y;
      posAttr.array[i * 3 + 2] = z;
      colorForDistance(Math.sqrt(x * x + y * y + z * z), 20, tmp);
      colAttr.array[i * 3] = tmp[0];
      colAttr.array[i * 3 + 1] = tmp[1];
      colAttr.array[i * 3 + 2] = tmp[2];
    }
    geo.setDrawRange(0, n);
    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    setPointCount(n);
  }, []);

  const applyTelemetry = useCallback((data) => {
    setTelemetry(data);
    if (Array.isArray(data.position) && data.position.length >= 3) {
      const path = flightPathRef.current;
      path.push(data.position);
      if (path.length > MAX_FLIGHT_PATH_POINTS) path.shift();
      setFlightPath(path.slice());
    }
  }, []);

  useEffect(() => {
    if (!wsUrl) return;
    let cancelled = false;

    function scheduleReconnect() {
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      const delay = backoffRef.current;
      backoffRef.current = Math.min(backoffRef.current * 2, BACKOFF_MAX_MS);
      reconnectTimerRef.current = setTimeout(() => {
        if (!cancelled && wsRef.current === null) connect();
      }, delay);
    }

    function connect() {
      setConnectionState('CONNECTING');
      let ws;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        setConnectionState('DISCONNECTED');
        scheduleReconnect();
        return;
      }
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      ws.onopen = () => {
        backoffRef.current = BACKOFF_INITIAL_MS;
        setConnectionState('CONNECTED');
      };

      ws.onmessage = (event) => {
        if (typeof event.data === 'string') {
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'telemetry') applyTelemetry(data);
          } catch {
            // ignore malformed frame
          }
          return;
        }
        decodeLidarFrame(event.data)
          .then((raw) => { if (!cancelled) applyFrame(raw); })
          .catch((err) => console.error('Failed to decode LiDAR frame:', err));
      };

      ws.onclose = () => {
        wsRef.current = null;
        if (!cancelled) {
          setConnectionState('RECONNECTING');
          scheduleReconnect();
        }
      };

      ws.onerror = () => {};
    }

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onopen = null;
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.onmessage = null;
        wsRef.current.close();
        wsRef.current = null;
      }
      setConnectionState('DISCONNECTED');
    };
  }, [wsUrl, applyFrame, applyTelemetry]);

  return { geometry: geometryRef.current, connectionState, telemetry, flightPath, pointCount };
}
