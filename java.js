/* =====================================================================
   EASY EDIT ZONE
   - Put picture files in an "images" folder next to index.html.
   - To use a picture instead of an emoji, add:  image: 'images/burger.jpg'
     (leave it out, or if the file is missing, the emoji shows instead).
   - Logos are set in SITE and CANTEEN just below.
   ===================================================================== */

const SITE = {
    logo: '',                       // e.g. 'images/ucbites-logo.png'  ('' = text "UCBites")
};

const CANTEEN = {
    name: 'Maestro Burger',
    logo: '',                       // e.g. 'images/maestro-logo.png'  ('' = emoji below)
    emoji: '🍔',
};

// Food row
const food = [
    { id: 1, name: 'Maestro Burger', price: 20, stock: 15, emoji: '🍔' /*, image: 'images/burger.jpg' */ },
    { id: 2, name: 'Maestro Ham',    price: 20, stock: 10, emoji: '🥪' },
    { id: 3, name: 'Footlong',       price: 40, stock: 8,  emoji: '🌭' },
    { id: 4, name: 'Maestro Hotdog', price: 25, stock: 12, emoji: '🌭' },
    { id: 5, name: 'Fries',          price: 60, stock: 0,  emoji: '🍟' },
];

// Drinks row: one entry per size. Prices from the 2026 pricelist (as of Nov 16, 2026).
// d(id, name, size, price, emoji)  -> add  image: '...'  by editing the object it returns.
const d = (id, name, size, price, emoji) => ({ id, name, size, price, stock: 20, emoji });

const drinks = [
    d(101, 'Water',          '350 ml', 10, '💧'),
    d(102, 'Water',          '500 ml', 20, '💧'),
    d(103, 'Water',          '1 liter', 30, '💧'),
    d(104, 'Chuckie',        '180 ml', 30, '🥛'),
    d(105, 'Chuckie',        '250 ml', 40, '🥛'),
    d(106, 'Bear Brand',     '200 ml', 40, '🥛'),
    d(107, 'Gatorade',       '350 ml', 45, '⚡'),
    d(108, 'Gatorade',       '500 ml', 60, '⚡'),
    d(109, 'Del Monte',      'Can',    40, '🧃'),
    d(110, 'Real Leaf',      '480 ml', 45, '🍵'),
    d(111, 'Coke in Can',    '320 ml', 50, '🥤'),
    d(112, 'Coke Mismo',     '295 ml', 25, '🥤'),
    d(113, 'Mt. Dew Neon',   '290 ml', 25, '🥤'),
    d(114, 'Nestea',         '350 ml', 35, '🍵'),
    d(115, 'Nestea',         '500 ml', 45, '🍵'),
    d(116, 'Vitamilk',       '300 ml', 40, '🥛'),
    d(117, 'Tropicana',      '355 ml', 35, '🧃'),
    d(118, 'C2',             'Solo',   25, '🍵'),
    d(119, 'C2',             '355 ml', 35, '🍵'),
    d(120, 'C2',             '455 ml', 45, '🍵'),
    d(121, 'Golden Coolers', '250 ml', 20, '🧃'),
    d(122, 'Dutchmill',      '180 ml', 30, '🥛'),
    d(123, 'Pocari Sweat',   '500 ml', 55, '⚡'),
    d(124, 'Sting',          '290 ml', 35, '⚡'),
    d(125, 'Freshmilk',      '250 ml', 55, '🥛'),
    d(126, 'Fit & Right',    '330 ml', 40, '🧃'),
];

// Example of giving one drink a picture:
// drinks[0].image = 'images/water.jpg';

/* ===================== END OF EASY EDIT ZONE ===================== */

const allItems = [...food, ...drinks];
const cart = new Map(); // id -> quantity

const peso = n => '₱' + n;
const $ = id => document.getElementById(id);

const listEl = $('order-list');
const emptyEl = $('order-empty');
const footerEl = $('order-footer');
const totalEl = $('order-total');
const doneEl = $('order-done');

// ---------- Logos ----------
function applyLogos() {
    $('canteen-name').textContent = CANTEEN.name;
    $('canteen-emoji').textContent = CANTEEN.emoji;
    if (CANTEEN.logo) {
        const img = $('canteen-img');
        img.src = CANTEEN.logo;
        img.alt = CANTEEN.name;
        img.hidden = false;
        img.onerror = () => { img.hidden = true; $('canteen-emoji').hidden = false; };
        $('canteen-emoji').hidden = true;
    }
    if (SITE.logo) {
        const brand = $('site-brand');
        const text = brand.textContent;
        const img = new Image();
        img.alt = text;
        img.onload = () => { brand.textContent = ''; brand.appendChild(img); };
        img.src = SITE.logo; // if the file is missing, the text stays
    }
}

