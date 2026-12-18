import { addNewDefaults, getState, toMatches } from './sites.js';

const SCRIPT_ID = 'disable-projection-layers';
const CONFIG_ID = 'disable-projection-layers-config';

async function sync() {
  const { sites, enabled } = await getState();
  const matches = [];
  for (const { site, on } of sites) {
    const m = on && toMatches(site);
    if (!m) continue;
    // 権限があるパターンだけ登録する
    if (await chrome.permissions.contains({ origins: m })) matches.push(...m);
  }
  // 登録済みのものだけ外す（存在しない id を渡すと全体が失敗するため）
  const ids = (await chrome.scripting.getRegisteredContentScripts())
    .map((s) => s.id).filter((id) => id === CONFIG_ID || id === SCRIPT_ID);
  if (ids.length) await chrome.scripting.unregisterContentScripts({ ids }).catch(() => {});
  if (enabled && matches.length) {
    await chrome.scripting.registerContentScripts([{
      // 設定値をページ側（MAIN world）へ渡す
      id: CONFIG_ID,
      js: ['config.js'],
      matches,
      runAt: 'document_start',
      allFrames: true,
      world: 'ISOLATED',
      persistAcrossSessions: true
    }, {
      id: SCRIPT_ID,
      js: ['disable-layers.js'],
      matches,
      runAt: 'document_start',
      allFrames: true,
      world: 'MAIN',
      persistAcrossSessions: true
    }]);
  }
  chrome.action.setBadgeText({ text: enabled ? '' : 'OFF' });
}

chrome.runtime.onInstalled.addListener(async () => {
  await addNewDefaults().catch(() => {});
  sync();
});
chrome.runtime.onStartup.addListener(sync);
chrome.storage.onChanged.addListener(sync);
chrome.permissions.onAdded.addListener(sync);
chrome.permissions.onRemoved.addListener(sync);
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
