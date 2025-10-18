/* ========= Helpers ========= */
function $(sel, root = document) { return root.querySelector(sel); }
function $on(el, ev, fn, opts) { if (el) el.addEventListener(ev, fn, opts); }

/* ========= Стан оплати / розблокування заявки ========= */
function refreshSubmitState() {
  const submitBtn = $('#submitBtn');
  const payState = $('#payState');
  const clicked = (localStorage.getItem('clickedPay') === '1');
  const nonce = (sessionStorage.getItem('pay_nonce') === '1');

  const allow = clicked && nonce;
  if (submitBtn) submitBtn.disabled = !allow;

  if (payState) {
    payState.textContent = allow
      ? 'Оплата підтверджена'
      : (clicked ? 'Відкрито оплату, підтвердіть у цій вкладці' : 'Оплата ще не підтверджена');
    payState.classList.toggle('ok', allow);
    payState.classList.toggle('bad', !allow);
  }
}

/* ========= Авто-нумерація (Enter додає наступний номер) ========= */
function initPlayersAutonum() {
  const ta = $('#players');
  if (!ta) return;
  const maxPlayers = 5;

  const renumberAll = (value) => value
    .replace(/\r/g, '')
    .split('\n')
    .filter(Boolean)
    .slice(0, maxPlayers)
    .map((line, i) => `${i + 1}) ${line.replace(/^\s*\d+\)\s*/, '')}`)
    .join('\n');

  $on(ta, 'keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      let lines = ta.value.replace(/\r/g,'').split('\n').filter(l => l.length > 0);
      if (lines.length === 0) lines = [''];
      if (lines.length >= maxPlayers) return;

      lines = lines.map((l, i) => `${i + 1}) ${l.replace(/^\s*\d+\)\s*/, '')}`);
      lines.push(`${lines.length + 1}) `);

      ta.value = lines.join('\n');
      ta.selectionStart = ta.selectionEnd = ta.value.length;
      saveRegisterDraft(); // щоб одразу зберегти новий стан
    }
  });

  $on(ta, 'blur', () => { ta.value = renumberAll(ta.value); saveRegisterDraft(); });
  ta.value = renumberAll(ta.value);
}

/* ========= Автозбереження чернетки форми реєстрації ========= */
const DRAFT_KEY = 'register_draft_v1';

function getRegisterFields() {
  const form = $('#registerForm');
  if (!form) return null;
  return {
    team: $('#teamName')?.value || '',
    captain: $('#captain')?.value || '',
    telegram: $('#telegram')?.value || '',
    email: $('#email')?.value || '',
    players: $('#players')?.value || '',
  };
}

function loadRegisterDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (!raw) return;
    const d = JSON.parse(raw);
    if ($('#teamName'))  $('#teamName').value  = d.team ?? '';
    if ($('#captain'))   $('#captain').value   = d.captain ?? '';
    if ($('#telegram'))  $('#telegram').value  = d.telegram ?? '';
    if ($('#email'))     $('#email').value     = d.email ?? '';
    if ($('#players'))   $('#players').value   = d.players ?? '';
  } catch {}
}

function saveRegisterDraft() {
  const data = getRegisterFields();
  if (!data) return;
  try { localStorage.setItem(DRAFT_KEY, JSON.stringify(data)); } catch {}
}

function clearRegisterDraft() {
  try { localStorage.removeItem(DRAFT_KEY); } catch {}
}

/* ========= Register page ========= */
function initRegisterPage() {
  // відновити чернетку ДО ініціалізації нумерації, щоб вона одразу вирівнялась
  loadRegisterDraft();

  const goPayBtn = $('#goPayBtn');
  if (goPayBtn) {
    $on(goPayBtn, 'click', () => {
      sessionStorage.setItem('pay_nonce', '1'); // маркер поточної вкладки
      saveRegisterDraft(); // перестраховка перед переходом
      window.location.href = 'payment.html';
    });
  }

  // автонумерація
  initPlayersAutonum();

  // зберігати чернетку при вводі в будь-яке поле
  ['#teamName','#captain','#telegram','#email','#players'].forEach(sel => {
    const el = $(sel);
    if (el) $on(el, 'input', saveRegisterDraft);
  });

  refreshSubmitState();
}

/* ========= Payment page ========= */
function initPaymentPage() {
  // клік по «відкрити банку» позначає оплату
  const openMono = $('#openMono');
  const openMonoBtn = $('#openMonoBtn');
  const setPaid = () => localStorage.setItem('clickedPay', '1');
  if (openMono)    $on(openMono, 'click', setPaid);
  if (openMonoBtn) $on(openMonoBtn, 'click', setPaid);
}

/* ========= Formspree ========= */
function attachFormspree(form) {
  if (!form) return;
  const submitBtn = form.querySelector('button[type="submit"]');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    // реєстрація — фінальна перевірка оплати
    if (form.id === 'registerForm') {
      const clicked = (localStorage.getItem('clickedPay') === '1');
      const nonce = (sessionStorage.getItem('pay_nonce') === '1');
      if (!(clicked && nonce)) {
        alert('Спочатку перейдіть на сторінку оплати (кнопка «Перейти до оплати»), відкрийте банку, а потім поверніться до форми.');
        return;
      }
    }

    if (!form.reportValidity()) return;

    const action = form.getAttribute('action') || 'https://formspree.io/f/mvgbjqyy';
    const fd = new FormData(form);

    const old = submitBtn ? submitBtn.textContent : '';
    if (submitBtn) { submitBtn.disabled = true; submitBtn.textContent = 'Відправляю...'; }

    try {
      const resp = await fetch(action, { method: 'POST', body: fd, headers: { Accept: 'application/json' } });
      if (resp.ok) {
        alert('✅ Успішно відправлено!');
        form.reset();
        clearRegisterDraft();     // щоб не підставляло старі дані наступного разу
        refreshSubmitState();
      } else {
        alert('❌ Не вдалось відправити. Спробуйте ще раз.');
      }
    } catch {
      alert('⚠️ Помилка мережі. Перевірте інтернет і спробуйте ще раз.');
    } finally {
      if (submitBtn) { submitBtn.disabled = false; submitBtn.textContent = old; }
    }
  });
}

/* ========= Ініт ========= */
document.addEventListener('DOMContentLoaded', () => {
  const path = location.pathname.toLowerCase();

  attachFormspree($('#registerForm'));
  attachFormspree($('#supportForm'));

  if (path.endsWith('register.html') || path.endsWith('/register')) {
    initRegisterPage();
  } else if (path.endsWith('payment.html') || path.endsWith('/payment')) {
    initPaymentPage();
  } else {
    refreshSubmitState();
  }
});

/* ========= Українські тексти валідації (для required-полів) ========= */
document.addEventListener('DOMContentLoaded', () => {
  const messages = {
    team: "Введіть назву команди",
    captain: "Введіть імʼя та нік капітана",
    telegram: "Введіть нік у Telegram",
    email: "Введіть коректний email",
    players: "Вкажіть склад команди (хоча б 1 гравець)"
  };

  document.querySelectorAll('input[required], textarea[required]').forEach(el => {
    el.addEventListener('invalid', () => {
      const name = el.getAttribute('name');
      if (messages[name]) el.setCustomValidity(messages[name]);
    });
    el.addEventListener('input', () => el.setCustomValidity(''));
  });
});
