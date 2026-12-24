const form = document.getElementById("shorten-form");
const urlInput = document.getElementById("url-input");
const shortenBtn = document.getElementById("shorten-btn");
const loadingBox = document.getElementById("loading-box");
const errorBox = document.getElementById("error-box");
const resultCard = document.getElementById("result-card");
const shortLinkOutput = document.getElementById("short-link-output");
const originalUrlOutput = document.getElementById("original-url-output");
const copyBtn = document.getElementById("copy-btn");

let latestShortUrl = "";

function isSafeHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function showLoading(isLoading) {
  loadingBox.classList.toggle("hidden", !isLoading);
  shortenBtn.disabled = isLoading;
  shortenBtn.textContent = isLoading ? "Shortening..." : "Shorten";
}

function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.remove("hidden");
}

function hideError() {
  errorBox.textContent = "";
  errorBox.classList.add("hidden");
}

function hideResult() {
  resultCard.classList.add("hidden");
  latestShortUrl = "";
  copyBtn.textContent = "Copy";
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return;
  }

  // Fallback for browsers where navigator.clipboard is unavailable
  const helper = document.createElement("textarea");
  helper.value = text;
  helper.style.position = "fixed";
  helper.style.left = "-9999px";
  document.body.appendChild(helper);
  helper.select();
  document.execCommand("copy");
  document.body.removeChild(helper);
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideError();
  hideResult();

  const rawUrl = urlInput.value.trim();

  if (!rawUrl) {
    showError("Please enter a URL to shorten.");
    urlInput.focus();
    return;
  }

  if (!isSafeHttpUrl(rawUrl)) {
    showError("Please enter a valid URL starting with http:// or https://.");
    urlInput.focus();
    return;
  }

  showLoading(true);

  try {
    const response = await fetch("/api/links", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ originalUrl: rawUrl }),
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      showError(data.error || "Could not shorten this URL. Please try again.");
      return;
    }

    latestShortUrl = data.shortUrl || "";
    shortLinkOutput.textContent = latestShortUrl;
    if (isSafeHttpUrl(latestShortUrl)) {
      shortLinkOutput.href = latestShortUrl;
    } else {
      shortLinkOutput.removeAttribute("href");
    }

    originalUrlOutput.textContent = data.originalUrl || rawUrl;
    resultCard.classList.remove("hidden");
    urlInput.value = "";
  } catch {
    showError("Network error. Make sure the server is running and try again.");
  } finally {
    showLoading(false);
  }
});

copyBtn.addEventListener("click", async () => {
  if (!latestShortUrl) return;

  try {
    await copyTextToClipboard(latestShortUrl);
    copyBtn.textContent = "Copied!";
    setTimeout(() => {
      copyBtn.textContent = "Copy";
    }, 1800);
  } catch {
    showError("Could not copy automatically. Please copy the link manually.");
  }
});
