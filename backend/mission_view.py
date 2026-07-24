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
    those events and forward it as a normalized `telemetry` tick.

Ports are configurable via env vars because MVP-1's API and the Lidar-Simulator
backend both default to :8000 (same as DERYK's own backend) — see
`repos/MVP-1/RUN_LOCAL.md` for the local port map this assumes.
"""

import asyncio
import json
import os

import websockets
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter()

LIDAR_SIM_WS_URL = os.environ.get("LIDAR_SIM_WS_URL", "ws://localhost:8091/ws/lidar")
MVP1_API_URL = os.environ.get("MVP1_API_URL", "http://localhost:8090")
MVP1_WS_BASE = MVP1_API_URL.replace("http://", "ws://").replace("https://", "wss://")

RETRY_DELAY_S = 1.0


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
            return  # mission finished / upstream closed cleanly — nothing left to relay
        except asyncio.CancelledError:
            raise
        except Exception:
            await asyncio.sleep(RETRY_DELAY_S)


@router.websocket("/ws/mission-view")
async def mission_view(websocket: WebSocket, mission_id: str | None = None):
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
