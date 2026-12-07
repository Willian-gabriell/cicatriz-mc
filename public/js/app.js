// ===== Cicatriz MC - Client JavaScript =====

document.addEventListener('DOMContentLoaded', () => {
  // Initialize Lucide icons
  if (window.lucide) lucide.createIcons();

  // Sidebar toggle
  initSidebar();

  // Dropdowns
  initDropdowns();

  // Toasts
  initToasts();

  // Modals
  initModals();

  // Forms
  initForms();

  // Like buttons (AJAX)
  initLikes();

  // Auto-dismiss alerts
  initAlerts();

  // Notifications
  initNotifications();
});

// ===== Sidebar =====
function initSidebar() {
  const toggle = document.getElementById('sidebarToggle');
  const sidebar = document.getElementById('sidebar');

  if (!toggle || !sidebar) return;

  // Create overlay for mobile
  let overlay = document.getElementById('sidebarOverlay');
  if (!overlay) {
    overlay = document.createElement('div');
    overlay.id = 'sidebarOverlay';
    overlay.className = 'sidebar-overlay';
    document.body.appendChild(overlay);
  }

  function openSidebar() {
    sidebar.classList.add('open');
    overlay.classList.add('show');
    document.body.style.overflow = 'hidden';
  }

  function closeSidebar() {
    sidebar.classList.remove('open');
    overlay.classList.remove('show');
    document.body.style.overflow = '';
  }

  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    if (sidebar.classList.contains('open')) {
      closeSidebar();
    } else {
      openSidebar();
    }
  });

  overlay.addEventListener('click', closeSidebar);

  // Close sidebar when clicking a nav link (mobile)
  sidebar.querySelectorAll('.nav-item').forEach(link => {
    link.addEventListener('click', () => {
      if (window.innerWidth <= 768) closeSidebar();
    });
  });
}

// ===== Dropdowns =====
function toggleDropdown(id) {
  const all = document.querySelectorAll('.dropdown');
  all.forEach(d => {
    if (d.id !== id) d.classList.remove('show');
  });
  const el = document.getElementById(id);
  if (el) el.classList.toggle('show');
}

function initDropdowns() {
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.dropdown') && !e.target.closest('[onclick*="toggleDropdown"]')) {
      document.querySelectorAll('.dropdown.show').forEach(d => d.classList.remove('show'));
    }
  });
}

// ===== Toasts =====
function initToasts() {
  const container = document.querySelector('.toast-container');
  if (!container) return;

  // Auto-dismiss existing toasts
  container.querySelectorAll('.toast').forEach(toast => {
    setTimeout(() => dismissToast(toast), 5000);
  });
}

