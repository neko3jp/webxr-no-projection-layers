// サイト指定 → マッチパターンへの変換と設定の読み書き（background と options で共用）
export const DEFAULTS = {
  enabled: true,
  // VR の描画負荷を下げる設定（XRWebGLLayer に適用）
  xrScale: 1,
  xrNoAA: false,
  xrForceClear: true,
  sites: [
    { site: 'xrift.net', on: false },
    { site: 'threejs.org', on: false },
    { site: 'hub.vroid.com', on: false },
    { site: 'cloud.vket.com', on: false },
    { site: 'moonrider.xyz', on: false }
  ]
};
const MATCH_RE = /^(\*|https?):\/\/(\*|\*\.[^/*]+|[^/*]+)\/.*$/;

// 入力をそろえる
// "https://hub.vroid.com/models?x" や "hub.vroid.com/" → "hub.vroid.com"
// "*" を含むものはマッチパターンとしてそのまま扱う
export function normalize(input) {
  let s = input.trim();
  if (!s || s.includes('*')) return s;
  if (!s.includes('://')) s = 'https://' + s;
  try {
    const u = new URL(s);
    if (!/^https?:$/.test(u.protocol)) return input.trim();
    return u.hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return input.trim();
  }
}

// "example.com" → example.com とそのサブドメイン
// "https://foo.example.com/*" のようなマッチパターンはそのまま使う
export function toMatches(entry) {
  const s = entry.trim();
  if (!s) return null;
  if (s.includes('://')) return MATCH_RE.test(s) ? [s] : null;
  const host = s.replace(/\/.*$/, '').toLowerCase();
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host)) return null;
  return [`*://${host}/*`, `*://*.${host}/*`];
}

export async function getState() {
  const st = await chrome.storage.sync.get(structuredClone(DEFAULTS));
  // 1.1.0 の形式（文字列の配列）からの移行
  st.sites = st.sites.map((s) => (typeof s === 'string' ? { site: s, on: true } : s));
  return st;
}

// 新しい版で既定に加えたサイトを、すでに設定を保存している人の一覧にも一度だけ足す
// （一度足したものは、あとで削除されても足し直さない）
const ADDED_LATER = ['moonrider.xyz'];
export async function addNewDefaults() {
  const { sites, seededSites = [] } = await chrome.storage.sync.get(['sites', 'seededSites']);
  const todo = ADDED_LATER.filter((s) => !seededSites.includes(s));
  if (!todo.length) return;
  const set = { seededSites: [...seededSites, ...todo] };
  if (Array.isArray(sites)) {
    const have = new Set(sites.map((s) => (typeof s === 'string' ? s : s.site)));
    const add = todo.filter((s) => !have.has(s)).map((site) => ({ site, on: false }));
    if (add.length) set.sites = [...sites, ...add];
  }
  await chrome.storage.sync.set(set);
}

export const saveSites = (sites) => chrome.storage.sync.set({ sites });
