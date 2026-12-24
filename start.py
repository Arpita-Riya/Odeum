#!/usr/bin/env python3
"""Start Odeum: python3 start.py  (Ctrl+C to quit)"""
import http.server, json, os, re, sys, webbrowser, functools, urllib.parse, urllib.request
HERE = os.path.dirname(os.path.abspath(__file__))
AUDIO = ('.mp3', '.ogg', '.wav', '.flac', '.m4a', '.opus')

LIBRARY = 'https://incompetech.com/music/royalty-free/'

def download(url, limit=200_000_000):
    request = urllib.request.Request(url, headers={'User-Agent': 'Odeum/1.0'})
    with urllib.request.urlopen(request, timeout=60) as reply:
        data = reply.read(limit + 1)   # never hold more than the limit in memory
    if len(data) > limit:
        raise ValueError('download too big')
    return data

def catalog():
    path = os.path.join(HERE, 'catalog.json')
    if not os.path.exists(path):
        data = download(LIBRARY + 'pieces.json', 50_000_000)
        json.loads(data)
        with open(path, 'wb') as f:
            f.write(data)
    with open(path, encoding='utf-8-sig') as f:
        return json.load(f)

HOSTS = ('localhost:8765', '127.0.0.1:8765')

OPENVERSE = 'https://api.openverse.org/v1/audio/'

def openverse_track(track_id):
    """Save an Openverse track into sounds/ and return its file name. Only ids are accepted, never URLs."""
    if not re.fullmatch(r'[0-9a-f-]{36}', track_id):
        raise ValueError('bad id')
    info = json.loads(download(OPENVERSE + track_id + '/', 1_000_000))
    url = info.get('url') or ''
    if not url.startswith('https://'):
        raise ValueError('bad url')
    ext = '.' + (info.get('filetype') or os.path.splitext(urllib.parse.urlparse(url).path)[1].lstrip('.') or 'mp3').lower()
    if ext not in AUDIO:
        ext = '.mp3'
    title = re.sub(r'[^\w\- ]+', '', info.get('title') or 'track').strip()[:60] or 'track'
    name = f'{title} [{track_id[:8]}]{ext}'
    path = os.path.join(HERE, 'sounds', name)
    if not os.path.exists(path):
        data = download(url)
        with open(path + '.part', 'wb') as f:
            f.write(data)
        os.replace(path + '.part', path)
    return name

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
        if self.path.startswith('/ovsearch?'):
            query = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            # 20 is the most Openverse allows without a key
            params = {'q': query.get('q', [''])[0][:200], 'page_size': '20'}
            if query.get('paid'):
                params['license_type'] = 'commercial'
            try:
                return self.reply(json.loads(download(OPENVERSE + '?' + urllib.parse.urlencode(params), 5_000_000)))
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
        if self.path == '/ovtrack':
            try:
                return self.reply(openverse_track(self.headers.get('X-Openverse-Id', '')))
            except (OSError, ValueError):
                return self.send_error(502)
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
if '--no-browser' not in sys.argv:
    webbrowser.open(url)
try:
    server.serve_forever()
except KeyboardInterrupt:
    pass
