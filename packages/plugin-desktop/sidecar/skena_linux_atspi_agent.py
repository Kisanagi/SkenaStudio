#!/usr/bin/env python3
"""
Skena Linux AT-SPI2 Desktop Automation Sidecar (NDJSON stdin/stdout).
Requires python3-pyatspi (AT-SPI2 accessibility enabled on the Linux desktop).
"""
import json
import subprocess
import sys
import time

try:
    import pyatspi
except ImportError:
    pyatspi = None


class LinuxDesktopAgent:
    def __init__(self):
        self.active_app = None
        self.launched_proc = None

    def _ensure_pyatspi(self):
        if pyatspi is None:
            raise RuntimeError(
                "pyatspi is not installed. On Debian/Ubuntu install: sudo apt install python3-pyatspi at-spi2-core"
            )

    def _node_dict(self, acc):
        bounds = None
        try:
            comp = acc.queryComponent()
            ext = comp.getExtents(pyatspi.DESKTOP_COORDS)
            bounds = {"x": ext.x, "y": ext.y, "width": ext.width, "height": ext.height}
        except Exception:
            pass
        pid = 0
        try:
            pid = acc.get_process_id()
        except Exception:
            pass
        return {
            "name": acc.name or "",
            "automationId": acc.name or "",
            "controlType": acc.getRoleName() or "unknown",
            "className": acc.getRoleName() or "unknown",
            "pid": pid,
            "isEnabled": True,
            "bounds": bounds,
        }

    def _find_window(self, title_contains="", pid=None, timeout_ms=5000):
        self._ensure_pyatspi()
        deadline = time.time() + (timeout_ms / 1000.0)
        needle = (title_contains or "").lower()
        desktop = pyatspi.Registry.getDesktop(0)
        while time.time() <= deadline:
            for app in desktop:
                if app is None:
                    continue
                if pid and getattr(app, "get_process_id", lambda: 0)() == pid:
                    self.active_app = app
                    return self._node_dict(app)
                for win in app:
                    if win is None:
                        continue
                    wname = (win.name or app.name or "").lower()
                    if not needle or needle in wname or needle in (app.name or "").lower():
                        self.active_app = app
                        return self._node_dict(win)
            time.sleep(0.25)
        raise RuntimeError(f'Linux AT-SPI2 window not found (title="{title_contains}", pid={pid})')

    def _walk(self, root, max_nodes=100):
        results = []
        queue = [root]
        while queue and len(results) < max_nodes:
            cur = queue.pop(0)
            if cur is None:
                continue
            results.append(cur)
            try:
                for i in range(cur.childCount):
                    queue.append(cur.getChildAtIndex(i))
            except Exception:
                pass
        return results

    def _find_control(self, payload):
        if self.active_app is None:
            raise RuntimeError("No active Linux desktop application attached")
        needle = (payload.get("automationId") or payload.get("name") or "").lower()
        role_filter = (payload.get("controlType") or "").lower()
        for acc in self._walk(self.active_app, 300):
            name = (acc.name or "").lower()
            role = (acc.getRoleName() or "").lower()
            if needle and needle not in name:
                continue
            if role_filter and role_filter not in role:
                continue
            return acc
        raise RuntimeError(f"AT-SPI2 control not found: {payload}")

    def handle(self, req):
        cmd = req.get("cmd")
        if cmd == "launch":
            app_path = req.get("appPath")
            if not app_path:
                raise RuntimeError("launch requires appPath")
            self.launched_proc = subprocess.Popen([app_path])
            return self._find_window(
                req.get("windowTitleContains", ""),
                pid=self.launched_proc.pid,
                timeout_ms=int(req.get("timeoutMs", 10000)),
            )
        if cmd == "attach":
            return self._find_window(
                req.get("windowTitleContains", ""),
                pid=req.get("pid"),
                timeout_ms=int(req.get("timeoutMs", 5000)),
            )
        if cmd == "inspect":
            if self.active_app is None:
                raise RuntimeError("No active app")
            nodes = self._walk(self.active_app, int(req.get("maxNodes", 100)))
            return [self._node_dict(n) for n in nodes]
        if cmd == "click":
            acc = self._find_control(req)
            acc.queryAction().doAction(0)
            return {"clicked": True}
        if cmd == "setText":
            acc = self._find_control(req)
            acc.queryEditableText().setTextContents(str(req.get("text", "")))
            return {"ok": True}
        if cmd == "getText":
            acc = self._find_control(req)
            try:
                t = acc.queryText()
                txt = t.getText(0, t.characterCount)
            except Exception:
                txt = acc.name or ""
            return {"text": txt}
        if cmd == "recordStart":
            return {"ok": True}
        if cmd == "shutdown":
            if self.launched_proc and self.launched_proc.poll() is None:
                self.launched_proc.terminate()
            return {"ok": True}
        raise RuntimeError(f"Unknown command: {cmd}")


def main():
    agent = LinuxDesktopAgent()
    for raw in sys.stdin:
        line = raw.strip()
        if not line:
            continue
        req_id = ""
        try:
            req = json.loads(line)
            req_id = str(req.get("id", ""))
            data = agent.handle(req)
            sys.stdout.write(json.dumps({"id": req_id, "ok": True, "data": data}) + "\n")
            sys.stdout.flush()
            if req.get("cmd") == "shutdown":
                break
        except Exception as exc:
            sys.stdout.write(json.dumps({"id": req_id, "ok": False, "error": str(exc)}) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":
    main()
