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

  const response = await fetch(`/api/random-product?${params.toString()}`);
  const payload = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(payload.error || "Не удалось получить товар.");
  }

  return payload.product;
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
    hideResult();
    showMessage(error instanceof Error ? error.message : "Не удалось получить товар с Ozon.");
  }
});
