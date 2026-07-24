"""Live mission-view bridge.

DERYK's frontend never talks to the Lidar-Simulator or MVP-1 directly — it only
ever opens one websocket to us (`/ws/mission-view`), and we relay from there.
This keeps both upstream services one hop away from the browser and gives us a
single place to enforce that the bridge stays observation-only.

Two upstreams, relayed independently:
  * Lidar-Simulator's own `/ws/lidar` — live point-cloud packets (binary frames).
    Read-only: that channel can *also* dispatch waypoint commands from a client,
    but we must never send anything upstream through it.
  * MVP-1's `/ws/missions/{sid}` — the mission's live audit-event stream. We pull
    position/battery/mission-state out of whatever `metrics` dict shows up in
    those events and forward it as a normalized `telemetry` tick. MVP-1's
    SimulationAdapter nests the Lidar-Simulator worker's full raw telemetry frame
    under `metrics.raw` (timestamp/position/rotation/velocity/mission_state/
    min_obstacle_distance/battery) — we also buffer that per mission so it can be
    exported to telemetry-system once the mission reaches a terminal state.

Ports are configurable via env vars because MVP-1's API and the Lidar-Simulator
backend both default to :8000 (same as DERYK's own backend) — see
`repos/MVP-1/RUN_LOCAL.md` for the local port map this assumes.
"""

import asyncio
import json
import os
from datetime import datetime, timezone

import httpx
import websockets
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter()

LIDAR_SIM_WS_URL = os.environ.get("LIDAR_SIM_WS_URL", "ws://localhost:8091/ws/lidar")
MVP1_API_URL = os.environ.get("MVP1_API_URL", "http://localhost:8090")
MVP1_WS_BASE = MVP1_API_URL.replace("http://", "ws://").replace("https://", "wss://")
TELEMETRY_SYSTEM_URL = os.environ.get("TELEMETRY_SYSTEM_URL", "http://localhost:8082")

RETRY_DELAY_S = 1.0

# MVP-1's mission_state FSM (worker vocabulary) — mirrors SimulationAdapter's
# own _TERMINAL_STATES/_ACTIVE_STATES so the bridge knows when a mission ends
# without needing MVP-1's translated OPIP status.
_TERMINAL_MISSION_STATES = {"ARRIVED", "HOVER_COMPLETE"}

# meta.drone value for exported logs — the schema has no dedicated
# provenance field, so this doubles as the `drone_profile` telemetry-system
# already queries on (GET /api/v1/telemetry/raw?drone_profile=...), letting
# autonomous DERYK/MVP-1 runs be filtered apart from manual Certainity flights.
_DERYK_DRONE_PROFILE = "deryk-mvp1-autonomous"

# Fields telemetry-system's TelemetryFrame schema requires that MVP-1's sim
# doesn't produce (no motor RPM, GPS, PID, wind, or damage simulation) —
# zero-filled so autonomous exports validate against the same schema
# Certainity's full blackbox frames use.
_ZERO_FILLED_FRAME_FIELDS = {
    "gx": 0.0, "gy": 0.0, "gz": 0.0,
    "accX": 0.0, "accY": 0.0, "accZ": 0.0,
    "m0": 0.0, "m1": 0.0, "m2": 0.0, "m3": 0.0,
    "rpm0": 0.0, "rpm1": 0.0, "rpm2": 0.0, "rpm3": 0.0,
    "batt": 0.0, "curr": 0.0,
    "baro_raw": 0.0, "baro_filtered": 0.0,
    "wind_x": 0.0, "wind_z": 0.0,
    "dryden_x": 0.0, "dryden_y": 0.0, "dryden_z": 0.0,
    "gps_lat": 0, "gps_lon": 0, "gps_fix": 0, "gps_sat": 0, "gps_eph": 0, "gps_epv": 0,
    "obs_right": 0.0, "obs_back": 0.0, "obs_left": 0.0, "obs_up": 0.0,
    "crashed": 0, "ground_y": 0.0,
    "dmg0": 0.0, "dmg1": 0.0, "dmg2": 0.0, "dmg3": 0.0,
    "input_throttle": 0.0, "input_pitch": 0.0, "input_roll": 0.0, "input_yaw": 0.0,
    "pid_roll_err": 0.0, "pid_roll_out": 0.0,
    "pid_pitch_err": 0.0, "pid_pitch_out": 0.0,
    "pid_yaw_err": 0.0, "pid_yaw_out": 0.0,
    "pid_alt_err": 0.0, "pid_alt_out": 0.0,
}


def _find_telemetry(node):
    """Depth-first search for the first dict carrying a `position` list —
    MVP-1's audit-event envelope isn't pinned down yet, so this looks for the
    `metrics` shape wherever it lands rather than a fixed path."""
    if isinstance(node, dict):
        if isinstance(node.get("position"), list):
            return node
        for value in node.values():
            found = _find_telemetry(value)
            if found is not None:
                return found
    elif isinstance(node, list):
        for item in node:
            found = _find_telemetry(item)
            if found is not None:
                return found
    return None


