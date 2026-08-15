const path = require('path');
const express = require('express');
const cookieSession = require('cookie-session');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const {
  getSetting,
  setSetting,
  getBalance,
  listTransactions,
  addTransaction,
  deleteTransaction,
} = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || 'kampkaart-dev-secret-verander-mij';

app.set('trust proxy', 1);
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(
  cookieSession({
    name: 'kampkaart_sess',
    secret: SESSION_SECRET,
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    // Geen maxAge op de viewer-sessie: die vervalt zodra het tabblad/de browser dicht gaat,
    // zodat elke nieuwe tap weer om de pincode vraagt.
  })
);

const pinLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Te veel pogingen. Probeer het over een paar minuten opnieuw.' },
});

const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Te veel pogingen. Probeer het later opnieuw.' },
});

function requireViewer(req, res, next) {
  if (req.session && (req.session.viewer || req.session.admin)) return next();
  res.status(401).json({ error: 'Niet ingelogd' });
}

function requireAdmin(req, res, next) {
  if (req.session && req.session.admin) return next();
  res.status(401).json({ error: 'Niet ingelogd als beheerder' });
}

// ---------- Viewer (kaarthouder) ----------

app.post('/api/verify-pin', pinLimiter, (req, res) => {
  const { pin } = req.body || {};
  if (typeof pin !== 'string' || !/^\d{4}$/.test(pin)) {
    return res.status(400).json({ error: 'Ongeldige pincode' });
  }
  const hash = getSetting('pin_hash');
  if (hash && bcrypt.compareSync(pin, hash)) {
    req.session.viewer = true;
    return res.json({ ok: true });
  }
  res.status(401).json({ error: 'Onjuiste pincode' });
});

app.get('/api/transactions', requireViewer, (req, res) => {
  res.json({ balance: getBalance(), transactions: listTransactions() });
});

app.post('/api/logout', (req, res) => {
  req.session = null;
  res.json({ ok: true });
});

// ---------- Admin ----------

app.post('/api/admin/login', adminLoginLimiter, (req, res) => {
  const { password } = req.body || {};
  const hash = getSetting('admin_password_hash');
  if (typeof password === 'string' && hash && bcrypt.compareSync(password, hash)) {
    req.session.admin = true;
    return res.json({ ok: true });
  }
  res.status(401).json({ error: 'Onjuist wachtwoord' });
});

app.get('/api/admin/session', (req, res) => {
  res.json({ admin: !!(req.session && req.session.admin) });
});

app.post('/api/admin/logout', (req, res) => {
  req.session = null;
  res.json({ ok: true });
});

app.get('/api/admin/transactions', requireAdmin, (req, res) => {
  res.json({ balance: getBalance(), transactions: listTransactions() });
});

const ALLOWED_TYPES = ['storting', 'afhaling', 'aankoop', 'correctie', 'overig'];

app.post('/api/admin/transactions', requireAdmin, (req, res) => {
  let { description, amount, type } = req.body || {};
  amount = parseFloat(amount);
  if (typeof description !== 'string' || !description.trim()) {
    return res.status(400).json({ error: 'Omschrijving is verplicht' });
  }
  if (!Number.isFinite(amount) || amount === 0) {
    return res.status(400).json({ error: 'Ongeldig bedrag' });
  }
  if (!ALLOWED_TYPES.includes(type)) {
    return res.status(400).json({ error: 'Ongeldig type' });
  }
  const tx = addTransaction({ description: description.trim(), amount, type });
  res.json({ ok: true, transaction: tx, balance: getBalance() });
});

// Vooraf gebouwde "wisselkantoor" transactie: storting (geld op de kaart) of afhaling (geld van de kaart af).
app.post('/api/admin/wisselkantoor', requireAdmin, (req, res) => {
  let { richting, amount } = req.body || {};
  amount = Math.abs(parseFloat(amount));
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ error: 'Ongeldig bedrag' });
  }
  if (richting !== 'storting' && richting !== 'afhaling') {
    return res.status(400).json({ error: 'Ongeldige richting' });
  }
  const signedAmount = richting === 'storting' ? amount : -amount;
  const tx = addTransaction({
    description: richting === 'storting' ? 'Wisselkantoor - storting' : 'Wisselkantoor - afhaling',
    amount: signedAmount,
    type: richting,
  });
  res.json({ ok: true, transaction: tx, balance: getBalance() });
});

app.delete('/api/admin/transactions/:id', requireAdmin, (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) return res.status(400).json({ error: 'Ongeldig id' });
  deleteTransaction(id);
  res.json({ ok: true, balance: getBalance() });
});

app.post('/api/admin/pin', requireAdmin, (req, res) => {
  const { newPin } = req.body || {};
  if (typeof newPin !== 'string' || !/^\d{4}$/.test(newPin)) {
    return res.status(400).json({ error: 'Pincode moet uit 4 cijfers bestaan' });
  }
  setSetting('pin_hash', bcrypt.hashSync(newPin, 10));
  res.json({ ok: true });
});

app.post('/api/admin/password', requireAdmin, (req, res) => {
  const { newPassword } = req.body || {};
  if (typeof newPassword !== 'string' || newPassword.length < 6) {
    return res.status(400).json({ error: 'Wachtwoord moet minstens 6 tekens zijn' });
  }
  setSetting('admin_password_hash', bcrypt.hashSync(newPassword, 10));
  res.json({ ok: true });
});

app.get('/admin', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.listen(PORT, () => {
  console.log(`Kampkaart draait op poort ${PORT}`);
});
