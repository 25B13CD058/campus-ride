from typing import Any
from fastapi import WebSocket


class FleetConnectionManager:
    """Broadcasts live occupancy, GPS, trip, and alert events to connected supervisor/driver dashboards."""

    def __init__(self):
        self.active: list[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        await websocket.accept()
        self.active.append(websocket)

    def disconnect(self, websocket: WebSocket):
        if websocket in self.active:
            self.active.remove(websocket)

    async def broadcast(self, event_type: str, payload: dict[str, Any]):
        dead = []
        message = {"event": event_type, "data": payload}
        for ws in self.active:
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


fleet_ws = FleetConnectionManager()
