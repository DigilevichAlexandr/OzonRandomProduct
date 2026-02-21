const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");
const OZON_BASE_URL = "https://www.ozon.ru";
const MAX_PRODUCTS_TO_SCAN = 180;
const BLOCKED_TITLE_PATTERN = /(Доступ ограничен|Antibot Challenge Page|Access denied)/i;
const DEFAULT_RUB_PER_BYN = 27;
const RATE_URL = "https://www.cbr-xml-daily.ru/daily_json.js";
const RATE_TTL_MS = 6 * 60 * 60 * 1000;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

function resolveFilePath(urlPath) {
  const safePath = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, "");
  const requestedPath = safePath === "/" ? "/index.html" : safePath;
  return path.join(PUBLIC_DIR, requestedPath);
}

function send404(response) {
  response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
  response.end("404 Not Found");
}

function sendJson(response, statusCode, payload) {
  response.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

function parseMoney(value) {
  const normalized = String(value || "").trim().replace(",", ".");
  if (normalized === "") {
    return null;
  }

  const numericValue = Number(normalized);
  if (!Number.isFinite(numericValue) || numericValue < 0) {
    return null;
  }

  return Math.round(numericValue * 100) / 100;
}

let rateCache = {
  rubPerByn: null,
  fetchedAt: 0
};

async function getRubPerByn() {
  const hasFreshCache = rateCache.rubPerByn && Date.now() - rateCache.fetchedAt < RATE_TTL_MS;
  if (hasFreshCache) {
    return rateCache.rubPerByn;
  }

  try {
    const response = await fetch(RATE_URL, {
      headers: {
        "user-agent": "ozon-random-product/1.0"
      }
    });

    if (!response.ok) {
      throw new Error(`rate http ${response.status}`);
    }

    const payload = await response.json();
    const value = payload?.Valute?.BYN?.Value;
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error("rate parse failed");
    }

    rateCache = {
      rubPerByn: value,
      fetchedAt: Date.now()
    };

    return rateCache.rubPerByn;
  } catch {
    if (rateCache.rubPerByn) {
      return rateCache.rubPerByn;
    }

    rateCache = { rubPerByn: DEFAULT_RUB_PER_BYN, fetchedAt: Date.now() };
    return rateCache.rubPerByn;
  }
}

function parseAndValidateSearchParams(urlObject) {
  const minPrice = parseMoney(urlObject.searchParams.get("minPrice"));
  const maxPrice = parseMoney(urlObject.searchParams.get("maxPrice"));
  const query = (urlObject.searchParams.get("query") || "товары").trim();

  if (minPrice === null || maxPrice === null) {
    return { error: "Параметры minPrice и maxPrice должны быть корректными числами." };
  }

  if (maxPrice < minPrice) {
    return { error: "Цена \"до\" должна быть больше или равна цене \"от\"." };
  }

  if (query.length === 0) {
    return { error: "Поисковый запрос не должен быть пустым." };
  }

  if (query.length > 100) {
    return { error: "Поисковый запрос слишком длинный (максимум 100 символов)." };
  }

  return { minPrice, maxPrice, query };
}

let browserPromise = null;
let contextPromise = null;

async function getBrowserContext() {
  if (!browserPromise) {
    browserPromise = chromium
      .launch({
        headless: true,
        args: ["--disable-blink-features=AutomationControlled"]
      })
      .catch((error) => {
        browserPromise = null;
        throw error;
      });
  }

  const browser = await browserPromise;

  if (!contextPromise) {
    contextPromise = browser
      .newContext({
        locale: "ru-RU",
        userAgent:
          "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 " +
          "(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        viewport: { width: 1440, height: 900 },
        extraHTTPHeaders: {
          "accept-language": "ru-RU,ru;q=0.9,en;q=0.8"
        }
      })
      .catch((error) => {
        contextPromise = null;
        throw error;
      });
  }

  return contextPromise;
}

async function closeBrowser() {
  if (!browserPromise) {
    return;
  }

  try {
    const browser = await browserPromise;
    await browser.close();
  } catch (error) {
    // nothing: process is shutting down
  } finally {
    browserPromise = null;
    contextPromise = null;
  }
}

function buildSearchUrl(minPriceRub, maxPriceRub, query) {
  const params = new URLSearchParams({
    text: query,
    from_global: "true",
    currency_price: `${minPriceRub}.000;${maxPriceRub}.000`
  });

  return `${OZON_BASE_URL}/search/?${params.toString()}`;
}

async function waitForSearchPage(page) {
  await page.waitForLoadState("domcontentloaded", { timeout: 30000 }).catch(() => {});
  await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => {});
}

async function loadSearchPage(page, url) {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
    await waitForSearchPage(page);

    const title = await page.title();
    if (!BLOCKED_TITLE_PATTERN.test(title)) {
      return;
    }

    await page.waitForTimeout(1500 * attempt);
  }

  throw new Error("Ozon временно блокирует доступ (anti-bot). Попробуйте позже или из другой сети.");
}

