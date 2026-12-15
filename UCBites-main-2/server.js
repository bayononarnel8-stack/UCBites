const express = require('express');
const mariadb = require('mariadb');
const crypto = require('crypto');
const seed = require('./seed.json');

const app = express();
app.use(express.json());
app.use(express.static('public'));

const db = mariadb.createPool({
  host: 'localhost', user: 'ucbites', password: process.env.DB_PASSWORD,
  database: 'ucbites', insertIdAsNumber: true,
});

// ---------- Passwords and logins ----------
const hash = (pw, salt = crypto.randomBytes(16).toString('hex')) =>
  salt + ':' + crypto.scryptSync(pw, salt, 32).toString('hex');
const matches = (pw, stored) => hash(pw, stored.split(':')[0]) === stored;

const sessions = new Map(); // logins reset when the server restarts
const token = (req) => /(?:^|; )sid=(\w+)/.exec(req.headers.cookie || '')?.[1];
const me = (req) => sessions.get(token(req));
function startSession(res, user) {
  const sid = crypto.randomBytes(24).toString('hex');
  sessions.set(sid, user);
  res.cookie('sid', sid, { httpOnly: true, sameSite: 'lax' });
  res.json(user);
}
const staffOnly = (req, res, next) =>
  me(req)?.role === 'staff' ? next() : res.status(401).json({ error: 'Staff login required' });

// ---------- Accounts ----------
app.post('/api/signup', async (req, res) => {
  const { studentId = '', name = '', password = '' } = req.body;
  if (!/^\d{8}$/.test(studentId)) return res.status(400).json({ error: 'Student ID must be 8 digits' });
  if (!name.trim() || password.length < 8) return res.status(400).json({ error: 'Enter your full name and a password of 8+ characters' });
  try {
    await db.query('INSERT INTO students VALUES (?,?,?)', [studentId, name.trim(), hash(password)]);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'That student ID already has an account' });
    throw e;
  }
  startSession(res, { role: 'student', id: studentId, name: name.trim() });
});

app.post('/api/login', async (req, res) => {
  const { username = '', password = '' } = req.body;
  const [staff] = await db.query('SELECT * FROM staff WHERE username=?', [username]);
  if (staff && matches(password, staff.password)) return startSession(res, { role: 'staff', name: username });
  const [s] = await db.query('SELECT * FROM students WHERE student_id=?', [username]);
  if (s && matches(password, s.password)) return startSession(res, { role: 'student', id: s.student_id, name: s.full_name });
  res.status(401).json({ error: 'Wrong ID/username or password' });
});

app.post('/api/logout', (req, res) => { sessions.delete(token(req)); res.json({}); });
app.get('/api/me', (req, res) => res.json(me(req) || null));

// ---------- Menu ----------
app.get('/api/menu', async (req, res) => res.json(await db.query('SELECT * FROM items ORDER BY id')));

app.patch('/api/menu/:id', staffOnly, async (req, res) => {
  const stock = Number(req.body.stock);
  if (!Number.isInteger(stock) || stock < 0) return res.status(400).json({ error: 'Invalid quantity' });
  await db.query('UPDATE items SET stock=?, available=? WHERE id=?', [stock, !!req.body.available, req.params.id]);
  res.json({});
});

// ---------- Orders ----------
app.post('/api/orders', async (req, res) => {
  const { items, note = '', payment } = req.body;
  if (!Array.isArray(items) || !items.length || !['Cash', 'GCash', 'Debit'].includes(payment) ||
      !items.every((i) => Number.isInteger(i.qty) && i.qty > 0))
    return res.status(400).json({ error: 'Invalid order' });

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    let total = 0;
    const lines = [];
    for (const { id, qty } of items) {
      // Only subtracts if enough is left, so two people can't buy the last one
      const r = await conn.query('UPDATE items SET stock=stock-? WHERE id=? AND available AND stock>=?', [qty, id, qty]);
      if (!r.affectedRows) throw new Error('soldout');
      const [it] = await conn.query('SELECT name, size, price FROM items WHERE id=?', [id]);
      total += it.price * qty;
      lines.push(`${qty}x ${it.name}${it.size ? ` (${it.size})` : ''}`);
    }
    const code = 'UC-' + crypto.randomBytes(3).toString('hex').toUpperCase();
    const user = me(req);
    await conn.query('INSERT INTO orders (code, student_id, summary, note, payment, total) VALUES (?,?,?,?,?,?)',
      [code, user?.role === 'student' ? user.id : null, lines.join(', '), String(note).slice(0, 120), payment, total]);
    await conn.commit();
    res.json({ code });
  } catch (e) {
    await conn.rollback();
    if (e.message !== 'soldout') throw e;
    res.status(409).json({ error: 'An item just sold out. Check your order.' });
  } finally {
    conn.release();
  }
});

app.get('/api/history', async (req, res) => {
  const user = me(req);
  if (user?.role !== 'student') return res.status(401).json({ error: 'Log in first' });
  res.json(await db.query('SELECT * FROM orders WHERE student_id=? ORDER BY id DESC', [user.id]));
});

app.get('/api/orders', staffOnly, async (req, res) =>
  res.json(await db.query('SELECT * FROM orders WHERE served=0 ORDER BY id')));

app.post('/api/orders/:id/served', staffOnly, async (req, res) => {
  await db.query('UPDATE orders SET served=1 WHERE id=?', [req.params.id]);
  res.json({});
});

// ---------- Create tables on first run ----------
async function setup() {
  const make = (t) => db.query(`CREATE TABLE IF NOT EXISTS ${t} CHARACTER SET utf8mb4`);
  await make('students (student_id CHAR(8) PRIMARY KEY, full_name VARCHAR(100) NOT NULL, password VARCHAR(100) NOT NULL)');
  await make('staff (username VARCHAR(50) PRIMARY KEY, password VARCHAR(100) NOT NULL)');
  await make('items (id INT PRIMARY KEY, name VARCHAR(50), size VARCHAR(20), price INT, stock INT, emoji VARCHAR(10), image VARCHAR(200), available BOOLEAN DEFAULT 1)');
  await make('orders (id INT AUTO_INCREMENT PRIMARY KEY, code VARCHAR(12) UNIQUE, student_id CHAR(8), summary TEXT, note VARCHAR(120), payment VARCHAR(10), total INT, served BOOLEAN DEFAULT 0, created TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
  for (const i of seed)
    await db.query('INSERT IGNORE INTO items (id,name,size,price,stock,emoji,image) VALUES (?,?,?,?,?,?,?)',
      [i.id, i.name, i.size || null, i.price, i.stock, i.emoji, i.image || null]);
  const { STAFF_USERNAME: u, STAFF_PASSWORD: p } = process.env;
  if (u && p) await db.query('INSERT IGNORE INTO staff VALUES (?,?)', [u, hash(p)]);
}

setup()
  .then(() => app.listen(3000, () => console.log('Server running on http://localhost:3000')))
  .catch((e) => { console.error('Database setup failed:', e.message); process.exit(1); });
