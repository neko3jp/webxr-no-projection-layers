// 指定サイトで WebXR Layers (Projection Layer) を無効化する。
// chrome://flags/#webxr-projection-layers を切ったのと同じ状態をページから見せる。
(() => {
  'use strict';
  const TAG = '[WebXR no-layers]';

  // 1) XRWebGLBinding から Layer 生成系メソッドを消す
  if (typeof XRWebGLBinding !== 'undefined') {
    for (const name of ['createProjectionLayer', 'createQuadLayer', 'createCylinderLayer',
                        'createEquirectLayer', 'createCubeLayer']) {
      try { delete XRWebGLBinding.prototype[name]; } catch (e) {}
    }
  }

  // 2) XRRenderState.layers を undefined に見せる（three.js 等はこれで Layers 対応を判定）
  if (typeof XRRenderState !== 'undefined') {
    try {
      Object.defineProperty(XRRenderState.prototype, 'layers', {
        configurable: true, enumerable: true, get() { return undefined; }
      });
    } catch (e) {}
  }

  // 3) requestSession の requiredFeatures / optionalFeatures から 'layers' を外す
  if (navigator.xr && typeof XRSystem !== 'undefined') {
    const orig = XRSystem.prototype.requestSession;
    XRSystem.prototype.requestSession = function (mode, init) {
      if (init && typeof init === 'object') {
        init = { ...init };
        for (const key of ['requiredFeatures', 'optionalFeatures']) {
          if (Array.isArray(init[key])) init[key] = init[key].filter(f => f !== 'layers');
        }
      }
      return orig.call(this, mode, init);
    };
  }

  // 4) updateRenderState に layers が渡されても無視して baseLayer だけにする
  if (typeof XRSession !== 'undefined') {
    const origUpdate = XRSession.prototype.updateRenderState;
    XRSession.prototype.updateRenderState = function (state) {
      if (state && 'layers' in state) {
        state = { ...state };
        delete state.layers;
      }
      return origUpdate.call(this, state);
    };
  }

  console.info(TAG, 'WebXR projection layers disabled on', location.host);
})();
