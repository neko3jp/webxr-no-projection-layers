import { DEFAULTS, getState, normalize, saveSites, toMatches } from './sites.js';

const $ = (id) => document.getElementById(id);
const msg = (t) => { $('msg').textContent = t || ''; };
const hasPerm = (m) => chrome.permissions.contains({ origins: m });
const askPerm = (m) => chrome.permissions.request({ origins: m }).catch(() => false);

async function render() {
  const { sites, enabled, xrScale, xrNoAA, xrForceClear } = await getState();
  $('enabled').checked = enabled;
  $('xrScale').value = String(xrScale);
  if ($('xrScale').selectedIndex < 0) $('xrScale').value = '1';
  $('xrNoAA').checked = xrNoAA;
  $('xrForceClear').checked = xrForceClear;
  const list = $('list');
  list.replaceChildren();
  for (const [i, { site, on }] of sites.entries()) {
    const li = document.createElement('li');
    const label = document.createElement('label');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = on;
    cb.onchange = () => toggle(i, cb.checked);
    const name = document.createElement('span');
    name.textContent = site;
    label.append(cb, ' ', name);
    const m = toMatches(site);
    if (on && (!m || !(await hasPerm(m)))) {
      li.className = 'nop';
      name.textContent += '（アクセス許可なし・無効）';
    }
    const del = document.createElement('button');
    del.textContent = '削除';
    del.onclick = () => remove(i);
    li.append(label, del);
    list.append(li);
  }
  if (!sites.length) {
    const li = document.createElement('li');
    li.textContent = '（なし）';
    list.append(li);
  }
}

async function toggle(i, on) {
  msg();
  const { sites } = await getState();
  const m = toMatches(sites[i].site);
  // permissions.request はユーザー操作の中で呼ぶ
  if (on && m && !(await hasPerm(m)) && !(await askPerm(m))) {
    msg('アクセスが許可されなかったため ON にできませんでした。');
    return render();
  }
  sites[i].on = on;
  await saveSites(sites);
  render();
}

// 使われなくなったオリジンの権限を返す（manifest 固定の分は返せないので無視）
async function releaseUnused(removed, keep) {
  const still = new Set(keep.flatMap((s) => toMatches(s.site) || []));
  const drop = removed.flatMap((s) => toMatches(s.site) || []).filter((o) => !still.has(o));
  if (drop.length) await chrome.permissions.remove({ origins: drop }).catch(() => {});
}

async function remove(i) {
  const { sites } = await getState();
  const [gone] = sites.splice(i, 1);
  await saveSites(sites);
  await releaseUnused([gone], sites);
  render();
}

$('add').onsubmit = async (e) => {
  e.preventDefault();
  msg();
  const site = normalize($('site').value);
  const m = toMatches(site);
  if (!m) return msg('形式が正しくありません。例: example.com / https://vr.example.com/*');
  const { sites } = await getState();
  if (sites.some((s) => s.site === site)) return msg('すでに登録されています。');
  if (!(await hasPerm(m)) && !(await askPerm(m))) {
    return msg('アクセスが許可されなかったため追加しませんでした。');
  }
  await saveSites([...sites, { site, on: true }]);
  $('site').value = '';
  render();
};

$('reset').onclick = async () => {
  if (!confirm('登録サイトと設定を初期状態に戻します。よろしいですか？')) return;
  const { sites } = await getState();
  await chrome.storage.sync.set(structuredClone(DEFAULTS));
  await releaseUnused(sites, DEFAULTS.sites);
  msg();
  render();
};

$('enabled').onchange = (e) => chrome.storage.sync.set({ enabled: e.target.checked });
$('xrScale').onchange = (e) => chrome.storage.sync.set({ xrScale: Number(e.target.value) });
$('xrNoAA').onchange = (e) => chrome.storage.sync.set({ xrNoAA: e.target.checked });
$('xrForceClear').onchange = (e) => chrome.storage.sync.set({ xrForceClear: e.target.checked });
render();
