"""Local test site. Any host name works; Hydrogen maps *.test here."""
import html
import http.server
import io
import shutil
import ssl
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse

from PIL import Image

PAGE = '<!doctype html><meta charset=utf-8><title>{title}</title>{head}<body style="font:18px system-ui;background:{bg};padding:24px">{body}'


# A five-second clip with a tone, made once with ffmpeg, for picture-in-picture.
CLIP = tempfile.gettempdir() + '/hydrogen-uitest-clip.webm'


def clip():
    try:
        return open(CLIP, 'rb').read()
    except OSError:
        subprocess.run([shutil.which('ffmpeg'), '-y', '-loglevel', 'error',
                        '-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=25:duration=5',
                        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=5',
                        '-c:v', 'libvpx', '-b:v', '300k', '-c:a', 'libopus', CLIP], check=True)
        return open(CLIP, 'rb').read()


def png(rgb):
    out = io.BytesIO()
    Image.new('RGB', (32, 32), rgb).save(out, 'PNG')
    return out.getvalue()


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        sys.stderr.write(f'{self.headers.get("Host")} {fmt % args}\n')

    def send(self, body, kind='text/html', headers=()):
        self.send_response(200)
        self.send_header('Content-Type', kind)
        self.send_header('Cache-Control', 'no-store')
        for name, value in headers:
            self.send_header(name, value)
        self.end_headers()
        self.wfile.write(body.encode() if isinstance(body, str) else body)

    def page(self, title, body='', head='', bg='#fff'):
        self.send(PAGE.format(title=title, body=body, head=head, bg=bg))

    def do_GET(self):
        path = self.path.split('?')[0]
        port = self.server.server_port
        if path.endswith('.png'):
            colour = {'/red.png': (214, 40, 40), '/green.png': (30, 150, 70)}.get(path, (128, 128, 128))
            return self.send(png(colour), 'image/png')
        if path == '/theme.html':
            return self.page('Theme colour', '<h1>Theme colour #7b2ff7</h1>',
                             '<meta name=theme-color content="#7b2ff7"><link rel=icon href=/grey.png>')
        if path == '/icon.html':
            return self.page('Favicon colour', '<h1>Red favicon</h1>', '<link rel=icon href=/red.png>')
        if path == '/bg.html':
            return self.page('Background colour', '<h1>Teal page</h1>', '<link rel=icon href=/grey.png>', '#0f9d8a')
        if path == '/links.html':
            link = lambda i, host, extra: f'<p><a id={i} href="http://{host}:{port}/landed.html?{i}" {extra}>{i}</a></p>'
            body = (link('same', 'www.shop.test', 'target=_blank')
                    + link('samehere', 'www.shop.test', '')
                    + link('other', 'other.test', '')
                    + link('othernew', 'other.test', 'target=_blank')
                    + f'<form id=form method=post target=_blank action="http://shop.test:{port}/posted"><input name=q value=kept><button id=submit>post</button></form>'
                    + f'<button id=popup onclick="window.w=window.open(\'http://shop.test:{port}/landed.html?popup\',\'p\',\'width=400,height=300\')">popup</button>'
                    # As fusion.sophos.com does: open a window, then send it on.
                    + f'<button id=scripted onclick="const w=window.open(\'/landed.html?loading\',\'managed\');setTimeout(()=>{{w.location=\'http://shop.test:{port}/landed.html?scripted\'}},300)">scripted</button>'
                    + f'<button id=noopener onclick="window.open(\'http://www.shop.test:{port}/landed.html?noopener\',\'_blank\',\'noopener\')">noopener</button>'
                    + f'<p><a id=redirect href="/redirect">redirect</a></p>')
            return self.page('Links', body, '<link rel=icon href=/green.png>')
        if path == '/assistant':
            # A stand-in for an AI assistant's page: Enter in its box sends, and the
            # answer shows like ChatGPT's. With `prefill`, the box takes ?q= itself.
            query = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            prefill = query.get('q', [''])[0] if 'prefill' in query else ''
            script = ('<script>const box = document.getElementById("box");'
                      'box.addEventListener("keydown", e => {'
                      ' if (e.key !== "Enter" || e.shiftKey) return;'
                      ' e.preventDefault(); const text = box.value; box.value = "";'
                      ' document.title = "SENT " + text;'
                      ' const answer = document.createElement("div");'
                      ' answer.setAttribute("data-message-author-role", "assistant");'
                      ' answer.textContent = "Answer to: " + text +'
                      ' " (" + document.visibilityState + ")";'
                      ' document.body.append(answer); });</script>')
            return self.page('Assistant', '<textarea id=box style="width:600px;height:80px">'
                             f'{html.escape(prefill)}</textarea>' + script)
        if path == '/redirect':
            self.send_response(302)
            self.send_header('Location', f'http://other.test:{port}/landed.html?redirected')
            return self.end_headers()
        if path == '/login.html':
            return self.page('Login', '<h1>Cookie test</h1><script src="/probe.js"></script>'
                             f'<script src="http://pagead2.googlesyndication.com:{port}/pagead/js/adsbygoogle.js"></script>')
        if path == '/probe.js':
            return self.send('window.probeLoaded=true', 'text/javascript')
        if path.endswith('adsbygoogle.js'):
            return self.send('window.adLoaded=true', 'text/javascript')
        if path == '/badge.html':
            return self.page('Badge', '<h1>Badging API</h1>', '<link rel=icon href=/grey.png>')
        if path == '/badge-worker.js':
            return self.send("onmessage = e => e.waitUntil(e.data === 0 ? navigator.clearAppBadge() : navigator.setAppBadge(e.data))", 'text/javascript')
        if path == '/stamp':
            # The one response browsers may cache.
            self.send_response(200)
            self.send_header('Content-Type', 'text/plain')
            self.send_header('Cache-Control', 'max-age=3600')
            self.end_headers()
            return self.wfile.write(str(time.time_ns()).encode())
        if path == '/clip.webm':
            return self.send(clip(), 'video/webm')
        if path == '/video.html':
            return self.page('Video', '<video id=v src=/clip.webm autoplay loop width=640 height=360></video>',
                             '<link rel=icon href=/red.png>')
        if path == '/form.html':
            return self.page('Unsaved', '<textarea id=t></textarea>')
        if path == '/heavy':
            # For bench.mjs: a static page about the size of a web app's inbox view.
            rows = ''.join(f'<tr><td><svg width=16 height=16><circle cx=8 cy=8 r={3 + i % 5} fill="hsl({i * 37 % 360} 60% 50%)"/></svg>'
                           f'<td>Message {i}<td>Sender {i % 97}<td style="color:#666">Preview text for row {i}, with a few more words.'
                           for i in range(2000))
            return self.page('Heavy', f'<table style="border-collapse:collapse">{rows}</table>',
                             f'<link rel=icon href=/red.png><style>td{{padding:4px 8px;border-bottom:1px solid #eee}}</style>')
        name = path.strip('/') or 'index'
        return self.page(name, f'<h1>{self.headers.get("Host")}{self.path}</h1>')

    def do_POST(self):
        data = self.rfile.read(int(self.headers.get('Content-Length', 0))).decode()
        self.page('Posted', f'<p id=data>{data}</p>')


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
if len(sys.argv) > 2:
    # The same site over https on a second port, with a throwaway certificate
    # (start the browser with --ignore-certificate-errors): automatic
    # picture-in-picture only works on https:// and file://.
    folder = tempfile.mkdtemp()
    subprocess.run([shutil.which('openssl'), 'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1',
                    '-subj', '/CN=test', '-keyout', folder + '/key.pem', '-out', folder + '/cert.pem'],
                   check=True, capture_output=True)
    tls = http.server.ThreadingHTTPServer(('127.0.0.1', int(sys.argv[2])), Handler)
    context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    context.load_cert_chain(folder + '/cert.pem', folder + '/key.pem')
    tls.socket = context.wrap_socket(tls.socket, server_side=True)
    threading.Thread(target=tls.serve_forever, daemon=True).start()
http.server.ThreadingHTTPServer(('127.0.0.1', port), Handler).serve_forever()
