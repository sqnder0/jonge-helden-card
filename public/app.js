(function () {
  const pinScreen = document.getElementById('pin-screen');
  const overviewScreen = document.getElementById('overview-screen');
  const pinDots = document.querySelectorAll('#pin-dots .pin-dot');
  const pinError = document.getElementById('pin-error');
  const balanceEl = document.getElementById('balance');
  const txList = document.getElementById('tx-list');
  const logoutBtn = document.getElementById('logout-btn');

  let pin = '';
  let submitting = false;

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

  function renderPin() {
    pinDots.forEach((dot, i) => {
      dot.classList.toggle('filled', i < pin.length);
      dot.classList.remove('error');
    });
  }

  function showError(message) {
    pinError.textContent = message;
    pinDots.forEach((dot) => dot.classList.add('error'));
    setTimeout(() => {
      pin = '';
      renderPin();
    }, 400);
  }

  async function submitPin() {
    submitting = true;
    try {
      const res = await fetch('/api/verify-pin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        pinError.textContent = '';
        showOverview();
      } else {
        showError(data.error || 'Onjuiste pincode');
      }
    } catch (e) {
      showError('Verbindingsfout, probeer opnieuw');
    } finally {
      submitting = false;
    }
  }

  document.querySelectorAll('.pinpad button[data-digit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (submitting || pin.length >= 4) return;
      pin += btn.dataset.digit;
      renderPin();
      if (pin.length === 4) submitPin();
    });
  });

  document.getElementById('pin-backspace').addEventListener('click', () => {
    if (submitting) return;
    pin = pin.slice(0, -1);
    pinError.textContent = '';
    renderPin();
  });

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
      `;
      txList.appendChild(row);
    });
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }

  async function showOverview() {
    const res = await fetch('/api/transactions');
    if (!res.ok) {
      pinScreen.classList.remove('hidden');
      overviewScreen.classList.add('hidden');
      return;
    }
    const data = await res.json();
    balanceEl.textContent = formatEuro(data.balance);
    renderTransactions(data.transactions);
    pinScreen.classList.add('hidden');
    overviewScreen.classList.remove('hidden');
  }

  logoutBtn.addEventListener('click', async () => {
    await fetch('/api/logout', { method: 'POST' });
    pin = '';
    renderPin();
    overviewScreen.classList.add('hidden');
    pinScreen.classList.remove('hidden');
  });

  renderPin();
})();
