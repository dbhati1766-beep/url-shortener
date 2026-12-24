const authLoading = document.getElementById("auth-loading");
const loginSection = document.getElementById("login-section");
const loginForm = document.getElementById("login-form");
const loginUsername = document.getElementById("login-username");
const loginPassword = document.getElementById("login-password");
const loginBtn = document.getElementById("login-btn");
const loginError = document.getElementById("login-error");
const logoutBtn = document.getElementById("logout-btn");
const dashboardContent = document.getElementById("dashboard-content");

const summaryLoading = document.getElementById("summary-loading");
const summaryError = document.getElementById("summary-error");
const summaryCards = document.getElementById("summary-cards");
const totalLinksEl = document.getElementById("total-links");
const totalClicksEl = document.getElementById("total-clicks");
const averageClicksEl = document.getElementById("average-clicks");
const topLinkContainer = document.getElementById("top-link-container");

const chartLoading = document.getElementById("chart-loading");
const chartError = document.getElementById("chart-error");
const chartWrapper = document.getElementById("chart-wrapper");
const chartCanvas = document.getElementById("clicks-chart");

const linksLoading = document.getElementById("links-loading");
const linksError = document.getElementById("links-error");
const linksEmpty = document.getElementById("links-empty");
const tableWrapper = document.getElementById("table-wrapper");
const linksTbody = document.getElementById("links-tbody");
const paginationBar = document.getElementById("pagination-bar");
const prevBtn = document.getElementById("prev-btn");
const nextBtn = document.getElementById("next-btn");
const paginationInfo = document.getElementById("pagination-info");

const PAGE_LIMIT = 10;
let currentPage = 1;
let totalPages = 0;
let clicksChart = null;

function isSafeHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function clearElement(el) {
  while (el.firstChild) {
    el.removeChild(el.firstChild);
  }
}

function createSafeLink(url, label, className) {
  const anchor = document.createElement("a");
  anchor.textContent = label;
  anchor.target = "_blank";
  anchor.rel = "noopener noreferrer";
  if (className) {
    anchor.className = className;
  }
  if (isSafeHttpUrl(url)) {
    anchor.href = url;
  }
  return anchor;
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const helper = document.createElement("textarea");
  helper.value = text;
  helper.style.position = "fixed";
  helper.style.left = "-9999px";
  document.body.appendChild(helper);
  helper.select();
  document.execCommand("copy");
  document.body.removeChild(helper);
}

function formatDayLabel(isoDate) {
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const dateObj = new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])));
  return dateObj.toLocaleDateString("en-IN", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function showLoginView(message) {
  authLoading.classList.add("hidden");
  dashboardContent.classList.add("hidden");
  logoutBtn.classList.add("hidden");
  loginSection.classList.remove("hidden");

  if (clicksChart) {
    clicksChart.destroy();
    clicksChart = null;
  }
  clearElement(linksTbody);

  if (message) {
    loginError.textContent = message;
    loginError.classList.remove("hidden");
  } else {
    loginError.textContent = "";
    loginError.classList.add("hidden");
  }
}

function showDashboardView() {
  authLoading.classList.add("hidden");
  loginSection.classList.add("hidden");
  loginError.classList.add("hidden");
  dashboardContent.classList.remove("hidden");
  logoutBtn.classList.remove("hidden");

  loadSummary();
  loadClicksChart();
  loadLinks(1);
}

async function checkSession() {
  try {
    const response = await fetch("/api/auth/me");
    if (response.ok) {
      showDashboardView();
      return;
    }
    showLoginView();
  } catch {
    showLoginView("Could not reach the server. Please try again.");
  }
}

async function loadSummary() {
  summaryLoading.classList.remove("hidden");
  summaryError.classList.add("hidden");
  summaryCards.classList.add("hidden");

  try {
    const response = await fetch("/api/analytics/summary");
    if (response.status === 401) {
      showLoginView("Your session expired. Please log in again.");
      return;
    }
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || "Failed to load summary stats.");
    }

    totalLinksEl.textContent = String(data.totalLinks ?? 0);
    totalClicksEl.textContent = String(data.totalClicks ?? 0);
    averageClicksEl.textContent = String(data.averageClicks ?? 0);

    clearElement(topLinkContainer);
    if (data.topLink) {
      const linkEl = createSafeLink(
        data.topLink.shortUrl,
        data.topLink.shortCode,
        "stat-link"
      );
      const subEl = document.createElement("div");
      subEl.className = "stat-subtext";
      const clickLabel = data.topLink.clickCount === 1 ? "click" : "clicks";
      subEl.textContent = `${data.topLink.clickCount} ${clickLabel} · ${data.topLink.originalUrl}`;

      topLinkContainer.appendChild(linkEl);
      topLinkContainer.appendChild(subEl);
    } else {
      const noneEl = document.createElement("div");
      noneEl.className = "stat-subtext";
      noneEl.textContent = "No links yet";
      topLinkContainer.appendChild(noneEl);
    }

    summaryCards.classList.remove("hidden");
  } catch (error) {
    summaryError.textContent = error.message || "Could not load summary stats.";
    summaryError.classList.remove("hidden");
  } finally {
    summaryLoading.classList.add("hidden");
  }
}

