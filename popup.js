document.addEventListener('DOMContentLoaded', init);

const serverInput = document.getElementById('server');
const portInput = document.getElementById('port');
const usernameInput = document.getElementById('username');
const passwordInput = document.getElementById('password');
const includeDomainsInput = document.getElementById('includeDomains');
const bypassDomainsInput = document.getElementById('bypassDomains');
const enabledCheckbox = document.getElementById('enabled');
const saveButton = document.getElementById('save');
const statusElement = document.getElementById('status');
const messageElement = document.getElementById('message');

async function init() {
  await loadSettings();
  saveButton.addEventListener('click', saveSettings);
}

async function loadSettings() {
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

    serverInput.value = settings.proxyServer || '';
    portInput.value = settings.proxyPort || '';
    usernameInput.value = settings.proxyUsername || '';
    passwordInput.value = settings.proxyPassword || '';
    includeDomainsInput.value = settings.proxyIncludeDomains || '';
    bypassDomainsInput.value = settings.proxyBypassDomains || '';
    enabledCheckbox.checked = settings.proxyEnabled || false;

    updateStatusDisplay(settings.proxyEnabled || false);
  } catch (error) {
    showMessage('Failed to load settings', 'error');
  }
}

async function saveSettings() {
  const server = serverInput.value.trim();
  const port = parseInt(portInput.value, 10);
  const username = usernameInput.value.trim();
  const password = passwordInput.value;
  const includeDomains = includeDomainsInput.value.trim();
  const bypassDomains = bypassDomainsInput.value.trim();
  const enabled = enabledCheckbox.checked;

  // Validation
  if (enabled) {
    if (!server) {
      showMessage('Server is required when proxy is enabled', 'error');
      return;
    }
    if (!port || port < 1 || port > 65535) {
      showMessage('Please enter a valid port (1-65535)', 'error');
      return;
    }
  }

  try {
    // Save settings to storage
    await chrome.storage.local.set({
      proxyServer: server,
      proxyPort: port || null,
      proxyUsername: username,
      proxyPassword: password,
      proxyIncludeDomains: includeDomains,
      proxyBypassDomains: bypassDomains,
      proxyEnabled: enabled
    });

    // Send message to background script to apply proxy settings
    const response = await chrome.runtime.sendMessage({
      action: 'updateProxy',
      settings: {
        server,
        port,
        username,
        password,
        includeDomains,
        bypassDomains,
        enabled
      }
    });

    if (response && response.success) {
      updateStatusDisplay(enabled);
      showMessage('Settings saved successfully', 'success');
    } else {
      showMessage(response?.error || 'Failed to apply proxy settings', 'error');
    }
  } catch (error) {
    showMessage('Failed to save settings: ' + error.message, 'error');
  }
}

function updateStatusDisplay(enabled) {
  statusElement.textContent = enabled ? 'Enabled' : 'Disabled';
  statusElement.className = 'status-value ' + (enabled ? 'enabled' : 'disabled');
}

function showMessage(text, type) {
  messageElement.textContent = text;
  messageElement.className = 'message ' + type;

  // Auto-hide after 3 seconds
  setTimeout(() => {
    messageElement.className = 'message';
  }, 3000);
}
