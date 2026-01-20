const STORAGE_KEY = "cfg";
const DEFAULT_CFG = { enabled: true, rules: [] };

let cfg = { ...DEFAULT_CFG };

function normalizeCfg(input) {
  const out = { ...DEFAULT_CFG };
  if (!input || typeof input !== "object") {
    return out;
  }
  out.enabled = input.enabled !== false;
  if (Array.isArray(input.rules)) {
    out.rules = input.rules.map((rule) => ({
      id: typeof rule.id === "string" ? rule.id : "",
      enabled: rule.enabled !== false,
      fromHost: typeof rule.fromHost === "string" ? rule.fromHost : "",
      fromPathPrefix:
        typeof rule.fromPathPrefix === "string" ? rule.fromPathPrefix : "",
      toBase: typeof rule.toBase === "string" ? rule.toBase : "",
      toPath: typeof rule.toPath === "string" ? rule.toPath : "",
      requireOAuthParams: rule.requireOAuthParams !== false
    }));
  }
  return out;
}

function formatSyncError(err) {
  const msg = err && err.message ? err.message : "Unknown error";
  if (
    msg.includes("QUOTA_BYTES") ||
    msg.includes("QUOTA_BYTES_PER_ITEM") ||
    msg.includes("MAX_WRITE_OPERATIONS")
  ) {
    return "Sync quota reached. Reduce rules or export and trim the config.";
  }
  return `Save failed: ${msg}`;
}

function showError(message) {
  const errorEl = document.getElementById("popupError");
  errorEl.textContent = message || "";
}

function saveConfig() {
  showError("");
  chrome.storage.sync.set({ [STORAGE_KEY]: cfg }, () => {
    const err = chrome.runtime.lastError;
    if (err) {
      showError(formatSyncError(err));
      return;
    }
    chrome.runtime.sendMessage({ type: "rebuild" });
  });
}

function renderRules() {
  const listEl = document.getElementById("rulesList");
  const emptyEl = document.getElementById("emptyState");
  listEl.textContent = "";

  if (!cfg.rules.length) {
    emptyEl.style.display = "block";
    return;
  }

  emptyEl.style.display = "none";
  for (const rule of cfg.rules) {
    const card = document.createElement("div");
    card.className = "rule";

    const header = document.createElement("div");
    header.className = "rule-header";

    const title = document.createElement("div");
    title.className = "rule-title";
    title.textContent = `${rule.fromHost}${rule.fromPathPrefix}`;

    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = rule.enabled !== false;
    toggle.addEventListener("change", () => {
      rule.enabled = toggle.checked;
      saveConfig();
    });

    header.appendChild(title);
    header.appendChild(toggle);

    const meta = document.createElement("div");
    meta.className = "rule-meta";
    const targetPath = rule.toPath ? rule.toPath : "(keep path)";
    const oauthFlag = rule.requireOAuthParams === false ? "any query" : "oauth";
    meta.textContent = `${rule.toBase}${targetPath} | ${oauthFlag}`;

    card.appendChild(header);
    card.appendChild(meta);
    listEl.appendChild(card);
  }
}

function render() {
  document.getElementById("globalToggle").checked = cfg.enabled !== false;
  renderRules();
}

function loadConfig() {
  chrome.storage.sync.get(STORAGE_KEY, (result) => {
    cfg = normalizeCfg(result[STORAGE_KEY]);
    render();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  const globalToggle = document.getElementById("globalToggle");
  const settingsButton = document.getElementById("openSettings");

  globalToggle.addEventListener("change", () => {
    cfg.enabled = globalToggle.checked;
    saveConfig();
  });

  settingsButton.addEventListener("click", () => {
    chrome.runtime.openOptionsPage();
  });

  loadConfig();
});
