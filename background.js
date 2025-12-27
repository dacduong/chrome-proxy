// Store credentials in memory for authentication
let proxyCredentials = {
  username: null,
  password: null
};

// Initialize on service worker startup
chrome.runtime.onInstalled.addListener(async () => {
  await restoreProxyState();
});

// Restore proxy state on browser startup
chrome.runtime.onStartup.addListener(async () => {
  await restoreProxyState();
});

// Listen for messages from popup
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'updateProxy') {
    handleProxyUpdate(message.settings)
      .then(result => sendResponse(result))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true; // Keep message channel open for async response
  }
});

// Handle proxy authentication requests
chrome.webRequest.onAuthRequired.addListener(
  (details, callbackFn) => {
    if (proxyCredentials.username && proxyCredentials.password) {
      callbackFn({
        authCredentials: {
          username: proxyCredentials.username,
          password: proxyCredentials.password
        }
      });
    } else {
      callbackFn({ cancel: false });
    }
  },
  { urls: ['<all_urls>'] },
  ['asyncBlocking']
);

async function handleProxyUpdate(settings) {
  const { server, port, username, password, includeDomains, bypassDomains, enabled } = settings;

  // Update stored credentials
  proxyCredentials.username = username || null;
  proxyCredentials.password = password || null;

  if (enabled) {
    return await enableProxy(server, port, includeDomains, bypassDomains);
  } else {
    return await disableProxy();
  }
}

function parseDomainList(domainsStr) {
  if (!domainsStr) return [];
  return domainsStr.split(',')
    .map(d => d.trim())
    .filter(d => d.length > 0);
}

function generatePacScript(server, port, includeDomains, bypassDomains) {
  const includeList = parseDomainList(includeDomains);
  const bypassList = parseDomainList(bypassDomains);
  const proxyString = `PROXY ${server}:${port}`;

  // Generate domain matching function
  // Include domains take priority - if set, only those domains use proxy
  // Bypass domains are ignored when include domains are set
  let script = `
function FindProxyForURL(url, host) {
  var dominated = function(host, domain) {
    return (host === domain) || (host.substr(host.length - domain.length - 1) === '.' + domain);
  };
`;

  if (includeList.length > 0) {
    // Include mode: only proxy specified domains
    script += `
  var includeDomains = ${JSON.stringify(includeList)};
  for (var i = 0; i < includeDomains.length; i++) {
    var pattern = includeDomains[i];
    if (pattern.startsWith('*.')) {
      if (dominated(host, pattern.substring(2))) return "${proxyString}";
    } else if (host === pattern || dominated(host, pattern)) {
      return "${proxyString}";
    }
  }
  return "DIRECT";
`;
  } else {
    // Bypass mode: proxy all except bypassed domains
    script += `
  var bypassDomains = ${JSON.stringify(bypassList)};
  for (var i = 0; i < bypassDomains.length; i++) {
    var pattern = bypassDomains[i];
    if (pattern.startsWith('*.')) {
      if (dominated(host, pattern.substring(2))) return "DIRECT";
    } else if (host === pattern || dominated(host, pattern)) {
      return "DIRECT";
    }
  }
  return "${proxyString}";
`;
  }

  script += `}`;
  return script;
}

async function enableProxy(server, port, includeDomains, bypassDomains) {
  const includeList = parseDomainList(includeDomains);
  const bypassList = parseDomainList(bypassDomains);

  let config;

  if (includeList.length > 0 || bypassList.length > 0) {
    // Use PAC script for complex domain rules
    const pacScript = generatePacScript(server, port, includeDomains, bypassDomains);
    config = {
      mode: 'pac_script',
      pacScript: {
        data: pacScript
      }
    };
  } else {
    // Simple mode: proxy all (no bypass)
    config = {
      mode: 'fixed_servers',
      rules: {
        singleProxy: {
          scheme: 'http',
          host: server,
          port: port
        }
      }
    };
  }

  try {
    await chrome.proxy.settings.set({
      value: config,
      scope: 'regular'
    });
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function disableProxy() {
  try {
    await chrome.proxy.settings.clear({ scope: 'regular' });
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
}

async function restoreProxyState() {
  try {
    const settings = await chrome.storage.local.get([
      'proxyServer',
      'proxyPort',
      'proxyUsername',
      'proxyPassword',
      'proxyIncludeDomains',
      'proxyBypassDomains',
      'proxyEnabled'
    ]);

    // Update credentials in memory
    proxyCredentials.username = settings.proxyUsername || null;
    proxyCredentials.password = settings.proxyPassword || null;

    // Restore proxy if it was enabled
    if (settings.proxyEnabled && settings.proxyServer && settings.proxyPort) {
      await enableProxy(
        settings.proxyServer,
        settings.proxyPort,
        settings.proxyIncludeDomains || '',
        settings.proxyBypassDomains || ''
      );
    }
  } catch (error) {
    console.error('Failed to restore proxy state:', error);
  }
}