def _to_telemetry_system_frame(raw: dict, t0: float) -> dict:
    """Map one Lidar-Simulator worker telemetry frame (see repos/Lidar-Simulator
    simulation/worker.py's `telemetry_data`) onto telemetry-system's TelemetryFrame
    schema, zero-filling fields MVP-1's sim doesn't produce."""
    position = raw.get("position") or [0.0, 0.0, 0.0]
    rotation = raw.get("rotation") or [0.0, 0.0, 0.0]
    velocity = raw.get("velocity") or [0.0, 0.0, 0.0]
    mission_state = str(raw.get("mission_state", "unknown"))
    min_obstacle_distance = raw.get("min_obstacle_distance")

    frame = {
        "t": float(raw.get("timestamp", t0)) - t0,
        "px": float(position[0]), "py": float(position[1]), "pz": float(position[2]),
        "roll": float(rotation[0]), "pitch": float(rotation[1]), "yaw": float(rotation[2]),
        "vx": float(velocity[0]), "vy": float(velocity[1]), "vz": float(velocity[2]),
        "batt_pct": float(raw.get("battery", 0.0)),
        "obs_fwd": float(min_obstacle_distance) if min_obstacle_distance is not None else 0.0,
        # MVP-1's worker FSM has no direct "mode" concept; the mission_state
        # doesn't map onto Certainity's FlightMode enum, so this always
        # resolves to the generic in-flight mode.
        "mode": "stabilized",
        "armed": mission_state != "IDLE",
        "grounded": 1 if mission_state == "IDLE" else 0,
    }
    frame.update(_ZERO_FILLED_FRAME_FIELDS)
    return frame


async def _export_to_telemetry_system(mission_id: str, raw_frames: list[dict]):
    """Best-effort export of a finished mission's telemetry to telemetry-system.

    Never raises — a telemetry-system outage must not affect the live bridge
    or the mission itself, since this only runs after the mission has ended.
    """
    if not raw_frames:
        return

    t0 = float(raw_frames[0].get("timestamp", 0.0))

    payload = {
        "meta": {
            "version": "2.1",
            "drone": _DERYK_DRONE_PROFILE,
            "exported": datetime.now(timezone.utc).isoformat(),
            "mission_id": mission_id,
        },
        "frames": [_to_telemetry_system_frame(raw, t0) for raw in raw_frames],
    }

    try:
        async with httpx.AsyncClient(timeout=30.0) as client:
            resp = await client.post(f"{TELEMETRY_SYSTEM_URL}/api/v1/ingest/deryk", json=payload)
            if resp.status_code >= 400:
                print(f"[mission_view] telemetry-system export failed ({resp.status_code}): {resp.text[:300]}")
    except Exception as exc:
        print(f"[mission_view] telemetry-system export unreachable: {exc}")


async def _relay_point_cloud(client_ws: WebSocket):
    while True:
        try:
            async with websockets.connect(LIDAR_SIM_WS_URL, max_size=None) as upstream:
                async for message in upstream:
                    if isinstance(message, (bytes, bytearray)):
                        await client_ws.send_bytes(message)
        except asyncio.CancelledError:
            raise
        except Exception:
            await asyncio.sleep(RETRY_DELAY_S)


async def _relay_flight_path(client_ws: WebSocket, mission_id: str):
    url = f"{MVP1_WS_BASE}/ws/missions/{mission_id}"
    raw_frames: list[dict] = []
    while True:
        try:
            async with websockets.connect(url) as upstream:
                async for message in upstream:
                    try:
                        event = json.loads(message)
                    except (TypeError, ValueError):
                        continue
                    metrics = _find_telemetry(event)
                    if metrics is None:
                        continue
                    await client_ws.send_json({
                        "type": "telemetry",
                        "position": metrics.get("position"),
                        "mission_state": metrics.get("mission_state"),
                        "battery": metrics.get("battery"),
                        "min_obstacle_distance": metrics.get("min_obstacle_distance"),
                    })
                    raw = metrics.get("raw")
                    if isinstance(raw, dict):
                        raw_frames.append(raw)
                        if str(raw.get("mission_state", "")).upper() in _TERMINAL_MISSION_STATES:
                            await _export_to_telemetry_system(mission_id, raw_frames)
                            return
            # Upstream closed cleanly without an explicit terminal frame —
            # still export whatever was captured so the run isn't lost.
            await _export_to_telemetry_system(mission_id, raw_frames)
            return
        except asyncio.CancelledError:
            raise
        except Exception:
            await asyncio.sleep(RETRY_DELAY_S)


@router.websocket("/ws/mission-view")
async def mission_view(websocket: WebSocket, mission_id: str | None = None):
    # NOTE: the telemetry-system export only fires if this websocket stays open
    # until the mission reaches a terminal state — closing the mission-view panel
    # early cancels _relay_flight_path (and its buffered frames) before export.
    await websocket.accept()

    tasks = [asyncio.create_task(_relay_point_cloud(websocket))]
    if mission_id:
        tasks.append(asyncio.create_task(_relay_flight_path(websocket, mission_id)))

    try:
        # One-way bridge (upstream -> browser); just block here until the
        # client disconnects, since the relay tasks do all the real work.
        await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        for task in tasks:
            task.cancel()
