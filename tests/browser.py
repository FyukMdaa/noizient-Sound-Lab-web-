import json
import os
import threading
import wave
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from playwright.sync_api import sync_playwright

server = ThreadingHTTPServer(("127.0.0.1", 0), SimpleHTTPRequestHandler)
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"),
                                args=["--disable-dev-shm-usage"])
    page = browser.new_page(viewport={"width": 375, "height": 812})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.click("#save-a")
    rain = page.locator("#textures input").first
    rain.press("End")
    page.click("#suggest")
    drone = page.locator("#harmony input").first
    assert drone.input_value() == "34"
    page.click("#save-b")
    for mode in ["focus", "sleep"]:
        page.click("#" + mode)
        page.click("#play")
        page.wait_for_function("""document.querySelector('#status').textContent === '再生中' &&
            document.querySelector('canvas').getContext('2d').getImageData(0,115,1024,1).data
            .some((v,i)=>i%4===0 && v===136)""", timeout=10000)
        if mode == "focus":
            page.click("#use-a")
            assert rain.input_value() == "0"
            assert drone.input_value() == "0"
            page.click("#use-b")
            assert rain.input_value() == "100"
            assert drone.input_value() == "34"
            assert "保存時" in page.inner_text("#source")
            page.click("#refresh")
            assert "再生開始時" in page.inner_text("#source")
            with page.expect_download(timeout=60000) as download:
                page.click("#wav")
            with wave.open(str(download.value.path())) as clip:
                assert (clip.getnframes(), clip.getframerate(), clip.getnchannels()) == (1440000, 48000, 2)
        page.click("#play")
        assert page.inner_text("#status") == "停止中"
    with page.expect_download() as download:
        page.click("#export")
    data = json.loads(download.value.path().read_text())
    for item in [data["settings"], *data["slots"].values()]:
        del item["layers"], item["pattern"], item["scene"], item["inputs"]
    page.set_input_files("#file", {"name":"old.json","mimeType":"application/json","buffer":json.dumps(data).encode()})
    page.wait_for_selector("text=設定を読み込みました")
    assert rain.input_value() == "0"
    assert drone.input_value() == "0"
    assert not errors, errors
    browser.close()
server.shutdown()
