chrome.action.onClicked.addListener(async (tab) => {
  const newTabUrl = chrome.runtime.getURL("slv-iiif-image-tab.html");

  if (tab.url === newTabUrl) {
    chrome.tabs.reload(tab.id);
  } else {
    chrome.tabs.create({ url: newTabUrl });
  }
});
