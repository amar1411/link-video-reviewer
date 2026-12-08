// Made by Amar
chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('viewer.html');
  const tabs = await chrome.tabs.query({ url });
  if (tabs.length) {
    chrome.tabs.update(tabs[0].id, { active: true });
    chrome.windows.update(tabs[0].windowId, { focused: true });
  } else {
    chrome.tabs.create({ url });
  }
});

// Sirf is extension ke apne iframes ke liye: frame-blocking headers hatao
// taaki links tool ke andar khul sakein.
async function setupRules() {
  const id = chrome.runtime.id;
  await chrome.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [1, 2],
    addRules: [
      {
        id: 1,
        priority: 1,
        action: {
          type: 'modifyHeaders',
          responseHeaders: [
            { header: 'x-frame-options', operation: 'remove' },
            { header: 'content-security-policy', operation: 'remove' },
            { header: 'content-security-policy-report-only', operation: 'remove' }
          ]
        },
        condition: { resourceTypes: ['sub_frame'], initiatorDomains: [id] }
      },
      {
        id: 2,
        priority: 1,
        action: {
          type: 'modifyHeaders',
          requestHeaders: [{ header: 'referer', operation: 'set', value: 'https://www.youtube.com/' }]
        },
        condition: {
          resourceTypes: ['sub_frame'],
          initiatorDomains: [id],
          requestDomains: ['youtube.com', 'youtube-nocookie.com']
        }
      }
    ]
  });
}
chrome.runtime.onInstalled.addListener(setupRules);
chrome.runtime.onStartup.addListener(setupRules);
setupRules();
