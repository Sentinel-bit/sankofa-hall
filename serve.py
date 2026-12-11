#!/usr/bin/env python3
"""Local server for Sankofa Hall. Serves the folder, saves edits from the content editor and (optionally)
collects analytics. It listens on this computer only unless you pass --lan."""
import argparse, base64, binascii, http.server, json, os, re, shutil, socket, socketserver, ssl, sys, threading, time, webbrowser
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MAX_BODY = 60 * 1024 * 1024
LOCK = threading.Lock()
TYPES = {'.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.glb': 'model/gltf-binary',
         '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.css': 'text/css', '.html': 'text/html',
         '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.md': 'text/plain'}
UPLOAD = re.compile(r'^data:(image/jpeg|image/png|image/webp|model/gltf-binary);base64,')
EXT = {'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp', 'model/gltf-binary': '.glb'}
MAGIC = {'.jpg': b'\xff\xd8\xff', '.png': b'\x89PNG', '.webp': b'RIFF', '.glb': b'glTF'}


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, **TYPES}

    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(ROOT), **k)

    def log_message(self, fmt, *args):
        if self.server.verbose:
            super().log_message(fmt, *args)

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    # Only answer for the names this server was started under (blocks DNS rebinding).
    def host_ok(self):
        host = (self.headers.get('Host') or '').rsplit(':', 1)[0].strip('[]').lower()
        return host in self.server.hosts

    def send_json(self, code, obj):
        body = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def local_client(self):
        return self.client_address[0] in ('127.0.0.1', '::1', '::ffff:127.0.0.1')

    def blocked_path(self):
        p = self.path.split('?')[0].lower()
        return p.startswith('/data') or '/.' in p or p.startswith('/tools')

    def do_GET(self):
        if not self.host_ok():
            return self.send_error(403, 'Unknown host name')
        path = self.path.split('?')[0]
        if path == '/api/status':
            return self.send_json(200, {'editor': self.local_client()})
        if path == '/api/analytics':
            if not self.local_client():
                return self.send_error(403)
            f = ROOT / 'data' / 'analytics.jsonl'
            rows = []
            if f.exists():
                for line in f.read_text(encoding='utf-8').splitlines()[-20000:]:
                    try:
                        rows.append(json.loads(line))
                    except ValueError:
                        pass
            return self.send_json(200, rows)
        if self.blocked_path():
            return self.send_error(404)
        return super().do_GET()

    def do_HEAD(self):
        if not self.host_ok() or self.blocked_path():
            return self.send_error(404)
        return super().do_HEAD()

    def list_directory(self, path):
        self.send_error(404)

    def read_json(self, limit):
        n = int(self.headers.get('Content-Length') or 0)
        if n <= 0 or n > limit:
            raise ValueError('Request is empty or too large')
        return json.loads(self.rfile.read(n))

    def same_origin(self):
        origin = self.headers.get('Origin')
        if origin and origin.split('://', 1)[-1] != self.headers.get('Host'):
            return False
        # a custom header cannot be sent cross-site without a preflight, which this server never grants
        return self.headers.get('X-Sankofa') == '1'

    def do_POST(self):
        if not self.host_ok() or not self.same_origin():
            return self.send_error(403)
        try:
            if self.path == '/api/analytics':
                row = self.read_json(64 * 1024)
                if not isinstance(row, dict):
                    raise ValueError('Expected an object')
                (ROOT / 'data').mkdir(exist_ok=True)
                f = ROOT / 'data' / 'analytics.jsonl'
                with LOCK:
                    if f.exists() and f.stat().st_size > 20 * 1024 * 1024:
                        f.replace(f.with_suffix('.old.jsonl'))
                    with f.open('a', encoding='utf-8') as out:
                        out.write(json.dumps(row) + '\n')
                return self.send_json(200, {'ok': True})
            if self.path == '/api/content':
                if not self.local_client():
                    return self.send_error(403, 'Saving is only allowed from this computer')
                return self.send_json(200, save_content(self.read_json(MAX_BODY)))
            return self.send_error(404)
        except (ValueError, KeyError, TypeError, binascii.Error) as e:
            return self.send_json(400, {'error': str(e)})


