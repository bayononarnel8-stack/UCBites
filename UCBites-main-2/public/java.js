/* =====================================================================
   EASY EDIT ZONE
   - Put picture files in an "images" folder next to index.html.
   - To use a picture instead of an emoji, add:  image: 'images/burger.jpg'
     (leave it out, or if the file is missing, the emoji shows instead).
   - Logos are set in SITE and CANTEEN just below.
   ===================================================================== */

const SITE = {
  logo: "", // e.g. 'images/ucbites-logo.png'  ('' = text "UCBites")
};

const CANTEEN = {
  name: "Maestro Burger",
  logo: "images/1000008136.png", // e.g. 'images/maestro-logo.png'  ('' = emoji below)
  emoji: "🍔",
};

// The menu now comes from the database
let food = [], drinks = [], allItems = [];

/* ===================== END OF EASY EDIT ZONE ===================== */
// Intended for github sharing to Mhel Papolonias -Aira
const cart = new Map(); // id -> quantity

const peso = (n) => "₱" + n;
const $ = (id) => document.getElementById(id);

const listEl = $("order-list");
const emptyEl = $("order-empty");
const footerEl = $("order-footer");
const totalEl = $("order-total");
const doneEl = $("order-done");

// ---------- Logos ----------
function applyLogos() {
  $("canteen-name").textContent = CANTEEN.name;
  $("canteen-emoji").textContent = CANTEEN.emoji;
  if (CANTEEN.logo) {
    const img = $("canteen-img");
    img.src = CANTEEN.logo;
    img.alt = CANTEEN.name;
    img.hidden = false;
    img.onerror = () => {
      img.hidden = true;
      $("canteen-emoji").hidden = false;
    };
    $("canteen-emoji").hidden = true;
  }
  if (SITE.logo) {
    const brand = $("site-brand");
    const text = brand.textContent;
    const img = new Image();
    img.alt = text;
    img.onload = () => {
      brand.textContent = "";
      brand.appendChild(img);
    };
    img.src = SITE.logo; // if the file is missing, the text stays
  }
}

// ---------- Menu rendering ----------
function pictureHTML(item) {
  if (!item.image) return item.emoji;
  return `<img src="${item.image}" alt="" loading="lazy" onerror="this.replaceWith(document.createTextNode(this.dataset.emoji))" data-emoji="${item.emoji}">`;
}

function renderRow(el, items) {
  el.innerHTML = items
    .map((item) => {
      const soldOut = item.stock <= 0;
      return `
        <li class="menu-card ${soldOut ? "sold-out" : ""}">
            <div class="menu-img" aria-hidden="true">${pictureHTML(item)}</div>
            <div class="menu-name">${item.name}</div>
            <div class="menu-stock">${item.size ? item.size + " · " : ""}${soldOut ? "Sold out" : item.stock + " left"}</div>
            <div class="menu-buy">
                <span class="menu-price">${peso(item.price)}</span>
                <button type="button" class="btn btn-warning" data-add="${item.id}" ${soldOut ? "disabled" : ""}>
                    ${soldOut ? "Sold out" : "Add"}
                </button>
            </div>
        </li>`;
    })
    .join("");
}

// ---------- Order rendering ----------
function renderCart() {
  let total = 0;
  listEl.innerHTML = "";

  for (const [id, qty] of cart) {
    const item = allItems.find((m) => m.id === id);
    const label = item.size ? `${item.name} (${item.size})` : item.name;
    total += item.price * qty;
    listEl.insertAdjacentHTML(
      "beforeend",
      `
            <li>
                <span class="order-item-name">${label}</span>
                <span class="qty">
                    <button type="button" data-dec="${id}" aria-label="Remove one ${label}">−</button>
                    <span>${qty}</span>
                    <button type="button" data-inc="${id}" aria-label="Add one ${label}">+</button>
                </span>
                <span class="order-item-price">${peso(item.price * qty)}</span>
            </li>`,
    );
  }

  const hasItems = cart.size > 0;
  emptyEl.hidden = hasItems;
  footerEl.hidden = !hasItems;
  totalEl.textContent = peso(total);
}

function changeQty(id, delta) {
  const item = allItems.find((m) => m.id === id);
  const next = (cart.get(id) || 0) + delta;
  if (next <= 0) cart.delete(id);
  else if (next <= item.stock) cart.set(id, next);
  renderCart();
}

// ---------- Events ----------
document.querySelectorAll(".menu-track").forEach((track) => {
  track.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-add]");
    if (btn) {
      doneEl.hidden = true;
      changeQty(+btn.dataset.add, 1);
    }
  });

  // Mouse wheel scrolls the row sideways (page scrolls normally at either end)
  track.addEventListener(
    "wheel",
    (e) => {
      if (e.deltaX !== 0) return; // trackpad already scrolling sideways
      const atStart = track.scrollLeft <= 0 && e.deltaY < 0;
      const atEnd =
        track.scrollLeft + track.clientWidth >= track.scrollWidth - 1 &&
        e.deltaY > 0;
      if (atStart || atEnd) return;
      e.preventDefault();
      track.scrollLeft += e.deltaY;
    },
    { passive: false },
  );
});

listEl.addEventListener("click", (e) => {
  const inc = e.target.closest("[data-inc]");
  const dec = e.target.closest("[data-dec]");
  if (inc) changeQty(+inc.dataset.inc, 1);
  if (dec) changeQty(+dec.dataset.dec, -1);
});

$("place-order").addEventListener("click", async () => {
  const note = $("order-note").value.trim();
  const items = [...cart].map(([id, qty]) => ({ id, qty }));

  let code;
  try {
    ({ code } = await api("/api/orders", "POST", { items, note, payment: $("payment").value }));
  } catch (err) {
    alert(err.message);
    return loadMenu();
  }
  cart.clear();
  $("order-note").value = "";
  renderCart();
  loadMenu();
  doneEl.hidden = false;
  doneEl.innerHTML = `Order sent. Show this code at pickup:<strong>${code}</strong>`;
});

applyLogos();
let lastMenu;
async function loadMenu() {
  const items = await api("/api/menu");
  const json = JSON.stringify(items);
  if (json === lastMenu) return;
  lastMenu = json;
  allItems = items.map((i) => ({ ...i, stock: i.available ? i.stock : 0 }));
  food = allItems.filter((i) => i.id < 100);
  drinks = allItems.filter((i) => i.id >= 100);
  for (const [el, list] of [[$("menu"), food], [$("drinks"), drinks]]) {
    const x = el.scrollLeft;
    renderRow(el, list);
    el.scrollLeft = x;
  }
  for (const [id, qty] of cart) {
    const stock = allItems.find((i) => i.id === id).stock;
    if (!stock) cart.delete(id);
    else if (qty > stock) cart.set(id, stock);
  }
  renderCart();
}
loadMenu();
setInterval(loadMenu, 3000); // real-time updates
