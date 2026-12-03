"use strict";

const csrfToken = document.querySelector('meta[name="csrf-token"]').content;
const refreshSeconds = Number(document.querySelector('meta[name="refresh-seconds"]').content) || 180;

const messageBox = document.getElementById("message");
const siteTypeSelect = document.getElementById("site-type");

function showMessage(text, isError) {
  messageBox.textContent = text;
  messageBox.classList.toggle("error", Boolean(isError));
  messageBox.hidden = false;
}

async function apiRequest(path, method, body) {
  const options = { method, headers: { "X-CSRF-Token": csrfToken } };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  const response = await fetch(path, options);
  if (response.status === 401) {
    window.location.assign("/login");
    throw new Error("Session expired.");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed (${response.status}).`);
  }
  return data;
}

function formatPercent(value) {
  return value === null ? "n/a" : `${value}%`;
}

function renderSites(sites) {
  const body = document.getElementById("sites-body");
  body.replaceChildren();
  if (sites.length === 0) {
    const row = body.insertRow();
    const cell = row.insertCell();
    cell.colSpan = 4;
    cell.className = "muted";
    cell.textContent = "No managed sites yet.";
    return;
  }
  for (const site of sites) {
    const row = body.insertRow();
    row.insertCell().textContent = site.id;
    row.insertCell().textContent = site.type;
    row.insertCell().textContent = site.domains.join(", ");
    const removeButton = document.createElement("button");
    removeButton.type = "button";
    removeButton.textContent = "Remove";
    removeButton.addEventListener("click", () => removeSite(site.id));
    row.insertCell().appendChild(removeButton);
  }
}

function renderStatus(data) {
  const badge = document.getElementById("caddy-status");
  badge.textContent = data.caddy_status;
  badge.classList.toggle("active", data.caddy_status === "active");
  document.getElementById("stat-cpu").textContent = formatPercent(data.stats.cpu_percent);
  document.getElementById("stat-memory").textContent = formatPercent(data.stats.memory_percent);
  document.getElementById("stat-disk").textContent =
    data.stats.disk_free_gb === null ? "n/a" : `${data.stats.disk_free_gb} GB`;
  document.getElementById("log-output").textContent = data.log_lines.join("\n") || "(no log lines)";
  document.getElementById("updated-at").textContent = new Date().toLocaleTimeString();
  renderSites(data.sites);
}

async function refresh() {
  try {
    renderStatus(await apiRequest("/api/status", "GET"));
  } catch (error) {
    showMessage(error.message, true);
  }
}

async function runAction(button, action) {
  button.disabled = true;
  try {
    const result = await action();
    showMessage(result.message, false);
  } catch (error) {
    showMessage(error.message, true);
  } finally {
    button.disabled = false;
  }
  await refresh();
}

async function removeSite(siteId) {
  if (!window.confirm(`Remove ${siteId} from the Caddyfile?`)) {
    return;
  }
  try {
    const result = await apiRequest(`/api/sites/${encodeURIComponent(siteId)}`, "DELETE");
    showMessage(result.message, false);
  } catch (error) {
    showMessage(error.message, true);
  }
  await refresh();
}

function isApexDomain(domain) {
  return domain.trim().split(".").length === 2;
}

function toggleFormOptions() {
  const domain = document.getElementById("site-domain").value;
  const isStatic = siteTypeSelect.value === "static";
  document.getElementById("upstream-row").hidden = isStatic;
  const showWww = isStatic && isApexDomain(domain);
  document.getElementById("www-row").hidden = !showWww;
  document.getElementById("site-www").checked = showWww && document.getElementById("site-www").checked;
  document.getElementById("www-example").textContent = domain.trim().toLowerCase().replaceAll(".", "-") || "domain";
}

document.getElementById("refresh-button").addEventListener("click", refresh);
siteTypeSelect.addEventListener("change", toggleFormOptions);
document.getElementById("site-domain").addEventListener("input", toggleFormOptions);

for (const button of document.querySelectorAll("[data-caddy-action]")) {
  button.addEventListener("click", () =>
    runAction(button, () => apiRequest(`/api/caddy/${button.dataset.caddyAction}`, "POST", {})),
  );
}

document.getElementById("add-site-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const submitButton = form.querySelector("button[type=submit]");
  await runAction(submitButton, async () => {
    const result = await apiRequest("/api/sites", "POST", {
      domain: form.elements.domain.value,
      site_type: form.elements.site_type.value,
      upstream: form.elements.upstream.value,
      redirect_to_www: form.elements.redirect_to_www.checked,
    });
    form.reset();
    toggleFormOptions();
    return result;
  });
});

const caddyfileDialog = document.getElementById("caddyfile-dialog");
document.getElementById("view-caddyfile").addEventListener("click", async () => {
  try {
    const data = await apiRequest("/api/caddyfile", "GET");
    document.getElementById("caddyfile-content").textContent = data.content;
    caddyfileDialog.showModal();
  } catch (error) {
    showMessage(error.message, true);
  }
});
document.getElementById("close-caddyfile").addEventListener("click", () => caddyfileDialog.close());

refresh();
window.setInterval(refresh, refreshSeconds * 1000);
