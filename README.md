# WebXR Projection Layers Disabler

指定したサイトでだけ WebXR Layers（Projection Layer）を無効化する Chrome 拡張機能です。
初期設定では次のサイトが OFF で登録されています。使いたいサイトを設定画面で ON にしてください。

- [XRift](https://xrift.net)（`xrift.net`）
- [three.js](https://threejs.org)（`threejs.org`）
- [VRoid Hub](https://hub.vroid.com)（`hub.vroid.com`）
- [Vket Cloud](https://cloud.vket.com)（`cloud.vket.com`）
- [Moon Rider](https://moonrider.xyz)（`moonrider.xyz`）

以前の版から更新した場合も、`moonrider.xyz` は OFF のまま一覧に追加されます（一度削除すれば、その後は追加されません）。

## ダウンロード

**[最新版の zip をダウンロード](../../releases/latest/download/webxr-no-projection-layers.zip)**
（うまく落とせない場合は [ソース一式の zip](../../archive/refs/heads/main.zip) を使い、中の `extension` フォルダを読み込んでください）

## 目的

Virtual Desktop + SteamVR や Quest Link などの PCVR 環境で、WebXR の VR を開始したときにブラウザが「応答していません」になる問題を、回避できる場合があります。

`chrome://flags/#webxr-projection-layers` を無効にすると直ることがありますが、これはブラウザ全体の設定です。
この拡張機能は、ページから Layers API（`XRWebGLBinding.createProjectionLayer`、`XRRenderState.layers`、`'layers'` feature）を見えなくすることで、指定したサイトにだけ同じような効果を出します。three.js など多くのライブラリは、自動で従来の `XRWebGLLayer` による描画に切り替わります。

## ⚠️ デメリット（一時的な回避策として使ってください）

- **WebXR + WebGPU で描画するサイトは動作しなくなります。** WebGPU での XR 描画は Layers を前提にしているためです。
- Quad / Cylinder / Equirect / Cube などのコンポジションレイヤーが使えなくなります。
- Layers 前提の最適化が効かなくなり、画質や負荷が変わることがあります。
- ブラウザや VR ランタイム側で問題が直ったら、サイトの ON をはずすか、拡張機能全体をオフにしてください。

## 拡張機能に記録される警告について

拡張機能の「エラー」に次のような記録が残ることがありますが、放置して問題ありません。

```
Unsupported feature requested: mesh-detection
Feature 'plane-detection' is not supported for mode: immersive-vr
Feature 'dom-overlay' is not supported for mode: immersive-vr
```

サイトが VR 開始時に「使えたら使う」機能（optionalFeatures）として要求したものに、PCVR の immersive-vr が対応していないという Chrome の警告です。必須ではないので VR はそのまま始まります。
拡張機能がなくても同じ警告は出ていて、普段はサイトのコンソールに出ています。この拡張機能が VR の開始処理を中継しているため、拡張機能側のエラーとして記録されます。

## インストール

1. 上のリンクから zip をダウンロードして展開する
2. `chrome://extensions` を開き、右上の「デベロッパーモード」をオンにする
3. 「パッケージ化されていない拡張機能を読み込む」で、展開したフォルダ（`manifest.json` があるフォルダ）を選ぶ
4. 設定画面で使いたいサイトを ON にし、そのタブを再読み込みする

DevTools のコンソールに `[WebXR no-layers] WebXR projection layers disabled` と出ていれば動作しています。

## 設定

拡張機能のアイコンをクリック（または拡張機能の「オプション」）で設定ページが開きます。

- **サイトごとの ON / OFF**：登録サイトのチェックで切り替えます。チェックが入っているサイトだけが対象です。
- **サイトの追加・削除**：`https://hub.vroid.com/` のような URL を貼り付けると、ドメイン部分（`hub.vroid.com`）だけを取り出して登録します。`example.com` のようにドメインを書くと、サブドメインも含めて対象になります。`https://vr.example.com/*` のような[マッチパターン](https://developer.chrome.com/docs/extensions/develop/concepts/match-patterns)でも指定できます。追加時にそのサイトへのアクセス許可を求めます。
- **全体の有効 / 無効**：オフにするとどのサイトでも何もしません（アイコンに `OFF` と表示）。
- **描画負荷を下げる（実験的）**：VR の描画解像度（100% / 85% / 70% / 50%）と、アンチエイリアスのオン・オフを選べます。Layers を無効にしても、VR に入った直後の画面のまま固まる・頭を動かしても絵が追従しない・残像が残る場合は、PC 側の描画がフレームに間に合っていない可能性があり、これで改善することがあります。ON にしているサイトすべてに適用されます。
- **VR 中は毎フレーム画面を消去する**（既定で ON）：画面全体にエフェクト（ポストプロセス）をかけるワールドで、VR に入った瞬間の絵のまま固まり、一部に残像が残る場合に試してください。エフェクトの仕組みが VR 中に画面の消去を止めたままにしていることがあり、各フレームで VR の出力に最初に描くときだけ元に戻します。同じフレームで後から重ね描きする表示（オーバーレイなど）は消しません。
- **初期状態に戻す**：登録サイトを `xrift.net`・`threejs.org`・`hub.vroid.com`・`cloud.vket.com`・`moonrider.xyz`（すべて OFF）だけに戻し、描画負荷の設定も既定に戻します。

変更後は対象タブを再読み込みしてください。

## 動作環境

Chrome 111 以降（Manifest V3）。
