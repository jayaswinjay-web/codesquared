"""Code Squared — local static server with COOP/COEP headers.

Serves this folder on http://127.0.0.1:8765 and sends the same cross-origin
isolation headers as _headers, so SharedArrayBuffer is available and
Python/C/C++ interactive input and the tkinter shim work exactly as on
Cloudflare Pages.

Usage:  python serve.py [port]
"""
import functools
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8765


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cross-Origin-Opener-Policy', 'same-origin')
        self.send_header('Cross-Origin-Embedder-Policy', 'credentialless')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    def guess_type(self, path):
        # .js must be served as a module-friendly JS MIME type.
        if path.endswith('.js'):
            return 'text/javascript'
        return super().guess_type(path)


if __name__ == '__main__':
    server = ThreadingHTTPServer(
        ('127.0.0.1', PORT), functools.partial(Handler, directory='.'))
    print(f'serving Code Squared on http://127.0.0.1:{PORT} with COOP/COEP',
          flush=True)
    print('open that URL in Chrome/Edge/Firefox. Ctrl+C to stop.', flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nstopped', flush=True)