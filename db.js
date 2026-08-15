const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'kampkaart.json');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

function loadData() {
  if (!fs.existsSync(DB_PATH)) {
    return { settings: {}, transactions: [], nextId: 1 };
  }
  const raw = fs.readFileSync(DB_PATH, 'utf8');
  const parsed = JSON.parse(raw);
  return {
    settings: parsed.settings || {},
    transactions: parsed.transactions || [],
    nextId: parsed.nextId || 1,
  };
}

const data = loadData();

function persist() {
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2));
  fs.renameSync(tmpPath, DB_PATH);
}

function getSetting(key) {
  return Object.prototype.hasOwnProperty.call(data.settings, key) ? data.settings[key] : null;
}

function setSetting(key, value) {
  data.settings[key] = value;
  persist();
}

function getBalance() {
  return data.transactions.reduce((sum, tx) => sum + tx.amount, 0);
}

function listTransactions() {
  return [...data.transactions].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
}

function addTransaction({ description, amount, type }) {
  const tx = {
    id: data.nextId++,
    created_at: new Date().toISOString(),
    description,
    amount,
    type,
  };
  data.transactions.push(tx);
  persist();
  return tx;
}

function deleteTransaction(id) {
  data.transactions = data.transactions.filter((tx) => tx.id !== id);
  persist();
}

// Eerste opstart: PIN, admin-wachtwoord en startsaldo instellen vanuit env vars als ze nog niet bestaan.
if (!getSetting('pin_hash')) {
  const initialPin = process.env.VIEW_PIN || '1234';
  setSetting('pin_hash', bcrypt.hashSync(initialPin, 10));
}
if (!getSetting('admin_password_hash')) {
  const initialAdminPassword = process.env.ADMIN_PASSWORD || 'wijzigmij';
  setSetting('admin_password_hash', bcrypt.hashSync(initialAdminPassword, 10));
}
if (!getSetting('seeded_starting_balance')) {
  const startBalance = parseFloat(process.env.STARTING_BALANCE || '0');
  if (startBalance !== 0) {
    addTransaction({ description: 'Startsaldo', amount: startBalance, type: 'storting' });
  }
  setSetting('seeded_starting_balance', '1');
}

module.exports = {
  getSetting,
  setSetting,
  getBalance,
  listTransactions,
  addTransaction,
  deleteTransaction,
};