async function loadClicksChart() {
  chartLoading.classList.remove("hidden");
  chartError.classList.add("hidden");
  chartWrapper.classList.add("hidden");

  try {
    const response = await fetch("/api/analytics/clicks-over-time");
    if (response.status === 401) {
      showLoginView("Your session expired. Please log in again.");
      return;
    }
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || "Failed to load click chart data.");
    }

    if (typeof Chart === "undefined") {
      throw new Error("Chart.js failed to load from the CDN. Check your internet connection.");
    }

    const days = Array.isArray(data.days) ? data.days : [];
    const labels = days.map((item) => formatDayLabel(item.date));
    const counts = days.map((item) => item.clicks);

    if (clicksChart) {
      clicksChart.destroy();
    }

    clicksChart = new Chart(chartCanvas, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Clicks",
            data: counts,
            borderColor: "#2563eb",
            backgroundColor: "rgba(37, 99, 235, 0.12)",
            borderWidth: 2.5,
            pointRadius: 4,
            pointHoverRadius: 6,
            fill: true,
            tension: 0.25,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            display: false,
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: {
              precision: 0,
            },
          },
        },
      },
    });

    chartWrapper.classList.remove("hidden");
  } catch (error) {
    chartError.textContent = error.message || "Could not load clicks chart.";
    chartError.classList.remove("hidden");
  } finally {
    chartLoading.classList.add("hidden");
  }
}

function renderLinksRows(links) {
  clearElement(linksTbody);

  for (const link of links) {
    const row = document.createElement("tr");

    const originalTd = document.createElement("td");
    originalTd.className = "cell-original";
    originalTd.appendChild(createSafeLink(link.originalUrl, link.originalUrl));

    const shortTd = document.createElement("td");
    shortTd.className = "cell-short";
    shortTd.appendChild(createSafeLink(link.shortUrl, link.shortUrl));

    const clicksTd = document.createElement("td");
    clicksTd.className = "cell-clicks";
    clicksTd.textContent = String(link.clickCount ?? 0);

    const actionTd = document.createElement("td");
    actionTd.className = "cell-action";
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "btn btn-secondary btn-sm";
    copyBtn.textContent = "Copy";
    copyBtn.addEventListener("click", async () => {
      try {
        await copyTextToClipboard(link.shortUrl);
        copyBtn.textContent = "Copied!";
        setTimeout(() => {
          copyBtn.textContent = "Copy";
        }, 1600);
      } catch {
        linksError.textContent = "Could not copy automatically. Please copy the link manually.";
        linksError.classList.remove("hidden");
      }
    });
    actionTd.appendChild(copyBtn);

    row.appendChild(originalTd);
    row.appendChild(shortTd);
    row.appendChild(clicksTd);
    row.appendChild(actionTd);

    linksTbody.appendChild(row);
  }
}

async function loadLinks(page) {
  linksLoading.classList.remove("hidden");
  linksError.classList.add("hidden");
  linksEmpty.classList.add("hidden");
  tableWrapper.classList.add("hidden");
  paginationBar.classList.add("hidden");
  prevBtn.disabled = true;
  nextBtn.disabled = true;

  try {
    const response = await fetch(`/api/links?page=${page}&limit=${PAGE_LIMIT}`);
    if (response.status === 401) {
      showLoginView("Your session expired. Please log in again.");
      return;
    }
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || "Failed to load links.");
    }

    const links = Array.isArray(data.links) ? data.links : [];
    const pagination = data.pagination || { page: 1, totalLinks: 0, totalPages: 0 };

    currentPage = pagination.page;
    totalPages = pagination.totalPages;

    if (links.length === 0) {
      linksEmpty.classList.remove("hidden");
      return;
    }

    renderLinksRows(links);
    tableWrapper.classList.remove("hidden");

    paginationInfo.textContent = `Page ${currentPage} of ${totalPages} (${pagination.totalLinks} total)`;
    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = currentPage >= totalPages;
    paginationBar.classList.remove("hidden");
  } catch (error) {
    linksError.textContent = error.message || "Could not load links.";
    linksError.classList.remove("hidden");
  } finally {
    linksLoading.classList.add("hidden");
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.classList.add("hidden");

  const username = loginUsername.value.trim();
  const password = loginPassword.value;

  if (!username || !password) {
    loginError.textContent = "Please enter both username and password.";
    loginError.classList.remove("hidden");
    return;
  }

  loginBtn.disabled = true;
  loginBtn.textContent = "Logging in...";

  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      loginError.textContent = data.error || "Login failed. Please try again.";
      loginError.classList.remove("hidden");
      return;
    }

    loginPassword.value = "";
    showDashboardView();
  } catch {
    loginError.textContent = "Network error. Please try again.";
    loginError.classList.remove("hidden");
  } finally {
    loginBtn.disabled = false;
    loginBtn.textContent = "Log in";
  }
});

logoutBtn.addEventListener("click", async () => {
  logoutBtn.disabled = true;
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } finally {
    logoutBtn.disabled = false;
    loginUsername.value = "";
    loginPassword.value = "";
    showLoginView();
  }
});

prevBtn.addEventListener("click", () => {
  if (currentPage > 1) {
    loadLinks(currentPage - 1);
  }
});

nextBtn.addEventListener("click", () => {
  if (currentPage < totalPages) {
    loadLinks(currentPage + 1);
  }
});

checkSession();
