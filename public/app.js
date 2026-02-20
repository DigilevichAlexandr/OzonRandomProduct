const money = new Intl.NumberFormat("ru-RU");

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
  { title: "Беспроводные наушники TWS", price: 1990, query: "беспроводные наушники tws" },
  { title: "Портативная колонка Bluetooth", price: 3290, query: "портативная колонка bluetooth" },
  { title: "Смарт-часы", price: 4590, query: "смарт часы" },
  { title: "Механическая клавиатура", price: 5490, query: "механическая клавиатура" },
  { title: "Игровая мышь", price: 1790, query: "игровая мышь" },
  { title: "Пауэрбанк 20000 mAh", price: 2490, query: "пауэрбанк 20000 mah" },
  { title: "Увлажнитель воздуха", price: 2890, query: "увлажнитель воздуха" },
  { title: "Электрическая зубная щетка", price: 2390, query: "электрическая зубная щетка" },
  { title: "Робот-пылесос", price: 13990, query: "робот пылесос" },
  { title: "Фен с ионизацией", price: 3590, query: "фен с ионизацией" },
  { title: "Капсульная кофемашина", price: 10990, query: "капсульная кофемашина" },
  { title: "Плед микрофибра", price: 1290, query: "плед микрофибра" },
  { title: "Сковорода антипригарная", price: 2190, query: "сковорода антипригарная" },
  { title: "Набор контейнеров для еды", price: 990, query: "набор контейнеров для еды" },
  { title: "Фитнес-резинки набор", price: 790, query: "фитнес резинки набор" },
  { title: "Коврик для йоги", price: 1690, query: "коврик для йоги" },
  { title: "Внешний SSD 1TB", price: 8990, query: "внешний ssd 1tb" },
  { title: "Веб-камера Full HD", price: 2590, query: "веб камера full hd" },
  { title: "Настольная LED-лампа", price: 1490, query: "настольная led лампа" }
];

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

function buildOzonSearchLink(query, minPrice, maxPrice) {
  const params = new URLSearchParams({
    text: query,
    currency_price: `${minPrice}.000;${maxPrice}.000`
  });

  return `https://www.ozon.ru/search/?${params.toString()}`;
}

function showProduct(product) {
  resultTitle.textContent = product.title;
  resultPrice.textContent = `${money.format(product.price)} ₽`;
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

  return payload.product;
}

function pickRandomFallbackProduct(minPrice, maxPrice, query) {
  const productsInRange = FALLBACK_CATALOG.filter((product) => {
    return product.price >= minPrice && product.price <= maxPrice;
  });

  if (productsInRange.length === 0) {
    return null;
  }

  const item = productsInRange[Math.floor(Math.random() * productsInRange.length)];
  return {
    title: item.title,
    price: item.price,
    url: buildOzonSearchLink(item.query || query, minPrice, maxPrice)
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
    const fallback = pickRandomFallbackProduct(minPrice, maxPrice, query);
    if (!fallback) {
      hideResult();
      showMessage(error instanceof Error ? error.message : "Не удалось получить товар с Ozon.");
      return;
    }

    showMessage("Live-режим недоступен, показываю вариант из каталога.", "info");
    showProduct(fallback);
  }
});
