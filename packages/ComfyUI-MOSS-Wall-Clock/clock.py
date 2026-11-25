import logging
import threading
import time
import uuid
from functools import wraps


class Clock:
    def __init__(self):
        self.lock = threading.RLock()
        self.epoch = str(uuid.uuid4())
        self.revision = 0
        self.state = {"status": "idle", "prompt_id": None, "elapsed_ms": 0,
                      "started_at": None, "ended_at": None}
        self.started = None

    def snapshot(self):
        with self.lock:
            now = time.perf_counter_ns()
            result = dict(self.state, epoch=self.epoch, revision=self.revision,
                          server_ms=now / 1_000_000)
            if self.state["status"] == "running":
                result["elapsed_ms"] = (now - self.started) / 1_000_000
            return result

    def event(self, event, data):
        with self.lock:
            pid = data.get("prompt_id")
            if event == "execution_start" and pid:
                if self.state["status"] == "running" and pid == self.state["prompt_id"]:
                    return None
                self.started = time.perf_counter_ns()
                self.state = dict(status="running", prompt_id=pid, elapsed_ms=0,
                                  started_at=data.get("timestamp", time.time() * 1000), ended_at=None)
            elif event in ("execution_success", "execution_error", "execution_interrupted"):
                if self.state["status"] != "running" or pid != self.state["prompt_id"]:
                    return None
                self.state.update(status={"execution_success": "complete", "execution_error": "error",
                                          "execution_interrupted": "cancelled"}[event],
                                  elapsed_ms=(time.perf_counter_ns() - self.started) / 1_000_000,
                                  ended_at=data.get("timestamp", time.time() * 1000))
            else:
                return None
            self.revision += 1
            return self.snapshot()


def install():
    from server import PromptServer
    from aiohttp import web
    server = PromptServer.instance
    if getattr(server, "_ge_rgb_clock", None) is not None:
        return
    clock = Clock()
    original = server.send_sync

    @wraps(original)
    def send_sync(event, data, sid=None):
        # Observe the execution boundary before the websocket delivery is queued.
        # Monitoring must never prevent the original ComfyUI event from being sent.
        snapshot = None
        try:
            if isinstance(data, dict):
                snapshot = clock.event(event, data)
        except Exception:
            logging.exception("RGB wall clock observer failed")
        result = original(event, data, sid)
        if snapshot is not None:
            try:
                original("ge_rgb_clock", snapshot)
            except Exception:
                logging.exception("RGB wall clock broadcast failed")
        return result

    @server.routes.get("/ge_rgb_clock/state")
    async def state(request):
        return web.json_response(clock.snapshot(), headers={"Cache-Control": "no-store"})

    server._ge_rgb_clock = clock
    server.send_sync = send_sync
