const CATALOG = [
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
  { title: "Сковорода с антипригарным покрытием", price: 2190, query: "сковорода антипригарная" },
  { title: "Набор контейнеров для еды", price: 990, query: "набор контейнеров для еды" },
  { title: "Фитнес-резинки набор", price: 790, query: "фитнес резинки набор" },
  { title: "Коврик для йоги", price: 1690, query: "коврик для йоги" },
  { title: "Монитор 27 дюймов", price: 17990, query: "монитор 27 дюймов" },
  { title: "Внешний SSD 1TB", price: 8990, query: "внешний ssd 1tb" },
  { title: "Веб-камера Full HD", price: 2590, query: "веб камера full hd" },
  { title: "Настольная LED-лампа", price: 1490, query: "настольная led лампа" }
];

const money = new Intl.NumberFormat("ru-RU");

const form = document.getElementById("price-form");
const minPriceInput = document.getElementById("min-price");
const maxPriceInput = document.getElementById("max-price");
const message = document.getElementById("message");
const result = document.getElementById("result");
const resultTitle = document.getElementById("result-title");
const resultPrice = document.getElementById("result-price");
const resultLink = document.getElementById("result-link");

function clearMessage() {
  message.textContent = "";
}

function showMessage(text) {
  message.textContent = text;
}

function hideResult() {
  result.classList.add("hidden");
}

function buildOzonSearchLink(product, minPrice, maxPrice) {
  const params = new URLSearchParams({
    text: product.query,
    currency_price: `${minPrice}.000;${maxPrice}.000`
  });

  return `https://www.ozon.ru/search/?${params.toString()}`;
}

function showProduct(product, minPrice, maxPrice) {
  resultTitle.textContent = product.title;
  resultPrice.textContent = `${money.format(product.price)} ₽`;
  resultLink.href = buildOzonSearchLink(product, minPrice, maxPrice);
  result.classList.remove("hidden");
}

function pickRandomProduct(minPrice, maxPrice) {
  const productsInRange = CATALOG.filter((product) => {
    return product.price >= minPrice && product.price <= maxPrice;
  });

  if (productsInRange.length === 0) {
    return null;
  }

  const randomIndex = Math.floor(Math.random() * productsInRange.length);
  return productsInRange[randomIndex];
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  clearMessage();

  const minPrice = Number(minPriceInput.value);
  const maxPrice = Number(maxPriceInput.value);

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

  const product = pickRandomProduct(minPrice, maxPrice);

  if (!product) {
    hideResult();
    showMessage("В этом диапазоне пока нет товаров. Попробуйте расширить диапазон.");
    return;
  }

  showProduct(product, minPrice, maxPrice);
});
