import { getState, toMatches } from './sites.js';

const SCRIPT_ID = 'disable-projection-layers';

async function sync() {
  const { sites, enabled } = await getState();
  const matches = [];
  for (const { site, on } of sites) {
    const m = on && toMatches(site);
    if (!m) continue;
    // 権限があるパターンだけ登録する
    if (await chrome.permissions.contains({ origins: m })) matches.push(...m);
  }
  await chrome.scripting.unregisterContentScripts({ ids: [SCRIPT_ID] }).catch(() => {});
  if (enabled && matches.length) {
    await chrome.scripting.registerContentScripts([{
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

chrome.runtime.onInstalled.addListener(sync);
chrome.runtime.onStartup.addListener(sync);
chrome.storage.onChanged.addListener(sync);
chrome.permissions.onAdded.addListener(sync);
chrome.permissions.onRemoved.addListener(sync);
chrome.action.onClicked.addListener(() => chrome.runtime.openOptionsPage());