function showToast(message, type = 'success') {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <span>${message}</span>
    <button onclick="dismissToast(this.parentElement)" style="background:none;border:none;color:inherit;cursor:pointer;padding:0;margin-left:var(--space-2)">
      <i data-lucide="x" style="width:16px;height:16px"></i>
    </button>
  `;

  container.appendChild(toast);
  if (window.lucide) lucide.createIcons();

  // Trigger animation
  requestAnimationFrame(() => toast.classList.add('show'));

  setTimeout(() => dismissToast(toast), 5000);
}

function dismissToast(toast) {
  if (!toast) return;
  toast.classList.remove('show');
  setTimeout(() => toast.remove(), 300);
}

// ===== Modals =====
function initModals() {
  document.querySelectorAll('[data-modal]').forEach(trigger => {
    trigger.addEventListener('click', () => {
      const modal = document.getElementById(trigger.dataset.modal);
      if (modal) openModal(modal);
    });
  });
}

function openModal(modal) {
  if (typeof modal === 'string') modal = document.getElementById(modal);
  if (!modal) return;
  modal.classList.add('show');
  document.body.style.overflow = 'hidden';
}

function closeModal(modal) {
  if (typeof modal === 'string') modal = document.getElementById(modal);
  if (!modal) return;
  modal.classList.remove('show');
  document.body.style.overflow = '';
}

// Close modal on backdrop click
document.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal-backdrop')) {
    closeModal(e.target);
  }
});

// Close modal on Escape
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const open = document.querySelector('.modal-backdrop.show');
    if (open) closeModal(open);
  }
});

// ===== Forms =====
function initForms() {
  // Confirm delete
  document.querySelectorAll('form[data-confirm]').forEach(form => {
    form.addEventListener('submit', (e) => {
      if (!confirm(form.dataset.confirm)) {
        e.preventDefault();
      }
    });
  });

  // CPF mask
  document.querySelectorAll('input[name="cpf"]').forEach(input => {
    input.addEventListener('input', (e) => {
      let v = e.target.value.replace(/\D/g, '');
      if (v.length > 11) v = v.slice(0, 11);
      if (v.length > 9) v = v.replace(/(\d{3})(\d{3})(\d{3})(\d{1,2})/, '$1.$2.$3-$4');
      else if (v.length > 6) v = v.replace(/(\d{3})(\d{3})(\d{1,3})/, '$1.$2.$3');
      else if (v.length > 3) v = v.replace(/(\d{3})(\d{1,3})/, '$1.$2');
      e.target.value = v;
    });
  });

  // Phone mask
  document.querySelectorAll('input[name="phone"], input[name="emergency_contact_phone"]').forEach(input => {
    input.addEventListener('input', (e) => {
      let v = e.target.value.replace(/\D/g, '');
      if (v.length > 11) v = v.slice(0, 11);
      if (v.length > 10) v = v.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
      else if (v.length > 6) v = v.replace(/(\d{2})(\d{4})(\d{1,4})/, '($1) $2-$3');
      else if (v.length > 2) v = v.replace(/(\d{2})(\d{1,5})/, '($1) $2');
      e.target.value = v;
    });
  });

  // Money mask
  document.querySelectorAll('input[data-money]').forEach(input => {
    input.addEventListener('input', (e) => {
      let v = e.target.value.replace(/\D/g, '');
      v = (parseInt(v) / 100).toFixed(2);
      e.target.value = v;
    });
  });
}

// ===== Like Buttons =====
function initLikes() {
  document.querySelectorAll('.like-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.preventDefault();
      const postId = btn.dataset.postId;

      try {
        const res = await fetch(`/social/post/${postId}/like`, {
          method: 'POST',
          headers: { 'X-Requested-With': 'XMLHttpRequest' }
        });

        if (res.ok) {
          const data = await res.json();
          const countEl = btn.querySelector('.like-count');
          if (countEl) countEl.textContent = data.likes;
          btn.classList.toggle('liked', data.liked);
        }
      } catch (err) {
        console.error('Like error:', err);
      }
    });
  });
}

// ===== Alerts =====
function initAlerts() {
  document.querySelectorAll('.alert').forEach(alert => {
    setTimeout(() => {
      alert.style.opacity = '0';
      alert.style.transition = 'opacity 0.3s';
      setTimeout(() => alert.remove(), 300);
    }, 8000);
  });
}

// ===== Notifications =====
let notificationsLoaded = false;

function initNotifications() {
  const notifBtn = document.querySelector('.header-notifications');
  if (!notifBtn) return;

  notifBtn.addEventListener('click', () => {
    if (!notificationsLoaded) {
      loadNotifications();
      notificationsLoaded = true;
    }
  });
}

async function loadNotifications() {
  const list = document.getElementById('notifList');
  if (!list) return;

  try {
    const res = await fetch('/api/notifications');
    const data = await res.json();

    if (data.notifications.length === 0) {
      list.innerHTML = '<div style="padding:var(--space-4);text-align:center;color:var(--c-text-muted);font-size:var(--fs-sm);">Nenhuma notificacao</div>';
      return;
    }

    const typeIcons = { pagamento: 'credit-card', evento: 'calendar', comunicado: 'megaphone', social: 'heart', sistema: 'bell' };

    list.innerHTML = data.notifications.map(n => {
      const icon = typeIcons[n.type] || 'bell';
      const time = timeAgo(new Date(n.created_at));
      const unreadClass = n.is_read ? '' : 'notif-unread';
      return `<a href="${n.link || '#'}" class="notif-item ${unreadClass}" data-id="${n.id}" onclick="markNotifRead('${n.id}')">
        <div class="notif-icon"><i data-lucide="${icon}" style="width:16px;height:16px"></i></div>
        <div class="notif-content">
          <div class="notif-title">${escapeHtml(n.title)}</div>
          ${n.message ? '<div class="notif-msg">' + escapeHtml(n.message).substring(0, 60) + '</div>' : ''}
          <div class="notif-time">${time}</div>
        </div>
      </a>`;
    }).join('');

    if (data.unreadCount > 0) {
      list.innerHTML += `<div style="padding:var(--space-2);text-align:center;border-top:1px solid var(--c-border);">
        <button class="btn btn-ghost btn-sm" onclick="markAllNotifRead()" style="font-size:var(--fs-xs);">Marcar todas como lidas</button>
      </div>`;
    }

    if (window.lucide) lucide.createIcons();
  } catch (err) {
    console.error('Error loading notifications:', err);
  }
}

async function markNotifRead(id) {
  try {
    await fetch(`/api/notifications/${id}/read`, { method: 'POST' });
    const item = document.querySelector(`.notif-item[data-id="${id}"]`);
    if (item) item.classList.remove('notif-unread');
    updateNotifBadge(-1);
  } catch (e) {}
}

async function markAllNotifRead() {
  try {
    await fetch('/api/notifications/read-all', { method: 'POST' });
    document.querySelectorAll('.notif-unread').forEach(el => el.classList.remove('notif-unread'));
    updateNotifBadge(0, true);
    showToast('Todas as notificacoes marcadas como lidas');
  } catch (e) {}
}

function updateNotifBadge(change, reset = false) {
  const dot = document.querySelector('.notification-dot');
  if (reset) {
    if (dot) dot.remove();
    return;
  }
  if (dot) {
    let count = parseInt(dot.textContent) || 0;
    count = Math.max(0, count + change);
    if (count === 0) dot.remove();
    else dot.textContent = count > 9 ? '9+' : count;
  }
}

function timeAgo(date) {
  const seconds = Math.floor((new Date() - date) / 1000);
  if (seconds < 60) return 'agora';
  if (seconds < 3600) return Math.floor(seconds / 60) + 'min';
  if (seconds < 86400) return Math.floor(seconds / 3600) + 'h';
  if (seconds < 604800) return Math.floor(seconds / 86400) + 'd';
  return date.toLocaleDateString('pt-BR');
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

// ===== Utilities =====
function formatMoney(value) {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

function debounce(fn, delay = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}