def save_content(data):
    museum, exhibits, people = data['museum'], data['exhibits'], data['people']
    if not isinstance(exhibits, list) or not isinstance(museum.get('rooms'), list) or not isinstance(people.get('visitors'), list):
        raise ValueError('Content has the wrong shape')
    if len(museum['rooms']) < 2:
        raise ValueError('Keep at least two rooms')
    ids = set()
    uploads = ROOT / 'assets' / 'uploads'
    pending = []
    for e in exhibits:
        if not re.fullmatch(r'[a-z0-9][a-z0-9-]{0,59}', str(e.get('id', ''))) or e['id'] in ids:
            raise ValueError('Every exhibit needs a unique id (letters, numbers, dashes): %r' % e.get('id'))
        ids.add(e['id'])
        if not str(e.get('title', '')).strip():
            raise ValueError('Exhibit %s has no title' % e['id'])
        for key in ('image', 'model'):
            v = e.get(key)
            if isinstance(v, str) and v.startswith('data:'):
                m = UPLOAD.match(v)
                if not m or (key == 'model') != (m.group(1) == 'model/gltf-binary'):
                    raise ValueError('Unsupported %s upload on %s' % (key, e['id']))
                raw = base64.b64decode(v[m.end():], validate=True)
                ext = EXT[m.group(1)]
                if not raw.startswith(MAGIC[ext]):
                    raise ValueError('The %s for %s is not a valid %s file' % (key, e['id'], ext))
                name = '%s-%s-%d%s' % (e['id'], key, int(time.time() * 1000), ext)
                pending.append((uploads / name, raw))
                e[key] = 'assets/uploads/' + name
    with LOCK:
        if pending:
            uploads.mkdir(parents=True, exist_ok=True)
        for path, raw in pending:
            path.write_bytes(raw)
        backup = ROOT / 'data' / 'backups' / time.strftime('%Y%m%d-%H%M%S')
        backup.mkdir(parents=True, exist_ok=True)
        for name, obj in (('museum', museum), ('exhibits', exhibits), ('people', people)):
            f = ROOT / 'content' / (name + '.json')
            if f.exists():
                shutil.copy2(f, backup / f.name)
            tmp = f.with_suffix('.tmp')
            tmp.write_text(json.dumps(obj, indent=1, ensure_ascii=False), encoding='utf-8')
            os.replace(tmp, f)
    return {'ok': True, 'exhibits': exhibits}


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = os.name != 'nt'


def lan_address():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))
        return s.getsockname()[0]
    except OSError:
        return None
    finally:
        s.close()


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--port', type=int, default=8080)
    ap.add_argument('--lan', action='store_true', help='also serve other devices on your network (headsets, phones)')
    ap.add_argument('--cert', help='TLS certificate file (headsets need HTTPS over a network)')
    ap.add_argument('--key', help='TLS key file')
    ap.add_argument('--open', action='store_true', help='open the gallery in a browser')
    ap.add_argument('--verbose', action='store_true')
    a = ap.parse_args()
    srv = Server(('0.0.0.0' if a.lan else '127.0.0.1', a.port), Handler)
    srv.verbose = a.verbose
    srv.hosts = {'localhost', '127.0.0.1', '::1'}
    ip = lan_address() if a.lan else None
    if ip:
        srv.hosts |= {ip, socket.gethostname().lower()}
    scheme = 'http'
    if a.cert:
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        ctx.load_cert_chain(a.cert, a.key)
        srv.socket = ctx.wrap_socket(srv.socket, server_side=True)
        scheme = 'https'
    url = '%s://localhost:%d/' % (scheme, a.port)
    print('Sankofa Hall is running at', url)
    print('  Editor     ', url + 'editor.html')
    print('  Analytics  ', url + 'analytics.html')
    if ip:
        print('  On your network: %s://%s:%d/' % (scheme, ip, a.port))
    print('Press Ctrl+C to stop.')
    if a.open:
        webbrowser.open(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print()


if __name__ == '__main__':
    main()
