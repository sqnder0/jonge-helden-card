(function () {
  const loginScreen = document.getElementById('login-screen');
  const adminScreen = document.getElementById('admin-screen');
  const passwordInput = document.getElementById('admin-password');
  const loginBtn = document.getElementById('login-btn');
  const loginError = document.getElementById('login-error');
  const logoutBtn = document.getElementById('logout-btn');
  const balanceEl = document.getElementById('balance');
  const txList = document.getElementById('tx-list');

  const TYPE_ICON = {
    storting: '⬆️',
    afhaling: '⬇️',
    aankoop: '🛒',
    correctie: '🛠️',
    overig: '💠',
  };

  function formatEuro(amount) {
    return amount.toLocaleString('nl-NL', { style: 'currency', currency: 'EUR' });
  }

  function formatDate(iso) {
    const d = new Date(iso);
    return d.toLocaleString('nl-NL', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  async function checkSession() {
    const res = await fetch('/api/admin/session');
    const data = await res.json();
    if (data.admin) {
      showAdmin();
    } else {
      loginScreen.classList.remove('hidden');
      adminScreen.classList.add('hidden');
    }
  }

  loginBtn.addEventListener('click', async () => {
    loginError.textContent = '';
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: passwordInput.value }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      passwordInput.value = '';
      showAdmin();
    } else {
      loginError.textContent = data.error || 'Onjuist wachtwoord';
    }
  });

  passwordInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') loginBtn.click();
  });

  logoutBtn.addEventListener('click', async () => {
    await fetch('/api/admin/logout', { method: 'POST' });
    loginScreen.classList.remove('hidden');
    adminScreen.classList.add('hidden');
  });

  async function showAdmin() {
    loginScreen.classList.add('hidden');
    adminScreen.classList.remove('hidden');
    await refresh();
  }

  async function refresh() {
    const res = await fetch('/api/admin/transactions');
    if (!res.ok) {
      loginScreen.classList.remove('hidden');
      adminScreen.classList.add('hidden');
      return;
    }
    const data = await res.json();
    balanceEl.textContent = formatEuro(data.balance);
    renderTransactions(data.transactions);
  }

  function renderTransactions(transactions) {
    txList.innerHTML = '';
    if (!transactions.length) {
      txList.innerHTML = '<div class="empty-state">Nog geen transacties</div>';
      return;
    }
    transactions.forEach((tx) => {
      const row = document.createElement('div');
      row.className = 'tx-row';
      const positive = tx.amount >= 0;
      row.innerHTML = `
        <div class="tx-icon">${TYPE_ICON[tx.type] || '💠'}</div>
        <div class="tx-info">
          <div class="tx-desc">${escapeHtml(tx.description)}</div>
          <div class="tx-date">${formatDate(tx.created_at)}</div>
        </div>
        <div class="tx-amount ${positive ? 'positive' : 'negative'}">${positive ? '+' : ''}${formatEuro(tx.amount)}</div>
        <button class="tx-delete" data-id="${tx.id}" title="Verwijderen">✕</button>
      `;
      txList.appendChild(row);
    });
    txList.querySelectorAll('.tx-delete').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!confirm('Deze transactie verwijderen?')) return;
        await fetch(`/api/admin/transactions/${btn.dataset.id}`, { method: 'DELETE' });
        refresh();
      });
    });
  }

  // ---- Nieuwe transactie ----
  const txDesc = document.getElementById('tx-desc');
  const txAmount = document.getElementById('tx-amount');
  const txType = document.getElementById('tx-type');
  const txDirection = document.getElementById('tx-direction');
  const txError = document.getElementById('tx-error');

  document.getElementById('tx-submit').addEventListener('click', async () => {
    txError.textContent = '';
    const amountValue = parseFloat(txAmount.value);
    if (!txDesc.value.trim() || !Number.isFinite(amountValue) || amountValue <= 0) {
      txError.textContent = 'Vul een omschrijving en een geldig bedrag in';
      return;
    }
    const signedAmount = txDirection.value === 'min' ? -Math.abs(amountValue) : Math.abs(amountValue);
    const res = await fetch('/api/admin/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ description: txDesc.value.trim(), amount: signedAmount, type: txType.value }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      txDesc.value = '';
      txAmount.value = '';
      refresh();
    } else {
      txError.textContent = data.error || 'Er ging iets mis';
    }
  });

  // ---- Wisselkantoor snelknoppen ----
  const wisselkantoorModal = document.getElementById('wisselkantoor-modal');
  const wisselkantoorTitle = document.getElementById('wisselkantoor-title');
  const wisselkantoorAmount = document.getElementById('wisselkantoor-amount');
  const wisselkantoorError = document.getElementById('wisselkantoor-error');
  let wisselkantoorRichting = null;

  function openWisselkantoor(richting) {
    wisselkantoorRichting = richting;
    wisselkantoorTitle.textContent =
      richting === 'storting' ? 'Wisselkantoor - storting' : 'Wisselkantoor - afhaling';
    wisselkantoorAmount.value = '';
    wisselkantoorError.textContent = '';
    wisselkantoorModal.classList.remove('hidden');
    wisselkantoorAmount.focus();
  }

  function closeWisselkantoor() {
    wisselkantoorModal.classList.add('hidden');
    wisselkantoorRichting = null;
  }

  document.getElementById('quick-storting').addEventListener('click', () => openWisselkantoor('storting'));
  document.getElementById('quick-afhaling').addEventListener('click', () => openWisselkantoor('afhaling'));
  document.getElementById('wisselkantoor-cancel').addEventListener('click', closeWisselkantoor);

  document.getElementById('wisselkantoor-confirm').addEventListener('click', async () => {
    const amount = parseFloat(wisselkantoorAmount.value);
    if (!Number.isFinite(amount) || amount <= 0) {
      wisselkantoorError.textContent = 'Vul een geldig bedrag in';
      return;
    }
    const res = await fetch('/api/admin/wisselkantoor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ richting: wisselkantoorRichting, amount }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      closeWisselkantoor();
      refresh();
    } else {
      wisselkantoorError.textContent = data.error || 'Er ging iets mis';
    }
  });

  wisselkantoorAmount.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') document.getElementById('wisselkantoor-confirm').click();
  });

  // ---- Instellingen ----
  document.getElementById('pin-submit').addEventListener('click', async () => {
    const el = document.getElementById('pin-settings-error');
    const newPin = document.getElementById('new-pin').value;
    el.textContent = '';
    const res = await fetch('/api/admin/pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPin }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      document.getElementById('new-pin').value = '';
      el.textContent = 'Pincode gewijzigd ✔';
      el.style.color = 'var(--green)';
    } else {
      el.style.color = 'var(--red)';
      el.textContent = data.error || 'Er ging iets mis';
    }
  });

  document.getElementById('password-submit').addEventListener('click', async () => {
    const el = document.getElementById('password-settings-error');
    const newPassword = document.getElementById('new-password').value;
    el.textContent = '';
    const res = await fetch('/api/admin/password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newPassword }),
    });
    const data = await res.json();
    if (res.ok && data.ok) {
      document.getElementById('new-password').value = '';
      el.textContent = 'Wachtwoord gewijzigd ✔';
      el.style.color = 'var(--green)';
    } else {
      el.style.color = 'var(--red)';
      el.textContent = data.error || 'Er ging iets mis';
    }
  });

  checkSession();
})();