// ---------- Menu rendering ----------
function pictureHTML(item) {
    if (!item.image) return item.emoji;
    return `<img src="${item.image}" alt="" loading="lazy" onerror="this.replaceWith(document.createTextNode(this.dataset.emoji))" data-emoji="${item.emoji}">`;
}

function renderRow(el, items) {
    el.innerHTML = items.map(item => {
        const soldOut = item.stock <= 0;
        return `
        <li class="menu-card ${soldOut ? 'sold-out' : ''}">
            <div class="menu-img" aria-hidden="true">${pictureHTML(item)}</div>
            <div class="menu-name">${item.name}</div>
            <div class="menu-stock">${item.size ? item.size + ' · ' : ''}${soldOut ? 'Sold out' : item.stock + ' left'}</div>
            <div class="menu-buy">
                <span class="menu-price">${peso(item.price)}</span>
                <button type="button" class="btn btn-warning" data-add="${item.id}" ${soldOut ? 'disabled' : ''}>
                    ${soldOut ? 'Sold out' : 'Add'}
                </button>
            </div>
        </li>`;
    }).join('');
}

// ---------- Order rendering ----------
function renderCart() {
    let total = 0;
    listEl.innerHTML = '';

    for (const [id, qty] of cart) {
        const item = allItems.find(m => m.id === id);
        const label = item.size ? `${item.name} (${item.size})` : item.name;
        total += item.price * qty;
        listEl.insertAdjacentHTML('beforeend', `
            <li>
                <span class="order-item-name">${label}</span>
                <span class="qty">
                    <button type="button" data-dec="${id}" aria-label="Remove one ${label}">−</button>
                    <span>${qty}</span>
                    <button type="button" data-inc="${id}" aria-label="Add one ${label}">+</button>
                </span>
                <span class="order-item-price">${peso(item.price * qty)}</span>
            </li>`);
    }

    const hasItems = cart.size > 0;
    emptyEl.hidden = hasItems;
    footerEl.hidden = !hasItems;
    totalEl.textContent = peso(total);
}

function changeQty(id, delta) {
    const item = allItems.find(m => m.id === id);
    const next = (cart.get(id) || 0) + delta;
    if (next <= 0) cart.delete(id);
    else if (next <= item.stock) cart.set(id, next);
    renderCart();
}

// ---------- Events ----------
document.querySelectorAll('.menu-track').forEach(track => {
    track.addEventListener('click', e => {
        const btn = e.target.closest('[data-add]');
        if (btn) { doneEl.hidden = true; changeQty(+btn.dataset.add, 1); }
    });

    // Mouse wheel scrolls the row sideways (page scrolls normally at either end)
    track.addEventListener('wheel', e => {
        if (e.deltaX !== 0) return; // trackpad already scrolling sideways
        const atStart = track.scrollLeft <= 0 && e.deltaY < 0;
        const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1 && e.deltaY > 0;
        if (atStart || atEnd) return;
        e.preventDefault();
        track.scrollLeft += e.deltaY;
    }, { passive: false });
});

listEl.addEventListener('click', e => {
    const inc = e.target.closest('[data-inc]');
    const dec = e.target.closest('[data-dec]');
    if (inc) changeQty(+inc.dataset.inc, 1);
    if (dec) changeQty(+dec.dataset.dec, -1);
});

$('place-order').addEventListener('click', () => {
    const note = $('order-note').value.trim();
    const items = [...cart].map(([id, qty]) => ({ id, qty }));

    // TODO: send to the server and get the real pickup code back:
    // const res = await fetch('/api/orders', { method: 'POST',
    //     headers: { 'Content-Type': 'application/json' },
    //     body: JSON.stringify({ items, note }) });
    // const { code } = await res.json();
    console.log('Order:', items, note);

    const code = 'DEMO-' + Math.floor(1000 + Math.random() * 9000);
    cart.clear();
    $('order-note').value = '';
    renderCart();
    doneEl.hidden = false;
    doneEl.innerHTML = `Order sent. Show this code at pickup:<strong>${code}</strong>`;
});

applyLogos();
renderRow($('menu'), food);
renderRow($('drinks'), drinks);
renderCart();