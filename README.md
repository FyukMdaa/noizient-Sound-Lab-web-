# noizient Sound Lab

Focus／Sleepの音を連続合成して配合を比較するWeb研究ツールです。Android版のDSPと音響データを取り込み、WebAssemblyとAudioWorkletで動かします。

## 起動

Emscripten 3.1.64を有効にし、以下を実行します。

```sh
./core/build.sh
python3 -m http.server 8000
```

Chromeなどで http://localhost:8000 を開きます。AudioWorkletにはlocalhostまたはHTTPSが必要です。GitHub Actionsの成果物にはビルド済みWASMが含まれます。

再生中に主要3レイヤーを変更できます。A/Bには配合を保存し、同じモード、シード、導入時間の中で切り替えます。設定はブラウザ内に保存でき、JSONでも読み書きできます。

## 現状

C++のFocusRenderer、SleepRenderer、AmbientOverlayをAndroid版から取り込んでいます。追加レイヤーの個別調整、WAV書き出し、時間位置の移動、新規の音響ロジックは今後の実装です。Androidアプリとは設定形式が異なります。
