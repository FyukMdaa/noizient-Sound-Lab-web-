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
        del item["tone"], item["program"], item["score"], item["layers"], item["pattern"], item["scene"], item["inputs"]
    page.set_input_files("#file", {"name":"old.json","mimeType":"application/json","buffer":json.dumps(data).encode()})
    page.wait_for_selector("text=設定を読み込みました")
    assert rain.input_value() == "0"
    assert drone.input_value() == "0"
    keys=page.locator("#keys input").first
    softness=page.locator("#soft input")
    assert keys.input_value()=="0" and softness.input_value()=="90"
    page.select_option("#program","reading")
    page.click("#save-a")
    keys.press("Home")
    softness.press("Home")
    page.click("#use-a")
    assert keys.input_value()=="45" and softness.input_value()=="98"
    for name in ["relax", "reading", "deep", "nap"]:
        page.select_option("#program", name)
        assert (keys.input_value()=="0") == (name=="relax")
        assert page.locator("#writing input").input_value() != "0"
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.locator("#intro").input_value() == "5"
    page.click("#play")
    page.wait_for_function("document.querySelector('#clock').textContent.includes('残り')")
    assert page.locator("#program").is_disabled()
    rain.press("End")
    page.click("#like")
    rain.press("ArrowLeft")
    rain.press("Home")
    rain.press("ArrowRight")
    page.click("#dislike")
    page.click("#recommend")
    page.click("#take")
    assert int(rain.input_value())>1
    page.click("#undo")
    assert rain.input_value()=="1"
    page.click("#play")
    page.click("#pulse")
    assert page.locator("#pulse-controls").is_visible()
    page.click("#pads button:first-child")
    page.wait_for_selector("text=試聴中",timeout=5000)
    assert page.inner_text("#play")=="再生"
    page.click("#pads-auto")
    assert page.inner_text("#pads-auto")=="自動演奏 OFF"
    assert not page.locator("#normal-scene").is_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.click("#save-a")
    page.click("#play")
    page.wait_for_function("document.querySelector('#transport-grid .current') !== null")
    tempo=page.locator("#groove input").first
    for name in ["broken","atmospheric","adaptive"]:
        page.click(f'button[data-key="{name}"]')
        assert page.inner_text("#status")=="再生中"
    tempo.press("End")
    assert tempo.input_value()=="130"
    page.click("#save-b")
    page.click("#use-a")
    assert tempo.input_value()=="120"
    assert page.inner_text("#pads-auto")=="自動演奏 OFF"
    page.click("#use-b")
    assert page.inner_text("#pads-auto")=="自動演奏 ON"
    page.click("#pads button+button")
    assert page.locator("#pads button+button").first.get_attribute("aria-pressed")=="false"
    assert tempo.input_value()=="130"
    with page.expect_download() as download:
        page.click("#export")
    path=download.value.path()
    assert json.loads(path.read_text())["settings"]["program"]=="adaptive"
    page.click("#play")
    page.click("#sleep")
    assert page.locator("#program").input_value()=="nap"
    page.set_input_files("#file",path)
    page.wait_for_selector("text=設定を読み込みました")
    assert tempo.input_value()=="130"
    page.reload()
    assert page.locator("#pads button+button").first.get_attribute("aria-pressed")=="false"
    assert tempo.input_value()=="130"
    assert not errors, errors
    browser.close()
server.shutdown()
