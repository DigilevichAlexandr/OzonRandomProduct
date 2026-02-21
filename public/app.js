const DEFAULT_RUB_PER_BYN = 27;
const RATE_URL = "https://www.cbr-xml-daily.ru/daily_json.js";
const RATE_CACHE_KEY = "rub_per_byn_cache_v1";
const RATE_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

const money = new Intl.NumberFormat("ru-BY", {
  style: "currency",
  currency: "BYN",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

const form = document.getElementById("price-form");
const searchQueryInput = document.getElementById("search-query");
const minPriceInput = document.getElementById("min-price");
const maxPriceInput = document.getElementById("max-price");
const message = document.getElementById("message");
const result = document.getElementById("result");
const resultTitle = document.getElementById("result-title");
const resultPrice = document.getElementById("result-price");
const resultLink = document.getElementById("result-link");

const FALLBACK_CATALOG = [
  { title: "Беспроводные наушники TWS", priceRub: 1990, query: "беспроводные наушники tws" },
  { title: "Портативная колонка Bluetooth", priceRub: 3290, query: "портативная колонка bluetooth" },
  { title: "Смарт-часы", priceRub: 4590, query: "смарт часы" },
  { title: "Механическая клавиатура", priceRub: 5490, query: "механическая клавиатура" },
  { title: "Игровая мышь", priceRub: 1790, query: "игровая мышь" },
  { title: "Пауэрбанк 20000 mAh", priceRub: 2490, query: "пауэрбанк 20000 mah" },
  { title: "Увлажнитель воздуха", priceRub: 2890, query: "увлажнитель воздуха" },
  { title: "Электрическая зубная щетка", priceRub: 2390, query: "электрическая зубная щетка" },
  { title: "Робот-пылесос", priceRub: 13990, query: "робот пылесос" },
  { title: "Фен с ионизацией", priceRub: 3590, query: "фен с ионизацией" },
  { title: "Капсульная кофемашина", priceRub: 10990, query: "капсульная кофемашина" },
  { title: "Плед микрофибра", priceRub: 1290, query: "плед микрофибра" },
  { title: "Сковорода антипригарная", priceRub: 2190, query: "сковорода антипригарная" },
  { title: "Набор контейнеров для еды", priceRub: 990, query: "набор контейнеров для еды" },
  { title: "Фитнес-резинки набор", priceRub: 790, query: "фитнес резинки набор" },
  { title: "Коврик для йоги", priceRub: 1690, query: "коврик для йоги" },
  { title: "Внешний SSD 1TB", priceRub: 8990, query: "внешний ssd 1tb" },
  { title: "Веб-камера Full HD", priceRub: 2590, query: "веб камера full hd" },
  { title: "Настольная LED-лампа", priceRub: 1490, query: "настольная led лампа" }
];

function round2(value) {
  return Math.round(value * 100) / 100;
}

function readCachedRubPerByn() {
  try {
    const raw = localStorage.getItem(RATE_CACHE_KEY);
    if (!raw) {
      return null;
    }

    const parsed = JSON.parse(raw);
    if (!parsed || !Number.isFinite(parsed.value) || parsed.value <= 0 || !Number.isFinite(parsed.savedAt)) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function writeCachedRubPerByn(value) {
  try {
    localStorage.setItem(
      RATE_CACHE_KEY,
      JSON.stringify({
        value,
        savedAt: Date.now()
      })
    );
  } catch {
    // ignore
  }
}

let rubPerBynMemory = null;

async function getRubPerByn() {
  if (rubPerBynMemory) {
    return rubPerBynMemory;
  }

  const cached = readCachedRubPerByn();
  const hasFreshCache = cached && Date.now() - cached.savedAt < RATE_CACHE_TTL_MS;
  if (hasFreshCache) {
    rubPerBynMemory = cached.value;
    return rubPerBynMemory;
  }

  try {
    const response = await fetch(RATE_URL, { cache: "no-store" });
    if (!response.ok) {
      throw new Error("rate fetch failed");
    }

    const payload = await response.json();
    const value = payload?.Valute?.BYN?.Value;
    if (!Number.isFinite(value) || value <= 0) {
      throw new Error("rate parse failed");
    }

    rubPerBynMemory = value;
    writeCachedRubPerByn(value);
    return rubPerBynMemory;
  } catch {
    rubPerBynMemory = cached?.value || DEFAULT_RUB_PER_BYN;
    return rubPerBynMemory;
  }
}

function clearMessage() {
  message.textContent = "";
  message.className = "message";
}

function showMessage(text, type = "error") {
  message.textContent = text;
  message.className = `message message--${type}`;
}

function hideResult() {
  result.classList.add("hidden");
}

function buildOzonSearchLink(query, minPriceByn, maxPriceByn, rubPerByn) {
  const minPriceRub = Math.floor(minPriceByn * rubPerByn);
  const maxPriceRub = Math.ceil(maxPriceByn * rubPerByn);
  const params = new URLSearchParams({
    text: query,
    currency_price: `${minPriceRub}.000;${maxPriceRub}.000`
  });

  return `https://www.ozon.ru/search/?${params.toString()}`;
}

function showProduct(product) {
  resultTitle.textContent = product.title;
  resultPrice.textContent = money.format(product.priceByn);
  resultLink.href = product.url;
  result.classList.remove("hidden");
}

async function fetchRandomProduct({ minPrice, maxPrice, query }) {
  const params = new URLSearchParams({
    minPrice: String(minPrice),
    maxPrice: String(maxPrice),
    query
  });

  const response = await fetch(`./api/random-product?${params.toString()}`);
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.error || "Не удалось получить товар.");
  }

  const product = payload.product;
  if (!product || typeof product !== "object") {
    throw new Error("Некорректный ответ сервера.");
  }

  if (Number.isFinite(product.priceByn)) {
    return product;
  }

  if (Number.isFinite(product.priceRub)) {
    const rubPerByn = await getRubPerByn();
    return { ...product, priceByn: round2(product.priceRub / rubPerByn) };
  }

  throw new Error("Некорректная цена в ответе сервера.");
}

async function pickRandomFallbackProduct(minPriceByn, maxPriceByn, query) {
  const rubPerByn = await getRubPerByn();
  const minPriceRub = Math.floor(minPriceByn * rubPerByn);
  const maxPriceRub = Math.ceil(maxPriceByn * rubPerByn);

  const productsInRange = FALLBACK_CATALOG.filter((product) => {
    return product.priceRub >= minPriceRub && product.priceRub <= maxPriceRub;
  });

  if (productsInRange.length === 0) {
    return null;
  }

  const item = productsInRange[Math.floor(Math.random() * productsInRange.length)];
  return {
    title: item.title,
    priceByn: round2(item.priceRub / rubPerByn),
    url: buildOzonSearchLink(item.query || query, minPriceByn, maxPriceByn, rubPerByn)
  };
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearMessage();

  const query = searchQueryInput.value.trim();
  const minPrice = Number(minPriceInput.value);
  const maxPrice = Number(maxPriceInput.value);

  if (query.length === 0) {
    hideResult();
    showMessage("Введите поисковый запрос.");
    return;
  }

  if (!Number.isFinite(minPrice) || !Number.isFinite(maxPrice)) {
    hideResult();
    showMessage("Введите корректные числа.");
    return;
  }

  if (minPrice < 0 || maxPrice < 0) {
    hideResult();
    showMessage("Цена не может быть отрицательной.");
    return;
  }

  if (maxPrice < minPrice) {
    hideResult();
    showMessage("Цена \"до\" должна быть больше или равна цене \"от\".");
    return;
  }

  showMessage("Ищу случайный товар на Ozon...", "info");
  hideResult();

  try {
    const product = await fetchRandomProduct({ minPrice, maxPrice, query });
    clearMessage();
    showProduct(product);
  } catch (error) {
    const fallback = await pickRandomFallbackProduct(minPrice, maxPrice, query);
    if (!fallback) {
      hideResult();
      showMessage(error instanceof Error ? error.message : "Не удалось получить товар с Ozon.");
      return;
    }

    showMessage("Live-режим недоступен, показываю вариант из каталога.", "info");
    showProduct(fallback);
  }
});
