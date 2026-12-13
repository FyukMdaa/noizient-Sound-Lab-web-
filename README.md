# noizient Sound Lab

Focus／Sleepの音を連続合成して配合を比較するWeb研究ツールです。Android版のDSPと音響データを取り込み、WebAssemblyとAudioWorkletで動かします。

## 起動

Emscripten 3.1.64を有効にし、以下を実行します。

```sh
./core/build.sh
python3 -m http.server 8000
```

Chromeなどで http://localhost:8000 を開きます。AudioWorkletにはlocalhostまたはHTTPSが必要です。GitHub Actionsの成果物にはビルド済みWASMが含まれます。

## 聴き比べる

1. FocusまたはSleepを選び、停止中にシードとSleepの導入時間を決めます。
2. Aに保存し、小さな音量から再生します。Ambient Mixで雨などを加えてBに保存します。
3. AとBを切り替えると、時間とマスター音量を維持したまま主要音、環境音、ビート設定が変わります。Focusの初期パターンでは約5分までビートが出ないため、すぐ聴く場合は「一定」を選びます。
4. 厳密に同じ冒頭区間を比較するには、各設定を適用してWAVを書き出します。現在の音量も反映し、末尾100 msはフェードします。再生中の操作履歴は含みません。

JSONとブラウザ保存は従来の形式に layers と pattern を追加しました。旧ファイルはモード別の既定値で読み込みます。評価履歴は端末内に最大200件保存され、設定JSONには含まれません。

## 合成と検証

Android由来のFocusRenderer、SleepRenderer、AmbientOverlayの後に、Web版のTexturesを加算します。雨は帯域制限したノイズと短い確率的な強弱、風は低中域ノイズと異なる周期のうねりを使います。ピンクはオクターブ間隔のローパスの合成、ブラウンは低域の発散を抑えた一次フィルタによる近似です。4音は初期値0で、既存の乱数列には影響しません。集中や睡眠への効果は未検証です。

ビルド後に `node tests/engine.mjs` で再現性とWAVを検査します。ChromeとPythonのplaywrightがある環境では `CHROME=/path/to/chrome python tests/browser.py` でブラウザ操作も検査できます。Android版との設定互換と任意位置へのシークは未対応です。

## 比較用プリセット

試聴設定の「JSONを読み込む」から `presets/focus.json`（雨・風・ピンクノイズ）または `presets/sleep.json`（風・ブラウンノイズ）を選択できます。Aが標準、Bが追加音ありです。読み込むと現在の設定とA/Bが置き換わるので、残したい設定は先に書き出してください。両方とも音量は50%です。