function normalizeProductUrl(url) {
  if (!url) {
    return null;
  }

  if (url.startsWith("http://") || url.startsWith("https://")) {
    return url;
  }

  if (url.startsWith("//")) {
    return `https:${url}`;
  }

  if (url.startsWith("/")) {
    return `${OZON_BASE_URL}${url}`;
  }

  return `${OZON_BASE_URL}/${url}`;
}

async function extractProductsFromPage(page) {
  const rawProducts = await page.evaluate((maxProductsToScan) => {
    const parsePrice = (input) => {
      const text = String(input || "").replace(/\u00A0/g, " ");
      const candidates = [...text.matchAll(/(\d[\d\s]{1,12})\s*(?:₽|руб|р\b)/gi)]
        .map((match) => Number(match[1].replace(/\s/g, "")))
        .filter((value) => Number.isFinite(value) && value > 0);

      if (candidates.length === 0) {
        return null;
      }

      return Math.min(...candidates);
    };

    const cleanText = (value) => String(value || "").replace(/\s+/g, " ").trim();

    const anchors = Array.from(document.querySelectorAll('a[href*="/product/"]'));
    const products = [];
    const seen = new Set();

    for (const anchor of anchors) {
      const href = anchor.getAttribute("href");
      if (!href || seen.has(href)) {
        continue;
      }
      seen.add(href);

      const card =
        anchor.closest("div[data-index], article, li, section, div[class*='tile']") || anchor.parentElement;
      const titleSource = anchor.getAttribute("title") || anchor.textContent || card?.textContent || "";
      const title = cleanText(titleSource);
      const price = parsePrice(card?.textContent || anchor.textContent || "");

      if (!title || !price) {
        continue;
      }

      products.push({ title, price, url: href });
      if (products.length >= maxProductsToScan) {
        break;
      }
    }

    return products;
  }, MAX_PRODUCTS_TO_SCAN);

  return rawProducts
    .map((product) => ({
      title: product.title,
      price: product.price,
      url: normalizeProductUrl(product.url)
    }))
    .filter((product) => product.url);
}

function pickRandomItem(items) {
  const randomIndex = Math.floor(Math.random() * items.length);
  return items[randomIndex];
}

async function getRandomOzonProduct({ minPrice, maxPrice, query }) {
  const context = await getBrowserContext();
  const page = await context.newPage();

  try {
    const rubPerByn = await getRubPerByn();
    const minPriceRub = Math.floor(minPrice * rubPerByn);
    const maxPriceRub = Math.ceil(maxPrice * rubPerByn);
    const searchUrl = buildSearchUrl(minPriceRub, maxPriceRub, query);
    await loadSearchPage(page, searchUrl);
    const products = await extractProductsFromPage(page);

    const productsInRange = products.filter((product) => {
      return product.price >= minPriceRub && product.price <= maxPriceRub;
    });

    if (productsInRange.length === 0) {
      throw new Error("По выбранному запросу и диапазону не найдено товаров.");
    }

    const picked = pickRandomItem(productsInRange);
    return {
      title: picked.title,
      url: picked.url,
      priceRub: picked.price,
      priceByn: Math.round((picked.price / rubPerByn) * 100) / 100,
      rubPerByn
    };
  } finally {
    await page.close().catch(() => {});
  }
}

async function handleRandomProductApi(request, response, urlObject) {
  if (request.method !== "GET") {
    sendJson(response, 405, { error: "Метод не поддерживается. Используйте GET." });
    return;
  }

  const params = parseAndValidateSearchParams(urlObject);
  if (params.error) {
    sendJson(response, 400, { error: params.error });
    return;
  }

  let timeoutId;

  try {
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new Error("Превышено время ожидания ответа от Ozon. Попробуйте ещё раз."));
      }, 65000);
    });

    const product = await Promise.race([getRandomOzonProduct(params), timeoutPromise]);
    sendJson(response, 200, { product });
  } catch (error) {
    const rawMessage = error instanceof Error ? error.message : "";
    const friendlyMessage =
      /Executable doesn't exist|playwright install/i.test(rawMessage)
        ? "Не найден Chromium для Playwright. Выполните: npx playwright install chromium"
        : rawMessage || "Не удалось получить товар с Ozon.";

    sendJson(response, 503, {
      error: friendlyMessage
    });
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}

function serveStaticFile(pathname, response) {
  const filePath = resolveFilePath(pathname);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    send404(response);
    return;
  }

  fs.stat(filePath, (statError, stats) => {
    if (statError || !stats.isFile()) {
      send404(response);
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[extension] || "application/octet-stream";

    response.writeHead(200, { "Content-Type": contentType });
    fs.createReadStream(filePath).pipe(response);
  });
}

const server = http.createServer((request, response) => {
  const host = request.headers.host || "localhost";
  const urlObject = new URL(request.url, `http://${host}`);

  if (urlObject.pathname === "/api/random-product") {
    handleRandomProductApi(request, response, urlObject).catch((error) => {
      if (!response.headersSent) {
        sendJson(response, 500, {
          error: error instanceof Error ? error.message : "Внутренняя ошибка сервера."
        });
      }
    });
    return;
  }

  serveStaticFile(urlObject.pathname, response);
});

server.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    await closeBrowser();
    process.exit(0);
  });
}
