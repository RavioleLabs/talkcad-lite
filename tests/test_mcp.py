"""The program against a small fake TalkCAD: the address, the tools, the key it sends, and the files it saves."""
import asyncio
import json
import os
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import talkcad_mcp as t  # noqa: E402

KEY = "abcdefghijklmnopqrstuvwxyz234567"
seen = []


class Fake(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def answer(self):
        n = int(self.headers.get("Content-Length") or 0)
        body = json.loads(self.rfile.read(n) or b"{}") if n else {}
        seen.append((self.command, self.path, self.headers.get("Authorization"), body))
        code, out = 200, {"ok": True}
        if self.headers.get("Authorization") != f"Bearer {KEY}":
            code, out = 401, {"error": "This TalkCAD address does not exist any more."}
        elif self.path == "/api/active":
            out = {"part": "plate", "code": "Q4M2", "url": "http://x/?doc=plate", "pages": 1, "parts": ["plate"]}
        elif self.path == "/api/docs":
            out = {"documents": ["plate"], "codes": {"plate": "Q4M2"}}
        elif self.path.startswith("/api/link/tool"):
            out = {"stopped": body.get("detail") == "stop"}
        elif "/export" in self.path:
            self.send_response(200)
            self.end_headers()
            return self.wfile.write(b"ISO-10303-21;")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(out).encode())
    do_GET = do_POST = answer


class Program(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.srv = ThreadingHTTPServer(("127.0.0.1", 0), Fake)
        threading.Thread(target=cls.srv.serve_forever, daemon=True).start()
        cls.site = f"http://127.0.0.1:{cls.srv.server_port}"

    @classmethod
    def tearDownClass(cls):
        cls.srv.shutdown()
        cls.srv.server_close()

    def setUp(self):
        t.SITE, t.KEY = self.site, KEY
        t.STATE.update(part=None, client="")
        seen.clear()

    def test_address(self):
        self.assertEqual(t.address(f" https://talkcad.raviolelabs.com/mcp/{KEY}/ "), ("https://talkcad.raviolelabs.com", KEY))
        self.assertEqual(t.address(f"https://talkcad.raviolelabs.com/w/{KEY}")[1], KEY)
        for bad in ("", "https://talkcad.raviolelabs.com", f"http://talkcad.raviolelabs.com/mcp/{KEY}", "https://talkcad.raviolelabs.com/mcp/short", f"https://a b/mcp/{KEY}"):
            with self.assertRaises(ValueError, msg=bad):
                t.address(bad)

    def test_tools(self):
        names = {x.name for x in asyncio.run(t.mcp.list_tools())}
        self.assertEqual(len(names), 23)
        self.assertLessEqual({"cad_active", "cad_listen", "cad_apply", "cad_render", "cad_drawing", "cad_export"}, names)

    def test_export_is_saved_and_replaces_nothing(self):
        with tempfile.TemporaryDirectory() as d:
            a, b = (json.loads(t.cad_export(format="step", folder=d))["path"] for _ in range(2))
            self.assertEqual([os.path.basename(a), os.path.basename(b)], ["plate.step", "plate_2.step"])
            with open(a, "rb") as fh:
                self.assertEqual(fh.read(), b"ISO-10303-21;")
            with self.assertRaises(t.ToolError):
                t.cad_export(format="step", folder=os.path.join(d, "missing"))
        self.assertTrue(all(s[2] == f"Bearer {KEY}" for s in seen))
        self.assertIn("tool_over", "".join(s[1] for s in seen))

    def test_a_wrong_key_says_so(self):
        t.KEY = "z" * 32
        with self.assertRaisesRegex(t.ToolError, "does not exist"):
            t._call("GET", "/api/docs")


if __name__ == "__main__":
    unittest.main()
