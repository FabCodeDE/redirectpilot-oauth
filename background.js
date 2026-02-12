const STORAGE_KEY = "cfg";
const DEFAULT_CFG = { enabled: true, rules: [] };
const ALLOW_HTTP = true;
const DISABLED_BADGE_TEXT = "OFF";
const DISABLED_BADGE_COLOR = "#6b7280";

function updateActionState(cfg) {
  if (cfg.enabled) {
    chrome.action.setBadgeText({ text: "" });
    chrome.action.setTitle({ title: "RedirectPilot: OAuth" });
    return;
  }

  chrome.action.setBadgeBackgroundColor({ color: DISABLED_BADGE_COLOR });
  chrome.action.setBadgeText({ text: DISABLED_BADGE_TEXT });
  chrome.action.setTitle({ title: "RedirectPilot: OAuth (disabled)" });
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeCfg(cfg) {
  const out = { ...DEFAULT_CFG };
  if (!cfg || typeof cfg !== "object") {
    return out;
  }
  out.enabled = cfg.enabled !== false;
  if (Array.isArray(cfg.rules)) {
    out.rules = cfg.rules.map((rule) => ({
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

function buildRuleRegex(rule) {
  const rawHost = String(rule.fromHost || "").toLowerCase();
  if (!rawHost) {
    return null;
  }
  const isWildcard = rawHost.startsWith("*.");
  const hostBase = isWildcard ? rawHost.slice(2) : rawHost;
  if (!hostBase) {
    return null;
  }

  const hostPattern = isWildcard
    ? `(?:[^/]+\\.)+${escapeRegex(hostBase)}`
    : escapeRegex(hostBase);
  const scheme = ALLOW_HTTP ? "https?" : "https";

  const pathPrefix = String(rule.fromPathPrefix || "");
  if (!pathPrefix.startsWith("/")) {
    return null;
  }
  const pathPattern = `${escapeRegex(pathPrefix)}[^?#]*`;

  if (rule.requireOAuthParams === false) {
    return `^${scheme}://${hostPattern}(?::\\d+)?(${pathPattern})([?#].*)?$`;
  }

  const suffixPattern =
    "(\\?(?:[^#]*&)?(?:code|state|error)=[^#]*(?:#.*)?)";
  return `^${scheme}://${hostPattern}(?::\\d+)?(${pathPattern})${suffixPattern}$`;
}

function compileDynamicRule(rule) {
  if (!rule || rule.enabled === false) {
    return null;
  }
  if (!rule.fromHost || !rule.fromPathPrefix || !rule.toBase) {
    return null;
  }
  const regex = buildRuleRegex(rule);
  if (!regex) {
    return null;
  }

  const toBase = String(rule.toBase || "");
  const toPath = typeof rule.toPath === "string" ? rule.toPath : "";
  const substitution = toPath
    ? `${toBase}${toPath}\\2`
    : `${toBase}\\1\\2`;

  return {
    regex,
    substitution
  };
}

function buildDynamicRules(cfg) {
  if (!cfg.enabled) {
    return [];
  }
  const rules = [];
  let ruleId = 1;

  for (const rule of cfg.rules) {
    const compiled = compileDynamicRule(rule);
    if (!compiled) {
      continue;
    }
    rules.push({
      id: ruleId,
      priority: 1,
      action: {
        type: "redirect",
        redirect: { regexSubstitution: compiled.substitution }
      },
      condition: {
        regexFilter: compiled.regex,
        resourceTypes: ["main_frame"]
      }
    });
    ruleId += 1;
  }

  return rules;
}

function rebuildDynamicRules() {
  chrome.storage.sync.get(STORAGE_KEY, (result) => {
    const cfg = normalizeCfg(result[STORAGE_KEY]);
    const addRules = buildDynamicRules(cfg);
    updateActionState(cfg);

    chrome.declarativeNetRequest.getDynamicRules((existingRules) => {
      const removeRuleIds = existingRules.map((rule) => rule.id);
      chrome.declarativeNetRequest.updateDynamicRules(
        { removeRuleIds, addRules },
        () => {
          const err = chrome.runtime.lastError;
          if (err) {
            console.warn("Failed to update dynamic rules:", err.message);
          }
        }
      );
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  rebuildDynamicRules();
});

chrome.runtime.onStartup.addListener(() => {
  rebuildDynamicRules();
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "sync" && changes[STORAGE_KEY]) {
    rebuildDynamicRules();
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message && message.type === "rebuild") {
    rebuildDynamicRules();
    sendResponse({ ok: true });
  }
});
