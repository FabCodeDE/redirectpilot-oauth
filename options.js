const STORAGE_KEY = "cfg";
const DEFAULT_CFG = { enabled: true, rules: [] };

let cfg = { ...DEFAULT_CFG };
let editingId = null;

function genId() {
  return `rule_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .slice(2, 6)}`;
}

function normalizeCfg(input) {
  const out = { ...DEFAULT_CFG };
  if (!input || typeof input !== "object") {
    return out;
  }
  out.enabled = input.enabled !== false;
  if (Array.isArray(input.rules)) {
    out.rules = input.rules.map((rule) => ({
      id: typeof rule.id === "string" ? rule.id : genId(),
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

function showFormError(message) {
  document.getElementById("formError").textContent = message || "";
}

function showFormWarning(message) {
  document.getElementById("formWarning").textContent = message || "";
}

function showSaveError(message) {
  document.getElementById("saveError").textContent = message || "";
}

function readForm() {
  return {
    id: editingId,
    fromHost: document.getElementById("fromHost").value,
    fromPathPrefix: document.getElementById("fromPathPrefix").value,
    toBase: document.getElementById("toBase").value,
    toPath: document.getElementById("toPath").value,
    requireOAuthParams: document.getElementById("requireOAuthParams").checked,
    enabled: document.getElementById("ruleEnabled").checked
  };
}

function sanitizeRuleInput(input) {
  const errors = [];
  const warnings = [];

  const hostInput = String(input.fromHost || "").trim().toLowerCase();
  if (!hostInput) {
    errors.push("fromHost is required.");
  }
  if (
    hostInput.includes("://") ||
    hostInput.includes("/") ||
    hostInput.includes("?") ||
    hostInput.includes("#")
  ) {
    errors.push("fromHost must be a host only.");
  }

  const hasWildcard = hostInput.startsWith("*.");
  if (hostInput.includes("*") && !hasWildcard) {
    errors.push("Wildcard is only allowed as '*.' prefix.");
  }
  if (hasWildcard && hostInput.slice(2).includes("*")) {
    errors.push("Wildcard is only allowed once at the beginning.");
  }

  const baseHost = hasWildcard ? hostInput.slice(2) : hostInput;
  if (baseHost === "localhost" || baseHost === "127.0.0.1") {
    errors.push("fromHost cannot be localhost or 127.0.0.1.");
  }

  const fromPathPrefix = String(input.fromPathPrefix || "").trim();
  if (!fromPathPrefix.startsWith("/")) {
    errors.push("fromPathPrefix must start with '/'.");
  }

  const toBaseInput = String(input.toBase || "").trim();
  let toBase = "";
  let toBaseHost = "";
  if (!toBaseInput) {
    errors.push("toBase is required.");
  } else {
    try {
      const url = new URL(toBaseInput);
      if (url.protocol !== "http:" && url.protocol !== "https:") {
        errors.push("toBase must use http or https.");
      }
      if (url.pathname !== "/" || url.search || url.hash) {
        errors.push("toBase must be an origin without a path.");
      }
      toBase = url.origin;
      toBaseHost = url.hostname.toLowerCase();
    } catch (err) {
      errors.push("toBase must be a valid URL.");
    }
  }

  const toPath = String(input.toPath || "").trim();
  if (toPath && !toPath.startsWith("/")) {
    errors.push("toPath must start with '/'.");
  }

  if (toBaseHost && baseHost && toBaseHost === baseHost) {
    warnings.push(
      "Warning: toBase host matches fromHost and may cause a redirect loop."
    );
  }

  return {
    rule: {
      id: input.id || "",
      enabled: input.enabled !== false,
      fromHost: hostInput,
      fromPathPrefix,
      toBase,
      toPath,
      requireOAuthParams: input.requireOAuthParams !== false
    },
    errors,
    warnings
  };
}

function updateRuleCount() {
  const count = cfg.rules.length;
  document.getElementById("ruleCount").textContent =
    count === 1 ? "1 rule" : `${count} rules`;
}

function updateExport() {
  document.getElementById("exportJson").value = JSON.stringify(cfg, null, 2);
}

function renderRules() {
  const listEl = document.getElementById("rulesList");
  const emptyEl = document.getElementById("emptyState");
  listEl.textContent = "";

  if (!cfg.rules.length) {
    emptyEl.classList.remove("hidden");
    return;
  }
  emptyEl.classList.add("hidden");

  for (const rule of cfg.rules) {
    const card = document.createElement("div");
    card.className = "rule-card";

    const topRow = document.createElement("div");
    topRow.className = "row";

    const title = document.createElement("div");
    title.className = "rule-title";
    title.textContent = `${rule.fromHost}${rule.fromPathPrefix}`;

    const toggle = document.createElement("input");
    toggle.type = "checkbox";
    toggle.checked = rule.enabled !== false;
    toggle.addEventListener("change", () => {
      rule.enabled = toggle.checked;
      persistConfig();
    });

    topRow.appendChild(title);
    topRow.appendChild(toggle);

    const meta = document.createElement("div");
    meta.className = "rule-meta";
    const targetPath = rule.toPath ? rule.toPath : "(keep path)";
    const oauthFlag = rule.requireOAuthParams === false ? "any query" : "oauth";
    meta.textContent = `${rule.toBase}${targetPath} | ${oauthFlag}`;

    const actionRow = document.createElement("div");
    actionRow.className = "rule-actions";

    const editButton = document.createElement("button");
    editButton.type = "button";
    editButton.className = "ghost";
    editButton.textContent = "Edit";
    editButton.addEventListener("click", () => {
      startEdit(rule);
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "danger";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", () => {
      deleteRule(rule.id);
    });

    actionRow.appendChild(editButton);
    actionRow.appendChild(deleteButton);

    card.appendChild(topRow);
    card.appendChild(meta);
    card.appendChild(actionRow);
    listEl.appendChild(card);
  }
}

function render() {
  renderRules();
  updateRuleCount();
  updateExport();
}

function persistConfig(onSuccess) {
  showSaveError("");
  chrome.storage.sync.set({ [STORAGE_KEY]: cfg }, () => {
    const err = chrome.runtime.lastError;
    if (err) {
      showSaveError(formatSyncError(err));
      return;
    }
    chrome.runtime.sendMessage({ type: "rebuild" });
    render();
    if (onSuccess) {
      onSuccess();
    }
  });
}

function resetForm() {
  editingId = null;
  document.getElementById("ruleForm").reset();
  document.getElementById("requireOAuthParams").checked = true;
  document.getElementById("ruleEnabled").checked = true;
  document.getElementById("formTitle").textContent = "Add Rule";
  document.getElementById("saveRuleBtn").textContent = "Add Rule";
  document.getElementById("cancelEdit").classList.add("hidden");
  showFormError("");
  showFormWarning("");
}

function startEdit(rule) {
  editingId = rule.id;
  document.getElementById("fromHost").value = rule.fromHost || "";
  document.getElementById("fromPathPrefix").value = rule.fromPathPrefix || "";
  document.getElementById("toBase").value = rule.toBase || "";
  document.getElementById("toPath").value = rule.toPath || "";
  document.getElementById("requireOAuthParams").checked =
    rule.requireOAuthParams !== false;
  document.getElementById("ruleEnabled").checked = rule.enabled !== false;
  document.getElementById("formTitle").textContent = "Edit Rule";
  document.getElementById("saveRuleBtn").textContent = "Save Changes";
  document.getElementById("cancelEdit").classList.remove("hidden");
  showFormError("");
  showFormWarning("");
}

function deleteRule(ruleId) {
  if (!confirm("Delete this rule?")) {
    return;
  }
  cfg.rules = cfg.rules.filter((rule) => rule.id !== ruleId);
  if (editingId === ruleId) {
    resetForm();
  }
  persistConfig();
}

function handleSubmit(event) {
  event.preventDefault();
  const { rule, errors, warnings } = sanitizeRuleInput(readForm());
  showFormWarning(warnings.join(" "));

  if (errors.length) {
    showFormError(errors.join(" "));
    return;
  }

  if (editingId) {
    const index = cfg.rules.findIndex((item) => item.id === editingId);
    if (index >= 0) {
      rule.id = editingId;
      cfg.rules[index] = rule;
    }
  } else {
    rule.id = genId();
    cfg.rules.push(rule);
  }

  persistConfig(() => {
    resetForm();
  });
}

function validateImportedCfg(input) {
  if (!input || typeof input !== "object") {
    return { errors: ["Invalid JSON object."] };
  }
  if (!Array.isArray(input.rules)) {
    return { errors: ["cfg.rules must be an array."] };
  }
  const nextCfg = {
    enabled: input.enabled !== false,
    rules: []
  };
  const errors = [];
  const seenIds = new Set();

  input.rules.forEach((rawRule, index) => {
    const { rule, errors: ruleErrors } = sanitizeRuleInput(rawRule || {});
    if (ruleErrors.length) {
      errors.push(`Rule ${index + 1}: ${ruleErrors.join(" ")}`);
      return;
    }
    if (!rule.id || seenIds.has(rule.id)) {
      rule.id = genId();
    }
    seenIds.add(rule.id);
    nextCfg.rules.push(rule);
  });

  if (errors.length) {
    return { errors };
  }
  return { cfg: nextCfg };
}

function handleImport() {
  showSaveError("");
  const text = document.getElementById("importJson").value.trim();
  if (!text) {
    showSaveError("Paste JSON before importing.");
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    showSaveError("Invalid JSON.");
    return;
  }

  const result = validateImportedCfg(parsed);
  if (result.errors) {
    showSaveError(result.errors.join(" "));
    return;
  }

  cfg = result.cfg;
  persistConfig(() => {
    document.getElementById("importJson").value = "";
  });
}

function handleCopyExport() {
  showSaveError("");
  const value = document.getElementById("exportJson").value;
  if (!value) {
    showSaveError("Nothing to copy yet.");
    return;
  }
  navigator.clipboard
    .writeText(value)
    .catch(() => showSaveError("Failed to copy to clipboard."));
}

function handleFormInput() {
  const { warnings } = sanitizeRuleInput(readForm());
  showFormWarning(warnings.join(" "));
  showFormError("");
}

function loadConfig() {
  chrome.storage.sync.get(STORAGE_KEY, (result) => {
    cfg = normalizeCfg(result[STORAGE_KEY]);
    render();
  });
}

document.addEventListener("DOMContentLoaded", () => {
  document.getElementById("ruleForm").addEventListener("submit", handleSubmit);
  document.getElementById("ruleForm").addEventListener("input", handleFormInput);
  document.getElementById("cancelEdit").addEventListener("click", resetForm);
  document.getElementById("importBtn").addEventListener("click", handleImport);
  document
    .getElementById("copyExport")
    .addEventListener("click", handleCopyExport);

  loadConfig();
});
