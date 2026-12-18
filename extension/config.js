// 拡張機能の設定（描画負荷を下げる設定）をページ側の disable-layers.js に渡す
(() => {
  const KEYS = { xrScale: 1, xrNoAA: false, xrForceClear: false };
  const put = (v) => {
    const el = document.documentElement;
    if (el) el.dataset.webxrNoLayers = JSON.stringify(v);
  };
  chrome.storage.sync.get(KEYS).then(put);
  chrome.storage.onChanged.addListener(() => chrome.storage.sync.get(KEYS).then(put));
})();
