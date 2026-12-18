// 指定サイトで WebXR Layers (Projection Layer) を無効化する。
// chrome://flags/#webxr-projection-layers を切ったのと同じ状態を、できるだけ忠実にページから見せる。
(() => {
  'use strict';
  const TAG = '[WebXR no-layers]';

  const hide = (obj, name) => {
    if (!obj || !(name in obj)) return;
    try { delete obj[name]; } catch (e) {}
  };

  // 1) XRWebGLBinding から Layer 系メソッドを消す
  //    （深度センサーやカメラ画像用のメソッドは残す）
  if (typeof XRWebGLBinding !== 'undefined') {
    for (const name of ['createProjectionLayer', 'createQuadLayer', 'createCylinderLayer',
                        'createEquirectLayer', 'createCubeLayer',
                        'getSubImage', 'getViewSubImage']) {
      hide(XRWebGLBinding.prototype, name);
    }
  }

  // 2) XRRenderState.layers を「存在しない」状態にする
  //    'layers' in renderState で判定するライブラリもあるので、undefined を返すのではなく削除する
  if (typeof XRRenderState !== 'undefined') {
    hide(XRRenderState.prototype, 'layers');
    if ('layers' in XRRenderState.prototype) {
      try {
        Object.defineProperty(XRRenderState.prototype, 'layers', {
          configurable: true, enumerable: false, get() { return undefined; }
        });
      } catch (e) {}
    }
  }

  // 3) Layers 用のインターフェースそのものを隠す（typeof XRProjectionLayer などでの判定対策）
  for (const name of ['XRCompositionLayer', 'XRProjectionLayer', 'XRQuadLayer', 'XRCylinderLayer',
                      'XREquirectLayer', 'XRCubeLayer', 'XRMediaBinding', 'XRLayerEvent',
                      'XRSubImage', 'XRWebGLSubImage']) {
    hide(globalThis, name);
  }

  // 4) requestSession / offerSession の requiredFeatures / optionalFeatures から 'layers' を外す
  const stripLayers = (init) => {
    if (!init || typeof init !== 'object') return init;
    init = { ...init };
    for (const key of ['requiredFeatures', 'optionalFeatures']) {
      if (Array.isArray(init[key])) init[key] = init[key].filter(f => f !== 'layers');
    }
    return init;
  };
  if (typeof XRSystem !== 'undefined') {
    for (const method of ['requestSession', 'offerSession']) {
      const orig = XRSystem.prototype[method];
      if (typeof orig !== 'function') continue;
      XRSystem.prototype[method] = function (mode, init) {
        return orig.call(this, mode, stripLayers(init));
      };
    }
  }

  // 5) 描画負荷を下げる（設定画面の「VR の描画解像度」「アンチエイリアスを切る」）
  //    XRWebGLLayer の framebufferScaleFactor と antialias を書き換える。
  //    PCVR でフレームが間に合わず、画面が固まる・残像が出る場合の回避用。
  const readConfig = () => {
    try {
      const raw = document.documentElement && document.documentElement.dataset.webxrNoLayers;
      return raw ? JSON.parse(raw) : {};
    } catch (e) { return {}; }
  };
  if (typeof XRWebGLLayer !== 'undefined') {
    const Native = XRWebGLLayer;
    const Patched = class XRWebGLLayer extends Native {
      constructor(session, context, init) {
        const cfg = readConfig();
        const scale = Number(cfg.xrScale) > 0 && Number(cfg.xrScale) <= 1 ? Number(cfg.xrScale) : 1;
        if (scale !== 1 || cfg.xrNoAA) {
          init = { ...(init || {}) };
          if (scale !== 1) init.framebufferScaleFactor = (init.framebufferScaleFactor ?? 1) * scale;
          if (cfg.xrNoAA) init.antialias = false;
          console.info(TAG, '描画負荷を下げる設定を適用:',
                       'framebufferScaleFactor=' + (init.framebufferScaleFactor ?? 1),
                       'antialias=' + (init.antialias ?? true));
        }
        super(session, context, init);
      }
    };
    try {
      Object.defineProperty(globalThis, 'XRWebGLLayer', {
        configurable: true, writable: true, enumerable: false, value: Patched
      });
    } catch (e) {}
  }

  // 5b) VR 中の描画クリアを強制する（設定画面の「VR 中は毎フレーム画面を消去する」）
  //     ポストプロセス（EffectComposer）は renderer.autoClear を false にする。
  //     VR に入るときにポストプロセスを外すワールドでは、false のまま残って
  //     深度が消えず、入った瞬間の絵のまま固まる・残像が出ることがある。
  //     three.js の開発者ツール用フック（__THREE_DEVTOOLS__）でレンダラーを受け取り、
  //     VR の出力先へ描くときだけ autoClear を true にする。
  //     消去するのは「VR の 1 フレームで最初に VR の出力へ描くとき」だけにする。
  //     同じフレームで後から重ね描きする処理（オーバーレイ表示など）は消さない。
  let xrFrameNo = 0;        // VR の描画フレーム番号（7) で数える）
  let clearedFrameNo = -1;  // 最後に消去を強制したフレーム
  try {
    let hook = globalThis.__THREE_DEVTOOLS__;
    if (!hook) {
      hook = new EventTarget();
      Object.defineProperty(globalThis, '__THREE_DEVTOOLS__', {
        configurable: true, writable: true, enumerable: false, value: hook
      });
    }
    const seen = new WeakSet();
    hook.addEventListener('observe', (ev) => {
      const r = ev && ev.detail;
      if (!r || !r.isWebGLRenderer || seen.has(r) || typeof r.render !== 'function') return;
      seen.add(r);
      const origRender = r.render;
      let warned = false;
      r.render = function (scene, camera) {
        if (this.xr && this.xr.isPresenting) {
          const rt = this.getRenderTarget();
          // このフレームで最初に VR の出力へ描く呼び出しかどうか
          if ((!rt || rt.isXRRenderTarget) && clearedFrameNo !== xrFrameNo) {
            clearedFrameNo = xrFrameNo;
            if (!this.autoClear && readConfig().xrForceClear) {
              if (!warned) {
                warned = true;
                console.info(TAG, 'VR 中に autoClear が false だったため、描画前の消去を強制します');
              }
              this.autoClear = true;
              try { return origRender.call(this, scene, camera); }
              finally { this.autoClear = false; }
            }
          }
        }
        return origRender.call(this, scene, camera);
      };
    });
  } catch (e) {}

  if (typeof XRSession !== 'undefined') {
    // 6) updateRenderState に layers が渡されても無視して baseLayer だけにする
    const origUpdate = XRSession.prototype.updateRenderState;
    XRSession.prototype.updateRenderState = function (state) {
      if (state && 'layers' in state) {
        state = { ...state };
        delete state.layers;
        console.info(TAG, 'updateRenderState の layers を無視しました');
      }
      if (state && state.baseLayer) {
        const l = state.baseLayer;
        console.info(TAG, 'baseLayer を設定:', l.framebufferWidth + 'x' + l.framebufferHeight,
                     'antialias=' + l.antialias);
      }
      return origUpdate.call(this, state);
    };

    // 7) 診断用: VR 中の描画ループが回り続けているかを数えてログに出す
    const origRAF = XRSession.prototype.requestAnimationFrame;
    const stats = new WeakMap();
    XRSession.prototype.requestAnimationFrame = function (cb) {
      let s = stats.get(this);
      if (!s) {
        s = { frames: 0, errors: 0, start: performance.now(), reported: 0 };
        stats.set(this, s);
        console.info(TAG, 'VR セッション開始。enabledFeatures =', this.enabledFeatures);
        const timer = setInterval(() => {
          const sec = ((performance.now() - s.start) / 1000).toFixed(1);
          console.info(TAG, `VR 開始から ${sec} 秒: 描画フレーム ${s.frames} 回, エラー ${s.errors} 回`);
          if (++s.reported >= 3) clearInterval(timer);
        }, 3000);
        this.addEventListener('end', () => clearInterval(timer), { once: true });
      }
      return origRAF.call(this, (time, frame) => {
        s.frames++;
        xrFrameNo++;
        try {
          return cb(time, frame);
        } catch (e) {
          s.errors++;
          console.error(TAG, 'VR の描画処理でエラー:', e);
          throw e;
        }
      });
    };
  }

  console.info(TAG, 'WebXR projection layers disabled on', location.host);
})();
