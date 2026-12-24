#!/usr/bin/env python3
"""Start Odeum: python3 start.py  (Ctrl+C to quit)"""
import http.server, json, os, webbrowser, functools, urllib.parse, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__))
AUDIO = ('.mp3', '.ogg', '.wav', '.flac', '.m4a', '.opus')

LIBRARY = 'https://incompetech.com/music/royalty-free/'

def download(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'Odeum/1.0'})
    with urllib.request.urlopen(request, timeout=60) as reply:
        return reply.read()

def catalog():
    path = os.path.join(HERE, 'catalog.json')
    if not os.path.exists(path):
        data = download(LIBRARY + 'pieces.json')
        json.loads(data)
        with open(path, 'wb') as f:
            f.write(data)
    with open(path, encoding='utf-8-sig') as f:
        return json.load(f)

HOSTS = ('localhost:8765', '127.0.0.1:8765')

class Handler(http.server.SimpleHTTPRequestHandler):
    def allowed(self):
        # a wrong Host means a DNS-rebinding page, and dot paths (.git) stay private
        rel = os.path.relpath(self.translate_path(self.path), HERE)
        if self.headers.get('Host') not in HOSTS or any(x.startswith('.') and x != '.' for x in rel.split(os.sep)):
            self.send_error(403)
            return False
        return True
    def reply(self, value):
        body = json.dumps(value).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def get_track(self):
        name = urllib.parse.unquote(self.headers.get('X-Filename', ''))
        try:
            if os.path.basename(name) != name or name not in [t.get('filename') for t in catalog()]:
                return self.send_error(400)
            path = os.path.join(HERE, 'sounds', name)
            if not os.path.exists(path):
                data = download(LIBRARY + 'mp3-royaltyfree/' + urllib.parse.quote(name))
                with open(path + '.part', 'wb') as f:
                    f.write(data)
                os.replace(path + '.part', path)
        except (OSError, ValueError):
            return self.send_error(502)
        self.reply(name)
    def do_HEAD(self):
        if self.allowed():
            super().do_HEAD()
    def do_GET(self):
        if not self.allowed():
            return
        if self.path == '/catalog':
            try:
                return self.reply(catalog())
            except (OSError, ValueError):
                return self.send_error(502)
        if self.path == '/sounds.json':
            names = sorted(f for f in os.listdir(os.path.join(HERE, 'sounds')) if f.lower().endswith(AUDIO))
            body = json.dumps(names).encode()
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        else:
            super().do_GET()
    def do_POST(self):
        # the custom header and Host check stop other websites from uploading here
        if not self.allowed():
            return
        if self.path == '/track':
            if not self.headers.get('X-Filename'):
                return self.send_error(400)
            return self.get_track()
        name = os.path.basename(urllib.parse.unquote(self.headers.get('X-Filename', '')))
        size = int(self.headers.get('Content-Length', 0))
        if (not name.lower().endswith(AUDIO)
                or name.startswith('.') or not 0 < size < 300_000_000):
            return self.send_error(400)
        path = os.path.join(HERE, 'sounds', name)
        stem, ext = os.path.splitext(path)
        n = 2
        while os.path.exists(path):
            path, n = f'{stem} {n}{ext}', n + 1
        with open(path, 'wb') as f:
            f.write(self.rfile.read(size))
        body = json.dumps(os.path.basename(path)).encode()
        self.send_response(200)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)
    def log_message(self, *args):
        pass

server = http.server.ThreadingHTTPServer(('127.0.0.1', 8765), functools.partial(Handler, directory=HERE))
url = 'http://localhost:8765/'
print('Odeum is running at', url, '- press Ctrl+C to quit')
webbrowser.open(url)
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
