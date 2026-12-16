"""Start the dashboard on an available loopback port."""
import socket
import threading
import webbrowser
from urllib.request import build_opener, ProxyHandler

import uvicorn
from app import app


def run(open_page=webbrowser.open):
    with socket.socket() as listener:
        try:
            listener.bind(("127.0.0.1", 8000))
        except OSError:
            listener.bind(("127.0.0.1", 0))
        url = f"http://127.0.0.1:{listener.getsockname()[1]}"
        server = uvicorn.Server(uvicorn.Config(app))
        worker = threading.Thread(target=server.run, kwargs={"sockets": [listener]}, daemon=True)
        worker.start()
        try:
            while worker.is_alive() and not server.started:
                worker.join(.05)
            if not server.started:
                raise RuntimeError("Server failed to start")
            client = build_opener(ProxyHandler({}))
            for path in ("/", "/static/app.js", "/static/style.css", "/api/dashboard", "/api/positions"):
                with client.open(url + path, timeout=5) as response:
                    response.read()
            print(f"Open {url}  |  Press Ctrl+C to stop", flush=True)
            open_page(url)
            while worker.is_alive():
                worker.join(.5)
        except KeyboardInterrupt:
            pass
        finally:
            server.should_exit = True
            worker.join(5)


if __name__ == "__main__":
    run()
