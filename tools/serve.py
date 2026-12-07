#!/usr/bin/env python3
"""Serve the folder with caching off, so every reload gets the newest files. Usage: python3 tools/serve.py [port]"""
import http.server, os, sys
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()
port = int(sys.argv[1]) if len(sys.argv) > 1 else 48251
print(f'PocketSurvival on http://localhost:{port}/')
http.server.ThreadingHTTPServer(('', port), H).serve_forever()
