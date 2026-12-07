/**
 * ADMIN PANEL - Navigation and Modal Management
 */

const API_BASE_URL = window.DATAPLATE_API_BASE_URL
  || localStorage.getItem('DATAPLATE_API_BASE_URL')
  || (() => {
    const h = window.location.hostname;
    const isLocalFile = window.location.protocol === 'file:' || !h;
    const isLocal = isLocalFile || h === 'localhost' || h === '127.0.0.1';
    if (isLocal && window.location.port === '8081') return '/api';
    if (isLocalFile) return 'http://localhost:8081/api';
    if (isLocal) return `http://${h}:8081/api`;
    // Mantem frontend e API no mesmo host quando o painel e acessado pela rede local.
    return `http://${h}:8081/api`;
  })();

const ADMIN_SESSION_KEY = 'dataplate:adminSession';
const ADMIN_PANEL_USERS = {
  admin: {
    name: 'Administrador',
    initials: 'AD',
    cpf: '000.000.000-01',
    role: 'Administrador'
  },
  gerente: {
    name: 'Gerente Principal',
    initials: 'GP',
    cpf: '000.000.000-02',
    role: 'Gerente'
  },
  atendente: {
    name: 'Atendente',
    initials: 'AT',
    cpf: '111.111.111-11',
    role: 'Operacional'
  },
  cozinha: {
    name: 'Cozinha',
    initials: 'CZ',
    cpf: '222.222.222-22',
    role: 'Pedidos e preparo'
  },
  caixa: {
    name: 'Caixa',
    initials: 'CX',
    cpf: '333.333.333-33',
    role: 'PDV e vendas'
  }
};

// Perfil do backend -> chave do painel (RN-AC06: perfil desconhecido nao acessa)
const PANEL_ROLE_BY_BACKEND_ROLE = {
  ADMIN: 'admin',
  GERENTE: 'gerente',
  FUNCIONARIO: 'atendente',
  CAIXA: 'caixa',
  COZINHA: 'cozinha'
};
const PANEL_HOME_BY_ROLE = {
  admin: 'adm.html',
  gerente: 'adm.html',
  atendente: 'atendente.html',
  caixa: 'pdv.html',
  cozinha: 'cozinha.html'
};

// Login real (com token): vale o backendRole. Modo demonstracao (sem token): vale o userKey.
function resolvePanelRole(session) {
  if (!session) return null;
  const token = session.token || session.accessToken;
  if (!token) return null;
  if (session.backendRole) return PANEL_ROLE_BY_BACKEND_ROLE[session.backendRole] || null;
  if (token) return null;
  return Object.prototype.hasOwnProperty.call(PANEL_HOME_BY_ROLE, session.userKey) ? session.userKey : null;
}

function readSessionRaw() {
  try {
    return JSON.parse(sessionStorage.getItem(ADMIN_SESSION_KEY) || 'null');
  } catch (_) {
    return null;
  }
}

const CURRENT_PANEL_ROLE = resolvePanelRole(readSessionRaw());
const PANEL_ACCESS_ALLOWED = CURRENT_PANEL_ROLE === 'admin' || CURRENT_PANEL_ROLE === 'gerente';

if (!CURRENT_PANEL_ROLE) {
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
  window.location.replace('adm-login.html');
} else if (!PANEL_ACCESS_ALLOWED) {
  window.location.replace(PANEL_HOME_BY_ROLE[CURRENT_PANEL_ROLE]);
} else {
  // Tema visual por perfil (role-theme.css), aplicado antes do primeiro paint
  document.documentElement.dataset.panelRole = CURRENT_PANEL_ROLE;
}

function isAdminRole() { return CURRENT_PANEL_ROLE === 'admin'; }
function isGerenteRole() { return CURRENT_PANEL_ROLE === 'gerente'; }

// Secoes do painel por perfil. Secao fora do mapa: negada.
const SECTION_ROLES = {
  home:                  ['admin', 'gerente'],
  pedidos:               ['admin', 'gerente'],
  cancelamentos:         ['admin', 'gerente'],
  pagamentos:            ['admin', 'gerente'],
  mesas:                 ['gerente'],
  cozinha:               ['gerente'],
  clientes:              ['gerente'],
  fornecedores:          ['gerente'],
  funcionarios:          ['admin', 'gerente'],
  cardapio:              ['gerente'],
  insumos:               ['gerente'],
  'rel-vendas':          ['admin', 'gerente'],
  'rel-financeiro':      ['admin', 'gerente'],
  'rel-cardapio':        ['admin', 'gerente'],
  'rel-bcg':             ['admin', 'gerente'],
  'rel-operacional':     ['admin', 'gerente'],
  'rel-avaliacoes':      ['admin', 'gerente'],
  'config-restaurante':  ['admin', 'gerente'],
  'config-usuarios':     ['admin', 'gerente'],
  'config-integracao':   ['admin', 'gerente'],
  'config-notificacoes': ['admin', 'gerente']
};

function canAccessSection(sectionId) {
  const id = sectionId === 'dashboard' ? 'home' : sectionId;
  return Boolean(CURRENT_PANEL_ROLE && SECTION_ROLES[id]?.includes(CURRENT_PANEL_ROLE));
}

// Aplica visibilidade por perfil: [data-roles], atalhos/menus que navegam para secoes e grupos vazios.
function applyRoleVisibility() {
  const role = CURRENT_PANEL_ROLE;
  const hide = (el) => { el.hidden = true; el.style.display = 'none'; };

  document.querySelectorAll('[data-roles]').forEach((el) => {
    const roles = el.getAttribute('data-roles').split(/\s+/).filter(Boolean);
    if (!roles.includes(role)) hide(el);
  });

  document.querySelectorAll('[onclick*="navigateTo(\'"], [onclick*="openDashboardCard(\'"]').forEach((el) => {
    const match = /(?:navigateTo|openDashboardCard)\('([^']+)'/.exec(el.getAttribute('onclick') || '');
    if (match && !canAccessSection(match[1])) hide(el);
  });

  document.querySelectorAll('.admin-section-nav .dropdown').forEach((dropdown) => {
    const visible = Array.from(dropdown.querySelectorAll('.dropdown-link')).some((link) => !link.hidden);
    if (!visible) hide(dropdown);
  });

  document.querySelectorAll('.shortcut-group').forEach((group) => {
    const visible = Array.from(group.querySelectorAll('.home-shortcut')).some((item) => !item.hidden);
    if (!visible) hide(group);
  });

  const datalist = document.getElementById('adminHomeSearchOptions');
  datalist?.querySelectorAll('option').forEach((option) => {
    const route = findAdminRoute(option.value);
    if (!route) option.remove();
  });

  // Restaurante: somente o Administrador altera (Gerente apenas consulta)
  const restauranteForm = document.getElementById('formConfigRestaurante');
  if (restauranteForm && !isAdminRole()) {
    restauranteForm.querySelectorAll('input, select, textarea').forEach((field) => {
      field.readOnly = true;
      field.required = false;
    });
  }

  // Integracoes: somente o Administrador altera (Gerente apenas consulta)
  const integracaoForm = document.getElementById('formIntegracao');
  if (integracaoForm && !isAdminRole()) {
    integracaoForm.querySelectorAll('input, select, textarea').forEach((field) => {
      field.readOnly = true;
      field.required = false;
    });
  }

  applyPanelIdentity();
}

// Identidade de cada painel: o Administrador administra o sistema; o Gerente gere o restaurante.
const PANEL_IDENTITY = {
  admin: {
    title: 'DataPlate - Administração do Sistema',
    moduleLabel: 'Administração',
    headerRole: 'Administrador do sistema',
    ribbonIcon: '⚙',
    ribbonTag: 'Administração do sistema',
    ribbonText: 'Usuários, perfis de acesso e configurações. A operação do restaurante é do Gerente.',
    groupLabels: { relatorios: 'Relatórios (consulta)' },
    breadcrumbs: {
      home: ['Administração', 'Painel'],
      'config-usuarios': ['Sistema', 'Usuários e perfis'],
      'config-restaurante': ['Sistema', 'Restaurante'],
      'config-integracao': ['Sistema', 'Integrações'],
      'config-notificacoes': ['Sistema', 'Notificações'],
      funcionarios: ['Pessoas', 'Funcionários'],
      pedidos: ['Consultas', 'Pedidos'],
      pagamentos: ['Consultas', 'Pagamentos'],
      cancelamentos: ['Consultas', 'Cancelamentos']
    },
    sectionHeaders: {
      'config-usuarios': ['Usuários e Perfis de Acesso', 'Crie usuários, defina o perfil de cada um e controle quem está ativo'],
      funcionarios: ['Funcionários', 'Consulta da equipe cadastrada pelo Gerente']
    },
    scopeBanners: {
      'config-usuarios': 'Você gerencia todos os perfis: Administrador, Gerente, Atendente, Caixa e Cozinha.',
      funcionarios: 'Modo consulta: o Administrador vê a equipe sem CPF, telefone e salário. Cadastro e edição de funcionários são feitos pelo Gerente.',
      pedidos: 'Modo consulta: lançar, cancelar e receber pedidos é tarefa do Gerente e da equipe operacional.',
      pagamentos: 'Modo consulta: os recebimentos são registrados pelo Caixa e pelo Gerente.',
      cancelamentos: 'Modo consulta: cancelamentos são feitos pela equipe operacional e autorizados pelo Gerente.',
      'rel-vendas': 'Relatório em modo consulta.',
      'rel-financeiro': 'Relatório em modo consulta.',
      'rel-cardapio': 'Relatório em modo consulta.',
      'rel-bcg': 'Relatório em modo consulta.',
      'rel-operacional': 'Relatório em modo consulta.'
    }
  },
  gerente: {
    title: 'DataPlate - Gestão do Restaurante',
    moduleLabel: 'Gestão',
    headerRole: 'Gerente do restaurante',
    ribbonIcon: '◆',
    ribbonTag: 'Gestão do restaurante',
    ribbonText: 'Cardápio, estoque, equipe, salão, caixa e relatórios. Usuários e configurações do sistema são do Administrador.',
    groupLabels: {},
    breadcrumbs: {
      home: ['Gestão', 'Painel'],
      'config-usuarios': ['Equipe', 'Equipe operacional']
    },
    sectionHeaders: {
      'config-usuarios': ['Equipe Operacional', 'Usuários de Atendente, Caixa e Cozinha']
    },
    scopeBanners: {
      'config-usuarios': 'Você gerencia apenas usuários de Atendente, Caixa e Cozinha. Administradores e Gerentes são mantidos pelo Administrador do sistema.',
      'config-restaurante': 'Modo consulta: os dados do restaurante são mantidos pelo Administrador do sistema.',
      'config-integracao': 'Modo consulta: as integrações são mantidas pelo Administrador do sistema.'
    }
  }
};

function applyPanelIdentity() {
  const identity = PANEL_IDENTITY[CURRENT_PANEL_ROLE];
  if (!identity) return;
  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };

  document.title = identity.title;
  setText('moduleNavPainel', identity.moduleLabel);
  setText('headerUserRole', identity.headerRole);
  setText('panelRoleRibbonIcon', identity.ribbonIcon);
  setText('panelRoleRibbonTag', identity.ribbonTag);
  setText('panelRoleRibbonText', identity.ribbonText);
  const ribbon = document.getElementById('panelRoleRibbon');
  if (ribbon) ribbon.hidden = false;

  Object.entries(identity.groupLabels).forEach(([group, label]) => {
    const span = document.querySelector(`.shortcut-group[data-group="${group}"] .shortcut-group-label span`);
    if (span) span.textContent = label;
  });

  Object.entries(identity.sectionHeaders).forEach(([sectionId, [title, subtitle]]) => {
    const header = document.querySelector(`#${sectionId} .section-header`);
    if (!header) return;
    const h1 = header.querySelector('h1');
    const p = header.querySelector('p');
    if (h1) h1.textContent = title;
    if (p) p.textContent = subtitle;
  });

  Object.entries(identity.scopeBanners).forEach(([sectionId, message]) => {
    const header = document.querySelector(`#${sectionId} .section-header`);
    if (!header || header.nextElementSibling?.classList.contains('role-scope-banner')) return;
    const banner = document.createElement('div');
    banner.className = 'role-scope-banner';
    banner.setAttribute('role', 'note');
    banner.innerHTML = `<strong>${escapeHtml(identity.ribbonTag)}</strong><span>${escapeHtml(message)}</span>`;
    header.insertAdjacentElement('afterend', banner);
  });
}

const WS_BASE_URL = (() => {
  const apiUrl = API_BASE_URL.startsWith('http')
    ? API_BASE_URL
    : `${window.location.origin}${API_BASE_URL}`;

  return apiUrl.replace(/^http/, 'ws').replace(/\/api$/, '/ws');
})();

async function buscarEnderecoPorCep(cep) {
  const response = await fetch(`${API_BASE_URL}/cep/${cep}`);
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error((body && body.mensagem) || 'CEP nao encontrado.');
  }
  return body;
}

async function readResponseBody(response) {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch (_) {
    return text;
  }
}

// Le mensagens de erro do FastAPI (detail string ou lista de validacao do Pydantic)
// e tambem dos formatos antigos (message / mensagem / erro).
function extractErrorMessage(body, fallback) {
  if (!body) return fallback;
  if (typeof body === 'string') return body || fallback;

  if (Array.isArray(body.detail)) {
    const msgs = body.detail
      .map((d) => String(d?.msg || '').replace(/^Value error,\s*/i, ''))
      .filter(Boolean);
    if (msgs.length) return msgs.join('; ');
  }
  if (typeof body.detail === 'string' && body.detail) return body.detail;

  return body.message || body.mensagem || body.erro || fallback;
}

let _encerrandoSessao = false;

async function apiFetch(endpoint, options = {}) {
  const session = readAdminSession();
  const headers = { ...(options.headers || {}) };
  const token = session?.token || session?.accessToken;
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    ...(options.method && options.method !== 'GET' ? {} : { cache: 'no-store' }),
    headers
  });

  // Sessao invalida ou expirada: volta para o login (uma unica vez).
  // Sem token (modo demonstracao) a API recusa, mas a tela permanece.
  if (response.status === 401 && token && !_encerrandoSessao) {
    _encerrandoSessao = true;
    window.logoutAdmin();
  }

  // Perfil sem permissao: avisa com a mensagem do backend (ou "Acesso negado")
  if (response.status === 403) {
    const body = await readResponseBody(response.clone()).catch(() => null);
    showToast(extractErrorMessage(body, 'Acesso negado'));
  }

  return response;
}

// Erros 4xx trazem a mensagem do backend; demais incluem o endpoint para diagnostico.
async function buildRequestError(response, endpoint, fallback) {
  const body = await readResponseBody(response).catch(() => null);
  const message = extractErrorMessage(body, response.status === 403 ? 'Acesso negado' : fallback);
  const error = new Error(response.status >= 400 && response.status < 500 ? message : `${message} (${endpoint})`);
  error.status = response.status;
  return error;
}

function showSuccessModal(title, message, duration = 4000) {
  const overlay = document.createElement('div');
  overlay.className = 'success-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.style.setProperty('--success-duration', `${duration}ms`);

  overlay.innerHTML = `
    <div class="success-box">
      <button class="success-close-btn" aria-label="Fechar">&#x2715;</button>
      <div class="success-icon-wrap">
        <svg viewBox="0 0 24 24"><polyline points="4 12 9 17 20 7"/></svg>
      </div>
      <h3 class="success-title">${title}</h3>
      <p class="success-message">${message}</p>
      <div class="success-progress-bar"><div class="success-progress-fill"></div></div>
      <button class="btn-primary success-btn">Concluir</button>
    </div>`;

  document.body.appendChild(overlay);

  function close() {
    overlay.style.animation = 'none';
    overlay.style.opacity = '0';
    overlay.style.transition = 'opacity 0.2s';
    window.setTimeout(() => overlay.remove(), 200);
  }

  const timer = window.setTimeout(close, duration);

  overlay.querySelector('.success-close-btn').addEventListener('click', () => { window.clearTimeout(timer); close(); });
  overlay.querySelector('.success-btn').addEventListener('click', () => { window.clearTimeout(timer); close(); });
  overlay.addEventListener('click', (e) => { if (e.target === overlay) { window.clearTimeout(timer); close(); } });
}

function showConfirmModal(title, message) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.setAttribute('role', 'alertdialog');
    overlay.setAttribute('aria-modal', 'true');

    overlay.innerHTML = `
      <div class="confirm-box">
        <button class="confirm-close-btn" aria-label="Fechar">&#x2715;</button>
        <div class="confirm-icon-wrap">
          <svg viewBox="0 0 24 24">
            <polyline points="3 6 5 6 21 6"/>
            <path d="M19 6l-1 14H6L5 6"/>
            <path d="M10 11v6"/><path d="M14 11v6"/>
            <path d="M9 6V4h6v2"/>
          </svg>
        </div>
        <h3 class="confirm-title">${title}</h3>
        <p class="confirm-message">${message}</p>
        <div class="confirm-actions">
          <button class="btn-secondary confirm-cancel-btn">Cancelar</button>
          <button class="btn-danger confirm-ok-btn">Excluir</button>
        </div>
      </div>`;

    document.body.appendChild(overlay);

    function close(result) {
      overlay.style.opacity = '0';
      overlay.style.transition = 'opacity 0.18s';
      window.setTimeout(() => overlay.remove(), 180);
      resolve(result);
    }

    overlay.querySelector('.confirm-ok-btn').addEventListener('click', () => close(true));
    overlay.querySelector('.confirm-cancel-btn').addEventListener('click', () => close(false));
    overlay.querySelector('.confirm-close-btn').addEventListener('click', () => close(false));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(false); });
    overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(false); });
  });
}

function showToast(message, type = 'error') {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.style.cssText = 'position:fixed;right:20px;bottom:20px;z-index:9999;display:grid;gap:8px;max-width:360px;';
    document.body.appendChild(container);
  }

  // Evita a mesma mensagem duplicada (ex.: 403 avisado pelo apiFetch e pelo chamador)
  const now = Date.now();
  if (showToast._last && showToast._last.message === message && now - showToast._last.at < 2500) return;
  showToast._last = { message, at: now };

  const toast = document.createElement('div');
  toast.textContent = message;
  toast.style.cssText = `padding:12px 14px;border-radius:8px;color:#fff;box-shadow:0 10px 30px rgba(15,23,42,.18);font:500 14px/1.35 Inter,system-ui,sans-serif;background:${type === 'success' ? '#16a34a' : '#dc2626'};`;
  container.appendChild(toast);
  window.setTimeout(() => toast.remove(), 4500);
}

// Destaca o campo CPF/CNPJ apenas quando o erro indica duplicidade
function mostrarErroCpf(form, mensagem) {
  const ehDuplicado = /cadastrad|already exists|duplic|unique|j[aá] existe/i.test(mensagem);
  if (!ehDuplicado) { showToast(mensagem); return; }

  const campo = form?.querySelector('[name="cpf"], [name="cnpj"]');
  if (campo) {
    campo.style.borderColor = '#dc2626';
    campo.style.boxShadow  = '0 0 0 3px rgba(220,38,38,.18)';
    campo.setCustomValidity('CPF já cadastrado no sistema.');
    campo.reportValidity();
    campo.addEventListener('input', () => {
      campo.style.borderColor = '';
      campo.style.boxShadow  = '';
      campo.setCustomValidity('');
    }, { once: true });
  }
  showToast('CPF já está cadastrado no sistema.', 'error');
}

function readAdminSession() {
  try {
    return JSON.parse(sessionStorage.getItem(ADMIN_SESSION_KEY) || 'null');
  } catch (_) {
    return null;
  }
}

function applyAdminSession() {
  const session = readAdminSession();
  if (!session || !PANEL_ACCESS_ALLOWED) return;

  const userKey = CURRENT_PANEL_ROLE;
  // Sessao com token (login real): os dados do usuario vem do backend e prevalecem.
  // Sessao sem token (modo demonstracao): valem os perfis fixos do painel.
  const demoProfile = ADMIN_PANEL_USERS[userKey] || {};
  const normalizedSession = session.token
    ? { ...demoProfile, ...session, userKey }
    : { ...session, ...demoProfile, userKey };
  const headerName = document.getElementById('headerUserName');
  const headerAvatar = document.getElementById('headerUserAvatar');
  const headerRole = document.getElementById('headerUserRole');
  const footerName = document.querySelector('.footer-user-name');
  const footerRole = document.querySelector('.footer-user-role');
  const footerAvatar = document.querySelector('.footer-user-avatar');
  const profileName = document.querySelector('#profileModal input[name="name"]');
  const profileCpf = document.querySelector('#profileModal input[name="cpf"]');
  const profileRole = document.querySelector('#profileModal input[name="role"]');
  const profileSummaryName = document.querySelector('#profileModal .profile-summary strong');
  const profileSummaryCpf = document.querySelector('#profileModal .profile-summary span');
  const profileAvatar = document.querySelector('#profileModal .user-avatar-large');

  const fallbackRole = userKey === 'admin' ? 'Administrador' : 'Gerente';
  if (headerName) headerName.textContent = normalizedSession.name || fallbackRole;
  if (headerAvatar) headerAvatar.textContent = normalizedSession.initials || 'AD';
  if (headerRole) headerRole.textContent = normalizedSession.role || fallbackRole;
  if (footerName) footerName.textContent = normalizedSession.name || fallbackRole;
  if (footerRole) footerRole.textContent = normalizedSession.role || fallbackRole;
  if (footerAvatar) footerAvatar.textContent = normalizedSession.initials || 'AD';
  if (profileName) profileName.value = normalizedSession.name || fallbackRole;
  if (profileCpf) profileCpf.value = normalizedSession.cpf || '';
  if (profileRole) profileRole.value = normalizedSession.role || fallbackRole;
  if (profileSummaryName) profileSummaryName.textContent = normalizedSession.name || fallbackRole;
  if (profileSummaryCpf) profileSummaryCpf.textContent = normalizedSession.cpf || '';
  if (profileAvatar) profileAvatar.textContent = normalizedSession.initials || 'AD';
  if (session.userKey !== userKey) {
    sessionStorage.setItem(ADMIN_SESSION_KEY, JSON.stringify(normalizedSession));
  }

  applyRoleVisibility();
}

window.logoutAdmin = function() {
  window.clearTimeout(websocketRetryTimer);
  window.clearTimeout(wsAdminLoadTimer);
  websocketRetryTimer = null; wsAdminLoadTimer = null;
  if (adminSocket) { adminSocket.onclose = null; adminSocket.close(); adminSocket = null; }
  sessionStorage.removeItem(ADMIN_SESSION_KEY);
  window.location.replace('adm-login.html');
};

async function postJson(endpoint, payload) {
  const response = await apiFetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    throw await buildRequestError(response, endpoint, 'Nao foi possivel salvar os dados.');
  }
  return readResponseBody(response);
}

async function putJson(endpoint, payload) {
  const response = await apiFetch(endpoint, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    throw await buildRequestError(response, endpoint, 'Nao foi possivel atualizar.');
  }
  return readResponseBody(response);
}

async function patchJson(endpoint, payload) {
  const response = await apiFetch(endpoint, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    throw await buildRequestError(response, endpoint, 'Nao foi possivel atualizar.');
  }
  return readResponseBody(response);
}

async function deleteJson(endpoint) {
  const response = await apiFetch(endpoint, { method: 'DELETE' });
  if (!response.ok) {
    throw await buildRequestError(response, endpoint, 'Nao foi possivel excluir.');
  }
  return readResponseBody(response);
}

async function getJson(endpoint) {
  const response = await apiFetch(endpoint);
  if (!response.ok) {
    throw await buildRequestError(response, endpoint, 'Erro ao carregar dados.');
  }
  return readResponseBody(response);
}

// =============================================
// NAVIGATION: Section Switching
// =============================================

const adminNavigationHistory = [];
let currentAdminSection = 'home';
let adminNavigationInitialized = false;

function navigateTo(sectionId, options = {}) {
  // Links antigos do dashboard continuam abrindo a nova tela inicial.
  if (sectionId === 'dashboard') sectionId = 'home';

  if (!document.getElementById(sectionId)) sectionId = 'home';
  // Secao nao permitida para o perfil: volta ao dashboard
  if (!canAccessSection(sectionId)) sectionId = 'home';
  if (adminNavigationInitialized && sectionId !== currentAdminSection && options.addToHistory !== false) {
    adminNavigationHistory.push(currentAdminSection);
  } else if (!adminNavigationInitialized && sectionId !== 'home') {
    adminNavigationHistory.push('home');
  }

  // Hide all sections
  document.querySelectorAll('.content-section').forEach(section => {
    section.classList.remove('active');
  });

  // Show selected section
  const selectedSection = document.getElementById(sectionId);
  if (selectedSection) {
    selectedSection.classList.add('active');
  }
  document.body.classList.toggle('admin-home-active', sectionId === 'home' || !selectedSection);
  const backButton = document.getElementById('adminBackButton');
  if (backButton) backButton.hidden = sectionId === 'home' || !selectedSection;

  // Hide logo and intro text when navigating to a section
  const logoCenter = document.querySelector('.logocenter');
  const nomeCenter = document.querySelector('.nomecenter');
  const textCenter = document.getElementById('textcenter');
  const searchInput = document.querySelector('.pesquisa');
  const searchBox = document.querySelector('.search-box');
  
  if (selectedSection) {
    if (logoCenter) logoCenter.style.display = 'none';
    if (nomeCenter) nomeCenter.style.display = 'none';
    if (textCenter) textCenter.style.display = 'none';
    if (searchInput) searchInput.style.display = 'none';
    if (searchBox) searchBox.style.display = 'none';
  } else {
    if (logoCenter) logoCenter.style.display = 'block';
    if (nomeCenter) nomeCenter.style.display = 'block';
    if (textCenter) textCenter.style.display = 'block';
    if (searchInput) searchInput.style.display = 'block';
    if (searchBox) searchBox.style.display = 'flex';
  }

  // Mapa: secao -> [grupo pai, nome de exibicao]
  const NAV_MAP = {
    home:                ['Início',       'Dashboard'],
    pedidos:             ['Operações',    'Pedidos'],
    cancelamentos:       ['Operações',    'Cancelamentos'],
    pagamentos:          ['Operações',    'Pagamentos'],
    mesas:               ['Operações',    'Mesas'],
    cozinha:             ['Operações',    'Cozinha'],
    clientes:            ['Cadastros',    'Clientes'],
    fornecedores:        ['Cadastros',    'Fornecedores'],
    funcionarios:        ['Cadastros',    'Funcionários'],
    cardapio:            ['Cadastros',    'Cardápio'],
    insumos:             ['Cadastros',    'Insumos'],
    'rel-financeiro':    ['Relatórios',   'Financeiro'],
    'rel-cardapio':      ['Relatórios',   'Desempenho do Cardápio'],
    'rel-bcg':           ['Relatórios',   'Matriz BCG'],
    'rel-operacional':   ['Relatórios',   'Operacional'],
    'rel-avaliacoes':    ['Relatórios',   'Avaliações'],
    'config-restaurante':['Configurações','Restaurante'],
    'config-usuarios':   ['Configurações','Usuários'],
    'config-integracao': ['Configurações','Integrações'],
    'config-notificacoes':['Configurações','Notificações'],
  };

  // Destacar botao pai do top nav
  document.querySelectorAll('.nav-button').forEach(btn => btn.classList.remove('active'));
  const navInfo = NAV_MAP[sectionId];
  document.getElementById('mobileAdminHome')?.classList.toggle('active', sectionId === 'home' || !selectedSection);
  if (navInfo) {
    document.querySelectorAll('.nav-button').forEach(btn => {
      if (btn.textContent.trim() === navInfo[0]) btn.classList.add('active');
    });
  }

  // Atualizar breadcrumb no header
  const bc = document.getElementById('headerBreadcrumb');
  if (bc) {
    const bcInfo = PANEL_IDENTITY[CURRENT_PANEL_ROLE]?.breadcrumbs[sectionId] || navInfo;
    if (bcInfo) {
      bc.innerHTML = `<span>${bcInfo[0]}</span><span class="bc-sep">›</span><span class="bc-current">${bcInfo[1]}</span>`;
    } else {
      bc.innerHTML = '';
    }
  }

  // Persist section in URL hash so F5 restores it
  history.replaceState(null, '', sectionId && sectionId !== 'home'
    ? '#' + sectionId
    : location.pathname
  );

  // Load data for the section being shown
  const sectionLoaders = {
    home:           isAdminRole() ? () => { carregarPainelAdministrador(); carregarRelatorios(); } : carregarRelatorios,
    clientes:       carregarClientes,
    funcionarios:   carregarFuncionarios,
    fornecedores:   carregarFornecedores,
    cardapio:       carregarProdutos,
    pedidos:        carregarPedidos,
    cancelamentos:  carregarCancelamentos,
    pagamentos:     carregarPagamentos,
    mesas:          () => { carregarMesas(); carregarPedidosProntos(); },
    cozinha:        carregarCozinha,
    'rel-vendas':      () => { preencherDatasRelatorio('rel-vendas', 30);    const r = getRelDateRange('rel-vendas');      carregarRelVendas(r.inicio, r.fim); },
    'rel-financeiro':  () => { preencherDatasRelatorio('rel-financeiro', 30); const r = getRelDateRange('rel-financeiro');  carregarRelFinanceiro(r.inicio, r.fim); },
    'rel-cardapio':    () => { preencherDatasRelatorio('rel-cardapio', 30);   const r = getRelDateRange('rel-cardapio');    carregarRelCardapio(r.inicio, r.fim); },
    'rel-bcg':         () => { preencherDatasRelatorio('rel-bcg', 30);        const r = getRelDateRange('rel-bcg');         carregarRelBcg(r.inicio, r.fim); },
    'rel-operacional': () => { preencherDatasRelatorio('rel-operacional', 30); const r = getRelDateRange('rel-operacional'); carregarRelOperacional(r.inicio, r.fim); },
    'rel-avaliacoes':  () => { preencherDatasRelatorio('rel-avaliacoes', 30); const r = getRelDateRange('rel-avaliacoes'); carregarRelAvaliacoes(r.inicio, r.fim); },
    'config-usuarios': carregarUsuarios,
    'config-restaurante': carregarConfiguracaoRestaurante,
    insumos: carregarInsumos
  };
  if (sectionLoaders[sectionId]) sectionLoaders[sectionId]();

  currentAdminSection = sectionId;
  adminNavigationInitialized = true;
}
window.navigateTo = navigateTo;

function navigateBack() {
  const activeModal = document.querySelector('.modal.active');
  if (activeModal) {
    closeModal(activeModal.id);
    return;
  }

  const previousSection = adminNavigationHistory.pop() || 'home';
  navigateTo(previousSection, { addToHistory: false });
}
window.navigateBack = navigateBack;

function openDashboardCard(sectionId, filterValue = '') {
  const today = new Date();
  const date = document.getElementById('dashboard')?.dataset.date
    || `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const section = document.getElementById(sectionId);
  if (!section) return;

  if (sectionId === 'rel-vendas') {
    section.querySelectorAll('input[type="date"]').forEach(input => { input.value = date; });
  } else if (sectionId === 'pedidos') {
    section.querySelector('[data-table-filter]').value = filterValue;
    section.querySelector('[data-table-date]').value = date;
  } else if (sectionId === 'mesas') {
    document.getElementById('tableSearch').value = '';
    document.getElementById('tableFilter').value = filterValue;
  } else if (sectionId === 'cozinha') {
    document.getElementById('filtroCozinha').value = filterValue;
    document.getElementById('filtroCozinhaData').value = date;
  } else if (sectionId === 'insumos') {
    section.querySelector('[data-table-filter]').value = filterValue;
  }

  navigateTo(sectionId);
  document.querySelector('.main-content')?.scrollTo({ top: 0 });
  window.scrollTo({ top: 0 });
  const heading = section.querySelector('h1');
  heading?.setAttribute('tabindex', '-1');
  heading?.focus({ preventScroll: true });
}
window.openDashboardCard = openDashboardCard;

const ADMIN_HOME_ROUTES = [
  { id: 'dashboard', labels: ['dashboard', 'painel', 'indicadores', 'controle'] },
  { id: 'clientes', labels: ['clientes', 'cliente', 'cadastro de clientes'] },
  { id: 'fornecedores', labels: ['fornecedores', 'fornecedor'] },
  { id: 'funcionarios', labels: ['funcionarios', 'funcionários', 'funcionario', 'funcionário', 'colaboradores'] },
  { id: 'cardapio', labels: ['cardapio', 'cardápio', 'menu', 'itens', 'produtos'] },
  { id: 'pedidos', labels: ['pedidos', 'pedido', 'vendas'] },
  { id: 'cancelamentos', labels: ['cancelamentos', 'cancelado', 'cancelados', 'cancelamento'] },
  { id: 'mesas', labels: ['mesas', 'mesa', 'salao', 'salão'] },
  { id: 'cozinha', labels: ['cozinha', 'preparo'] },
  { id: 'rel-vendas', labels: ['relatorio de vendas', 'relatório de vendas', 'vendas'] },
  { id: 'rel-financeiro', labels: ['relatorio financeiro', 'relatório financeiro', 'financeiro'] },
  { id: 'rel-cardapio', labels: ['desempenho do cardapio', 'desempenho do cardápio', 'relatorio cardapio', 'relatório cardápio'] },
  { id: 'rel-bcg', labels: ['matriz bcg', 'bcg', 'classificacao de produtos', 'classificação de produtos'] },
  { id: 'rel-operacional', labels: ['relatorio operacional', 'relatório operacional', 'operacional'] },
  { id: 'rel-avaliacoes', labels: ['avaliacoes', 'avaliações', 'relatorio de avaliacoes', 'relatório de avaliações', 'feedback dos clientes'] },
  { id: 'config-restaurante', labels: ['restaurante', 'configuracao restaurante', 'configuração restaurante'] },
  { id: 'config-usuarios', labels: ['usuarios', 'usuários', 'permissoes', 'permissões'] },
  { id: 'config-integracao', labels: ['integracao', 'integração', 'integracoes', 'integrações'] },
  { id: 'config-notificacoes', labels: ['notificacoes', 'notificações', 'avisos'] }
];

function normalizeRouteSearch(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function findAdminRoute(value) {
  const term = normalizeRouteSearch(value);
  if (!term) return null;

  const routes = ADMIN_HOME_ROUTES.filter((route) => canAccessSection(route.id));
  return routes.find((route) =>
    route.labels.some((label) => normalizeRouteSearch(label) === term)
  ) || routes.find((route) =>
    route.labels.some((label) => normalizeRouteSearch(label).includes(term) || term.includes(normalizeRouteSearch(label)))
  ) || null;
}

function initAdminHomeSearch() {
  const form = document.getElementById('adminHomeSearchForm');
  const input = document.getElementById('adminHomeSearch');
  const hint = document.getElementById('adminHomeSearchHint');
  const globalForm = document.getElementById('adminGlobalSearchForm');
  const globalInput = document.getElementById('adminGlobalSearch');

  function clearHint() {
    if (!hint) return;
    hint.textContent = 'Digite o nome de uma tela e pressione Enter.';
    hint.classList.remove('is-error');
  }

  function submitSearch(event, sourceInput, shouldShowHint) {
    event.preventDefault();
    const route = findAdminRoute(sourceInput.value);
    if (!route) {
      if (shouldShowHint && hint) {
        hint.textContent = isAdminRole()
          ? 'Tela não encontrada. Tente Dashboard, Pedidos, Relatórios ou Usuários.'
          : 'Tela não encontrada. Tente Clientes, Cardápio, Mesas, Cozinha ou Dashboard.';
        hint.classList.add('is-error');
      }
      sourceInput.focus();
      return;
    }

    clearHint();
    sourceInput.value = '';
    navigateTo(route.id);
  }

  if (form && input) {
    form.addEventListener('submit', (event) => submitSearch(event, input, true));
    input.addEventListener('input', clearHint);
  }

  if (globalForm && globalInput) {
    globalForm.addEventListener('submit', (event) => submitSearch(event, globalInput, false));
  }
}

function initDashboardDisclosures() {
  document.querySelectorAll('#home .dashboard-insights').forEach((disclosure) => {
    disclosure.addEventListener('toggle', () => {
      if (!disclosure.open) return;

      window.requestAnimationFrame(() => {
        Object.entries(_charts).forEach(([id, chart]) => {
          if (disclosure.contains(document.getElementById(id))) chart.resize();
        });
      });
    });
  });
}

// =============================================
// MODAL MANAGEMENT
// =============================================

function setBodyScrollLock() {
  const hasActiveModal = document.querySelector('.modal.active');
  document.body.style.overflow = hasActiveModal ? 'hidden' : '';
}

function createModalIfMissing(modalId) {
  const modalTitles = {
    addClientModal: 'Novo Cliente',
    addFunctModal: 'Novo Funcionário',
    addSupplierModal: 'Novo Fornecedor',
    addDishModal: 'Novo Prato',
    tableModal: 'Nova Mesa',
    addUserModal: 'Novo Usuário'
  };

  const title = modalTitles[modalId];
  if (!title) return null;

  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.id = modalId;
  modal.innerHTML = `
    <div class="modal-content">
      <button type="button" class="modal-close" onclick="closeModal('${modalId}')">x</button>
      <div class="modal-header">${title}</div>
      <form>
        <div class="form-row">
          <div class="form-group">
            <label>Nome</label>
            <input type="text" name="name" placeholder="${title}" />
          </div>
        </div>
        <div class="form-actions">
          <button type="button" class="btn-secondary" onclick="closeModal('${modalId}')">Cancelar</button>
          <button type="submit" class="btn-primary">Cadastrar</button>
        </div>
      </form>
    </div>
  `;
  document.body.appendChild(modal);
  return modal;
}

window.openModal = function(modalId) {
  const modal = document.getElementById(modalId) || createModalIfMissing(modalId);
  if (modal) {
    modal.classList.add('active');
    modal.style.display = 'flex';
    modal.style.justifyContent = 'center';
    modal.style.alignItems = 'center';
    modal.setAttribute('aria-hidden', 'false');
    setBodyScrollLock();
  }
};

window.closeModal = function(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.remove('active');
    modal.style.display = 'none';
    modal.setAttribute('aria-hidden', 'true');
    setBodyScrollLock();
  }
};

window.openAddDishModal = () => window.openModal('addDishModal');
window.openAddUserModal = () => {
  const form = document.getElementById('addUserForm');
  if (form) {
    form.reset();
    resetUserFormMode(form);
  }
  carregarFuncionariosUsuario();
  window.openModal('addUserModal');
};

// =============================================
// FORM VALIDATION AND INPUT MASKS
// =============================================

function onlyDigits(value) {
  return (value || '').replace(/\D/g, '');
}

function formatCpf(value) {
  return onlyDigits(value)
    .slice(0, 11)
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
}

function formatCnpj(value) {
  return onlyDigits(value)
    .slice(0, 14)
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d{1,2})$/, '$1-$2');
}

function formatPhone(value) {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 10) {
    return digits
      .replace(/(\d{2})(\d)/, '($1) $2')
      .replace(/(\d{4})(\d{1,4})$/, '$1-$2');
  }

  return digits
    .replace(/(\d{2})(\d)/, '($1) $2')
    .replace(/(\d{5})(\d{1,4})$/, '$1-$2');
}

function formatCep(value) {
  return onlyDigits(value).slice(0, 8).replace(/(\d{5})(\d{1,3})$/, '$1-$2');
}

// Mascara de moeda BRL (estilo ATM): digitar "800000" -> "R$ 8.000,00"
function formatCurrencyInput(value) {
  const digits = onlyDigits(value).slice(0, 13);
  if (!digits) return '';
  const padded = digits.padStart(3, '0');
  const intPart = padded.slice(0, -2).replace(/^0+/, '') || '0';
  const decPart = padded.slice(-2);
  const withDots = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `R$ ${withDots},${decPart}`;
}

// Converte "R$ 8.000,00" -> 8000.00 (float para enviar a API)
function parseCurrencyValue(value) {
  const digits = onlyDigits(value);
  if (!digits) return null;
  return Number(digits) / 100;
}

// Converte float da API -> string de digitos para formatCurrencyInput
function floatToInputDigits(value) {
  const num = Number(value) || 0;
  return String(Math.round(num * 100));
}

function isRepeatedDigits(digits) {
  return /^(\d)\1+$/.test(digits);
}

function isValidCpf(value) {
  const cpf = onlyDigits(value);
  if (cpf.length !== 11 || isRepeatedDigits(cpf)) return false;

  const calcDigit = (base) => {
    let sum = 0;
    for (let i = 0; i < base.length; i += 1) {
      sum += Number(base[i]) * (base.length + 1 - i);
    }
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };

  return calcDigit(cpf.slice(0, 9)) === Number(cpf[9])
    && calcDigit(cpf.slice(0, 10)) === Number(cpf[10]);
}

function isValidCnpj(value) {
  const cnpj = onlyDigits(value);
  if (cnpj.length !== 14 || isRepeatedDigits(cnpj)) return false;

  const calcDigit = (base, weights) => {
    const sum = base.split('').reduce((total, digit, index) => total + Number(digit) * weights[index], 0);
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };

  const firstWeights = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const secondWeights = [6, ...firstWeights];
  return calcDigit(cnpj.slice(0, 12), firstWeights) === Number(cnpj[12])
    && calcDigit(cnpj.slice(0, 13), secondWeights) === Number(cnpj[13]);
}

function setFieldValue(form, name, value) {
  const field = form.querySelector(`[name="${name}"]`);
  if (!field || value == null || value === '') return;

  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}

function fillAddressFromCep(form, endereco) {
  setFieldValue(form, 'address', endereco.logradouro);
  setFieldValue(form, 'complemento', endereco.complemento);
  setFieldValue(form, 'bairro', endereco.bairro);
  setFieldValue(form, 'cidade', endereco.localidade);
  setFieldValue(form, 'uf', endereco.uf);
}

function configureCepAutocomplete(form) {
  if (!form) return;

  form.querySelectorAll('[name="cep"]').forEach((field) => {
    if (field.dataset.cepAutocompleteConfigured === 'true') return;
    field.dataset.cepAutocompleteConfigured = 'true';

    let lastCep = '';

    async function buscarCep() {
      const cep = onlyDigits(field.value);

      field.setCustomValidity('');
      if (cep.length === 0) return;
      if (cep.length !== 8) {
        field.setCustomValidity('Digite um CEP com 8 digitos.');
        return;
      }
      if (cep === lastCep) return;

      lastCep = cep;
      field.disabled = true;

      try {
        const endereco = await buscarEnderecoPorCep(cep);
        fillAddressFromCep(form, endereco);
      } catch (error) {
        lastCep = '';
        field.setCustomValidity(error.message || 'CEP nao encontrado.');
        field.reportValidity();
      } finally {
        field.disabled = false;
      }
    }

    field.addEventListener('blur', buscarCep);
    field.addEventListener('input', () => {
      field.setCustomValidity('');
      if (onlyDigits(field.value).length === 8) buscarCep();
    });
  });
}

function fieldLabel(field) {
  const label = field.closest('.form-group')?.querySelector('label');
  return (label?.textContent || field.name || field.placeholder || '').trim();
}

function configureField(field) {
  if (field.dataset.validationConfigured === 'true') return;
  field.dataset.validationConfigured = 'true';

  const type = (field.getAttribute('type') || field.tagName).toLowerCase();
  const label = fieldLabel(field).toLowerCase();
  const placeholder = (field.getAttribute('placeholder') || '').toLowerCase();
  const key = `${label} ${placeholder} ${field.name || ''}`;
  const isOptional = field.dataset.optional === 'true';

  if (isOptional) {
    field.required = false;
  }

  if (!isOptional && !['button', 'submit', 'reset', 'checkbox', 'radio', 'hidden'].includes(type)) {
    field.required = true;
  }

  if (field.dataset.mask === 'none') {
    // Campo livre: sem mascara automatica (ex.: chave PIX aceita CPF, CNPJ, email ou chave aleatoria)
  } else if (key.includes('cpf')) {
    field.classList.add('masked-input');
    field.inputMode = 'numeric';
    field.maxLength = 14;
    field.pattern = '\\d{3}\\.\\d{3}\\.\\d{3}-\\d{2}';
    field.title = 'Digite um CPF no formato 000.000.000-00';
    field.addEventListener('input', () => { field.value = formatCpf(field.value); });
  } else if (key.includes('cnpj')) {
    field.classList.add('masked-input');
    field.inputMode = 'numeric';
    field.maxLength = 18;
    field.pattern = '\\d{2}\\.\\d{3}\\.\\d{3}/\\d{4}-\\d{2}';
    field.title = 'Digite um CNPJ no formato 00.000.000/0000-00';
    field.addEventListener('input', () => { field.value = formatCnpj(field.value); });
  } else if (key.includes('telefone') || type === 'tel') {
    field.classList.add('masked-input');
    field.inputMode = 'tel';
    field.maxLength = 15;
    field.pattern = '\\(\\d{2}\\) \\d{4,5}-\\d{4}';
    field.title = 'Digite um telefone no formato (11) 99999-9999';
    field.addEventListener('input', () => { field.value = formatPhone(field.value); });
  } else if (key.includes('cep')) {
    field.classList.add('masked-input');
    field.inputMode = 'numeric';
    field.maxLength = 9;
    field.pattern = '\\d{5}-\\d{3}';
    field.title = 'Digite um CEP no formato 00000-000';
    field.addEventListener('input', () => { field.value = formatCep(field.value); });
  } else if (key.includes('salário') || key.includes('salario') || key.includes('salary') ||
             key.includes('preço') || key.includes('preco') || key.includes('price') ||
             (field.name === 'salary' || field.name === 'price' || field.name === 'unitCost')) {
    field.classList.add('masked-input');
    field.inputMode = 'numeric';
    field.addEventListener('input', () => {
      const pos = field.selectionStart;
      const prevLen = field.value.length;
      field.value = formatCurrencyInput(field.value) || '';
      const newLen = field.value.length;
      field.setSelectionRange(pos + (newLen - prevLen), pos + (newLen - prevLen));
    });
    field.addEventListener('focus', () => {
      if (field.value === '' || field.value === 'R$ 0,00') field.value = '';
    });
    field.addEventListener('blur', () => {
      if (!field.value.trim()) field.value = '';
    });
  } else if (type === 'number') {
    field.min = field.min || '0';
    field.step = field.step || '1';
  } else if (type === 'email') {
    field.autocomplete = field.autocomplete || 'email';
  }
}

function validateFields(container) {
  container.querySelectorAll('input, select, textarea').forEach(configureField);

  const cpfOrCnpjFields = container.querySelectorAll('input[pattern]');
  cpfOrCnpjFields.forEach(field => {
    field.setCustomValidity('');
    if (field.value && !new RegExp(`^${field.pattern}$`).test(field.value)) {
      field.setCustomValidity(field.title || 'Preencha o campo no formato correto.');
    }
  });
}

function validateForm(form) {
  validateFields(form);

  if (!form.checkValidity()) {
    form.reportValidity();
    return false;
  }

  return true;
}

function validateContainer(container) {
  validateFields(container);
  const invalidField = container.querySelector('input:invalid, select:invalid, textarea:invalid');

  if (invalidField) {
    invalidField.reportValidity();
    return false;
  }

  return true;
}

function generateClientCode() {
  const storageKey = 'dataplate:lastClientCode';
  const storedCode = Number(localStorage.getItem(storageKey)) || 0;
  const tableCount = document.querySelectorAll('#clientes .data-table tbody tr').length;
  const nextCode = Math.max(storedCode, tableCount) + 1;
  localStorage.setItem(storageKey, String(nextCode));
  return String(nextCode).padStart(3, '0');
}

function generateSupplierCode() {
  const storageKey = 'dataplate:lastSupplierCode';
  const storedCode = Number(localStorage.getItem(storageKey)) || 0;
  const tableCount = document.querySelectorAll('#fornecedores .data-table tbody tr').length;
  const nextCode = Math.max(storedCode, tableCount) + 1;
  localStorage.setItem(storageKey, String(nextCode));
  return String(nextCode).padStart(3, '0');
}

function generateEmployeeCode() {
  const storageKey = 'dataplate:lastEmployeeCode';
  const storedCode = Number(localStorage.getItem(storageKey)) || 0;
  const tableCount = document.querySelectorAll('#funcionarios .data-table tbody tr').length;
  const nextCode = Math.max(storedCode, tableCount) + 1;
  localStorage.setItem(storageKey, String(nextCode));
  return String(nextCode).padStart(3, '0');
}

function displayCode(record, prefix) {
  if (record.codigo) return record.codigo;
  if (!record.id) return '-';
  return `${prefix}-${String(record.id).padStart(3, '0')}`;
}

function resetConfiguredField(field) {
  field.dataset.validationConfigured = 'false';
  field.classList.remove('masked-input');
  field.removeAttribute('pattern');
  field.removeAttribute('title');
  field.value = '';
  configureField(field);
}

function configureClientPersonType(form) {
  if (!form) return;

  const typeSelect = form.querySelector('[name="tipoPessoa"]');
  const nameLabel = form.querySelector('[data-client-name-label]');
  const documentLabel = form.querySelector('[data-client-document-label]');
  const nameInput = form.querySelector('[name="name"]');
  const documentInput = form.querySelector('[name="cpf"], [name="cnpj"]');
  if (!typeSelect || !nameLabel || !documentLabel || !nameInput || !documentInput) return;

  const isJuridica = typeSelect.value === 'juridica';
  nameLabel.textContent = isJuridica ? 'Razão Social' : 'Nome';
  nameInput.placeholder = isJuridica ? 'Razão Social' : 'Nome completo';
  nameInput.autocomplete = isJuridica ? 'organization' : 'name';
  documentLabel.textContent = isJuridica ? 'CNPJ' : 'CPF';
  documentInput.name = isJuridica ? 'cnpj' : 'cpf';
  documentInput.placeholder = isJuridica ? '00.000.000/0000-00' : '000.000.000-00';
  documentInput.maxLength = isJuridica ? 18 : 14;
  resetConfiguredField(documentInput);
}

function initClientForm() {
  const form = document.getElementById('addClientForm');
  if (!form) return;

  const typeSelect = form.querySelector('[name="tipoPessoa"]');
  configureClientPersonType(form);
  configureCepAutocomplete(form);
  typeSelect?.addEventListener('change', () => configureClientPersonType(form));
}

function initCepAutocomplete() {
  document.querySelectorAll('form').forEach(configureCepAutocomplete);
}

function setModalMode(form, modalId, editing) {
  const modal = document.getElementById(modalId);
  const header = modal?.querySelector('.modal-header');
  const submit = form?.querySelector('button[type="submit"]');
  const titles = {
    addClientModal: editing ? 'Editar Cliente' : 'Novo Cliente',
    addFunctModal: editing ? 'Editar Funcionário' : 'Novo Funcionário',
    addSupplierModal: editing ? 'Editar Fornecedor' : 'Novo Fornecedor',
    addDishModal: editing ? 'Editar Item' : 'Novo Item'
  };
  if (header && titles[modalId]) header.textContent = titles[modalId];
  if (submit) submit.textContent = editing ? 'Atualizar' : 'Cadastrar';
}

function resetCrudForm(form, modalId) {
  if (!form) return;
  form.reset();
  const idField = form.querySelector('[name="id"]');
  if (idField) idField.value = '';
  setModalMode(form, modalId, false);
}

function splitPhone(value) {
  const parts = String(value || '').split('/').map(part => part.trim()).filter(Boolean);
  return { phone: parts[0] || '', phone2: parts[1] || '' };
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      resolve(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Nao foi possivel ler a imagem.'));
    reader.readAsDataURL(file);
  });
}

// -- Cloudinary (upload unsigned de imagens) --------------------------
const CLOUDINARY_CLOUD_NAME = 'dufufat0a';
const CLOUDINARY_UPLOAD_PRESET = 'fotospadrao';

// Sobe a imagem para o Cloudinary e devolve a secure_url.
// Retorna null se nenhum arquivo for fornecido.
async function uploadImagemCloudinary(file) {
  if (!file || !(file instanceof File) || file.size === 0) return null;

  const form = new FormData();
  form.append('file', file);
  form.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
  form.append('folder', 'produtos');

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${CLOUDINARY_CLOUD_NAME}/image/upload`,
    { method: 'POST', body: form }
  );

  if (!response.ok) {
    let detalhe = '';
    try { detalhe = (await response.json())?.error?.message || ''; } catch (_) {}
    throw new Error(detalhe || 'Falha ao enviar a imagem para o Cloudinary.');
  }

  const data = await response.json();
  return data.secure_url;
}

// Categorias carregadas do backend (fonte unica da verdade)
window.__categorias = window.__categorias || [];
let __categoriasPromise = null;

async function carregarCategorias(forcar = false) {
  if (!forcar && __categoriasPromise) return __categoriasPromise;
  __categoriasPromise = (async () => {
    try {
      const cats = await getJson('/categorias');
      window.__categorias = Array.isArray(cats) ? cats : [];
    } catch (e) {
      console.error('Erro ao carregar categorias:', e);
      window.__categorias = [];
    }
    preencherSelectCategorias();
    return window.__categorias;
  })();
  return __categoriasPromise;
}

function preencherSelectCategorias() {
  const select = document.querySelector('#addDishForm [name="category"]');
  if (!select) return;
  const atual = select.value;
  select.innerHTML = (window.__categorias || [])
    .map(c => `<option value="${c.id}">${escapeHtml(c.nome)}</option>`)
    .join('');
  if (atual && Array.from(select.options).some(o => o.value === atual)) {
    select.value = atual;
  }
}

function getCategoryLabel(idCategoria) {
  const cat = (window.__categorias || []).find(c => Number(c.id) === Number(idCategoria));
  if (cat) return cat.nome;
  return idCategoria != null ? `#${idCategoria}` : '-';
}

// Close modal when clicking outside
document.addEventListener('click', (e) => {
  const modalTrigger = e.target.closest('[data-open-modal]');
  if (modalTrigger) {
    e.preventDefault();
    const modalId = modalTrigger.getAttribute('data-open-modal');
    const modal = document.getElementById(modalId);
    const form = modal?.querySelector('form');
    resetCrudForm(form, modalId);
    if (modalId === 'addClientModal') configureClientPersonType(form);
    if (modalId === 'addUserModal') resetUserFormMode(form);
    if (modalId === 'addUserModal') carregarFuncionariosUsuario();
    if (modalId === 'addInsumoModal') carregarFornecedoresInsumo();
    if (modalId === 'addDishModal') {
      window.__produtoAtivoId = null;
      const secFT = document.getElementById('fichaTecnicaSection');
      if (secFT) secFT.style.display = 'none';
      const formFT = document.getElementById('fichaTecnicaForm');
      if (formFT) formFT.style.display = 'none';
    }
    window.openModal(modalTrigger.getAttribute('data-open-modal'));
    return;
  }

  if (e.target.classList.contains('modal')) {
    window.closeModal(e.target.id);
  }
});

// Close modal with Escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal.active').forEach(modal => {
      modal.classList.remove('active');
      modal.setAttribute('aria-hidden', 'true');
    });
    setBodyScrollLock();
  }
});

// =============================================
// MODAL FORM SUBMISSIONS
// =============================================

// Add Client Modal
document.getElementById('addClientForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!validateForm(e.target)) return;
  const id = e.target.querySelector('[name="id"]')?.value;
  const codeInput = e.target.querySelector('[name="codigo"]');
  const fd = new FormData(e.target);
  const telefones = [fd.get('phone'), fd.get('phone2')].filter(Boolean).join(' / ');
  const documento = fd.get('cpf') || fd.get('cnpj');
  const endereco = [
    fd.get('address'),
    fd.get('num') && `Nº ${fd.get('num')}`,
    fd.get('complemento'),
    fd.get('bairro') && `Bairro ${fd.get('bairro')}`,
    [fd.get('cidade'), fd.get('uf')].filter(Boolean).join(' - '),
    fd.get('cep') && `CEP ${fd.get('cep')}`
  ]
    .filter(Boolean)
    .join(', ');
  const payload = { codigo: codeInput?.value || null, nome: fd.get('name'), cpf: documento, email: fd.get('email'), telefone: telefones, endereco };
  const request = id ? putJson(`/clientes/${id}`, payload) : postJson('/clientes', payload);
  request
    .then((cliente) => {
      closeModal('addClientModal');
      resetCrudForm(e.target, 'addClientModal');
      configureClientPersonType(e.target);
      carregarClientes();
      showSuccessModal(
        id ? 'Cliente atualizado!' : 'Cliente cadastrado!',
        id ? `Os dados de <strong>${cliente.nome}</strong> foram salvos com sucesso.`
           : `<strong>${cliente.nome}</strong> foi adicionado à lista de clientes.`
      );
    })
    .catch((err) => mostrarErroCpf(e.target, err.message || 'Erro ao salvar cliente.'));
});

// Add Employee Modal
document.getElementById('addFunctForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!validateForm(e.target)) return;
  const id = e.target.querySelector('[name="id"]')?.value;
  const codeInput = e.target.querySelector('[name="codigo"]');
  const fd = new FormData(e.target);
  const payload = { codigo: codeInput?.value || null, nome: fd.get('name'), cpf: fd.get('cpf'), telefone: fd.get('phone'), cargo: fd.get('role'), salario: parseCurrencyValue(fd.get('salary')) };
  const request = id ? putJson(`/funcionarios/${id}`, payload) : postJson('/funcionarios', payload);
  request
    .then((func) => {
      closeModal('addFunctModal');
      resetCrudForm(e.target, 'addFunctModal');
      carregarFuncionarios();
      showSuccessModal(
        id ? 'Funcionário atualizado!' : 'Funcionário cadastrado!',
        id ? `Os dados de <strong>${func.nome}</strong> foram salvos com sucesso.`
           : `<strong>${func.nome}</strong> foi adicionado à equipe.`
      );
    })
    .catch((err) => mostrarErroCpf(e.target, err.message || 'Erro ao salvar funcionário.'));
});

// Add Supplier Modal
document.getElementById('addSupplierForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!validateForm(e.target)) return;
  const id = e.target.querySelector('[name="id"]')?.value;
  const codeInput = e.target.querySelector('[name="codigo"]');
  const fd = new FormData(e.target);
  const telefones = [fd.get('phone'), fd.get('phone2')].filter(Boolean).join(' / ');
  const payload = {
    codigo: codeInput?.value || null, razaoSocial: fd.get('company'), cnpj: fd.get('cnpj'), especialidade: fd.get('specialty'),
    telefone: telefones, email: fd.get('email'), cep: fd.get('cep'), endereco: fd.get('address'), complemento: fd.get('complemento'),
    bairro: fd.get('bairro'), cidade: fd.get('cidade'), uf: fd.get('uf')
  };
  const request = id ? putJson(`/fornecedores/${id}`, payload) : postJson('/fornecedores', payload);
  request
    .then((forn) => {
      closeModal('addSupplierModal');
      resetCrudForm(e.target, 'addSupplierModal');
      carregarFornecedores();
      showSuccessModal(
        id ? 'Fornecedor atualizado!' : 'Fornecedor cadastrado!',
        id ? `Os dados de <strong>${forn.razaoSocial}</strong> foram salvos com sucesso.`
           : `<strong>${forn.razaoSocial}</strong> foi adicionado à lista de fornecedores.`
      );
    })
    .catch((err) => showToast(err.message || 'Erro ao salvar fornecedor.'));
});

// Add Dish Modal - criar categoria (persiste no banco)
document.querySelector('.category-create-button')?.addEventListener('click', async () => {
  const form = document.getElementById('addDishForm');
  const categoryInput = form?.querySelector('[name="newCategory"]');
  const categorySelect = form?.querySelector('[name="category"]');
  const categoryName = categoryInput?.value.trim();

  if (!categoryName || !categorySelect) return;

  try {
    const nova = await postJson('/categorias', { nome: categoryName });
    await carregarCategorias(true);
    categorySelect.value = String(nova.id);
    categoryInput.value = '';
    showToast('Categoria criada!', 'success');
  } catch (err) {
    showToast(err.message || 'Erro ao criar categoria.');
  }
});

document.querySelector('.category-remove-button')?.addEventListener('click', async () => {
  const form = document.getElementById('addDishForm');
  const categorySelect = form?.querySelector('[name="category"]');
  const selectedOption = categorySelect?.selectedOptions[0];

  if (!categorySelect || !selectedOption) return;

  const categoryName = selectedOption.textContent.trim();
  const categoryId = selectedOption.value;
  const ok = await showConfirmModal('Remover categoria?', `Deseja remover a categoria <strong>${categoryName}</strong>?`);
  if (!ok) return;

  try {
    await deleteJson(`/categorias/${categoryId}`);
    await carregarCategorias(true);
    showToast('Categoria removida.', 'success');
  } catch (err) {
    showToast(err.message || 'Não foi possível remover. Pode haver produtos usando essa categoria.');
  }
});

// Carrega categorias do backend ao iniciar o painel
carregarCategorias();

const dishForm = document.getElementById('addDishForm');
const dishCostInput = dishForm?.querySelector('[name="unitCost"]');
const dishMarginInput = dishForm?.querySelector('[name="targetMargin"]');
const dishSellingPriceInput = dishForm?.querySelector('[name="price"]');

function atualizarPrecoVendaProduto() {
  if (!dishCostInput || !dishMarginInput || !dishSellingPriceInput) return null;
  const custo = parseCurrencyValue(dishCostInput.value);
  const margemRaw = dishMarginInput.value.trim().replace(',', '.');
  const margem = margemRaw === '' ? null : Number(margemRaw);
  if (custo == null) return null;
  if (margem == null) {
    const precoAtual = parseCurrencyValue(dishSellingPriceInput.value);
    if (custo <= 0 || precoAtual == null) return null;
    const margemCalculada = Math.round(((precoAtual - custo) / custo) * 10000) / 100;
    if (margemCalculada >= 0 && margemCalculada < 100) {
      dishMarginInput.value = margemCalculada.toFixed(2);
      return precoAtual;
    }
    return null;
  }
  if (!Number.isFinite(margem) || margem < 0 || margem >= 100) {
    return null;
  }
  const precoVenda = Math.round((custo * (1 + margem / 100)) * 100) / 100;
  dishSellingPriceInput.value = formatCurrencyInput(floatToInputDigits(precoVenda));
  return precoVenda;
}

dishCostInput?.addEventListener('input', () => {
  if (dishMarginInput?.value.trim()) atualizarPrecoVendaProduto();
});
dishCostInput?.addEventListener('change', atualizarPrecoVendaProduto);
dishMarginInput?.addEventListener('input', atualizarPrecoVendaProduto);
dishSellingPriceInput?.addEventListener('change', () => {
  if (!dishMarginInput?.value.trim()) atualizarPrecoVendaProduto();
});

document.getElementById('addDishForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!validateForm(e.target)) return;
  const formData = new FormData(e.target);
  const id = e.target.querySelector('[name="id"]')?.value;
  const previous = id ? (window.__produtos || []).find((item) => String(item.id) === String(id)) : null;
  let imagem = previous?.imagem || null;

  try {
    const imageUrl = await uploadImagemCloudinary(formData.get('image'));
    if (imageUrl) imagem = imageUrl;
  } catch (error) {
    showToast(error.message || 'Erro ao enviar imagem.');
    return;
  }

  const produto = {
    codigo: formData.get('codigo') || null,
    nome: formData.get('name'),
    idCategoria: Number(formData.get('category')),
    preco: parseCurrencyValue(formData.get('price')),
    ...(id && parseCurrencyValue(formData.get('unitCost')) == null
      ? {}
      : { custoUnitario: parseCurrencyValue(formData.get('unitCost')) }),
    ...(id && String(formData.get('targetMargin') || '').trim() === ''
      ? {}
      : { margemDesejada: String(formData.get('targetMargin') || '').trim() === '' ? null : Number(String(formData.get('targetMargin')).replace(',', '.')) }),
    descricao: formData.get('description'),
    imagem,
    tempoPreparo: Number(formData.get('prepTime')) || null,
    ativo: formData.get('available') === 'on',
    destaque: formData.get('featured') === 'on'
  };

  try {
    const produtoSalvo = id
      ? await putJson(`/produtos/${id}`, produto)
      : await postJson('/produtos', produto);
    await carregarProdutos();
    closeModal('addDishModal');
    resetCrudForm(e.target, 'addDishModal');
    showSuccessModal(
      id ? 'Prato atualizado!' : 'Prato cadastrado!',
      id ? `<strong>${produtoSalvo.nome}</strong> foi atualizado no cardápio.`
         : `<strong>${produtoSalvo.nome}</strong> foi adicionado ao cardápio com sucesso.`
    );
  } catch (error) {
    console.error('Erro ao salvar prato:', error);
    const msg = error.message || '';
    // Mensagem amigavel quando a categoria (FK) nao existe no banco
    if (msg.includes('categoria') || msg.includes('id_categoria') || msg.includes('violates foreign key') || msg.includes('constraint')) {
      showToast('Categoria nao encontrada no banco. Verifique se o schema local foi carregado corretamente.', 'error');
    } else {
      showToast(msg || 'Erro ao salvar prato.');
    }
  }
});

// Add User Modal: o submit (criar e editar) fica em initUserForm(), na secao CONFIG USUARIOS.

// -- PAGAMENTOS -------------------------------------------------------
const PGTO_ICONS = {
  PIX:      'PIX',
  CREDITO:  'Cartao Credito',
  DEBITO:   'Cartao Debito',
  DINHEIRO: 'Dinheiro'
};

function extrairMetodoPagamento(observacoes) {
  const obs = (observacoes || '').toUpperCase();
  if (obs.includes('PAGAMENTO: PIX'))      return 'PIX';
  if (obs.includes('PAGAMENTO: CREDITO'))  return 'CREDITO';
  if (obs.includes('PAGAMENTO: DEBITO'))   return 'DEBITO';
  if (obs.includes('PAGAMENTO: DINHEIRO')) return 'DINHEIRO';
  return '';
}

function pgtoDataPadrao() {
  const hoje = new Date();
  const inicio = new Date(hoje);
  inicio.setDate(inicio.getDate() - 30);
  const fmt = d => d.toISOString().slice(0, 10);
  return { inicio: fmt(inicio), fim: fmt(hoje) };
}

async function carregarPagamentos() {
  const ini = document.getElementById('pgtoDataInicio');
  const fim = document.getElementById('pgtoDataFim');
  if (!ini.value || !fim.value) {
    const def = pgtoDataPadrao();
    ini.value = def.inicio;
    fim.value = def.fim;
  }

  carregarTurnosCaixa();

  const tbody = document.getElementById('pgtoTabelaBody');
  if (tbody) tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:24px">Carregando...</td></tr>';

  try {
    const data = await getJson('/pedidos?page=0&size=200');
    const todos = Array.isArray(data) ? data : (data?.content || []);

    const iniDate = new Date(ini.value + 'T00:00:00');
    const fimDate = new Date(fim.value + 'T23:59:59');

    const transacoes = todos.filter(p => {
      if (p.status !== 'ENTREGUE') return false;
      const d = new Date(p.dataHora);
      return d >= iniDate && d <= fimDate;
    }).sort((a, b) => new Date(b.dataHora) - new Date(a.dataHora));

    // Totais por metodo
    const totais = { PIX: 0, CREDITO: 0, DEBITO: 0, DINHEIRO: 0, outros: 0 };
    const qtds   = { PIX: 0, CREDITO: 0, DEBITO: 0, DINHEIRO: 0 };

    transacoes.forEach(p => {
      const metodo = extrairMetodoPagamento(p.observacoes);
      const val = Number(p.valorTotal || 0);
      if (metodo && totais[metodo] !== undefined) {
        totais[metodo] += val;
        qtds[metodo]++;
      } else {
        totais.outros += val;
      }
    });

    const totalGeral = Object.values(totais).reduce((s, v) => s + v, 0);

    const fmt = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',');
    const setEl = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };

    setEl('pgtoTotalPix',     fmt(totais.PIX));
    setEl('pgtoTotalCredito', fmt(totais.CREDITO));
    setEl('pgtoTotalDebito',  fmt(totais.DEBITO));
    setEl('pgtoTotalDinheiro',fmt(totais.DINHEIRO));
    setEl('pgtoTotalGeral',   fmt(totalGeral));
    setEl('pgtoQtdPix',      `${qtds.PIX} venda(s)`);
    setEl('pgtoQtdCredito',  `${qtds.CREDITO} venda(s)`);
    setEl('pgtoQtdDebito',   `${qtds.DEBITO} venda(s)`);
    setEl('pgtoQtdDinheiro', `${qtds.DINHEIRO} venda(s)`);
    setEl('pgtoQtdTotal',    `${transacoes.length} transacao(oes)`);

    if (!tbody) return;
    if (!transacoes.length) {
      tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:24px">Nenhuma transacao encontrada.</td></tr>';
      return;
    }

    tbody.innerHTML = transacoes.map(p => {
      const metodo = extrairMetodoPagamento(p.observacoes);
      const origem = p.numeroMesa ? `Mesa ${p.numeroMesa}` : 'Balcao';
      const hora   = new Date(p.dataHora).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const data   = new Date(p.dataHora).toLocaleDateString('pt-BR');
      const itens  = (p.itens || []).slice(0, 2).map(i => `${i.quantidade}x ${escapeHtml(i.nomeProduto)}`).join(', ');
      const extra  = (p.itens?.length || 0) > 2 ? ` +${p.itens.length - 2}` : '';
      const pgtoLabel = PGTO_ICONS[metodo] || '<span style="color:#94a3b8">Nao registrado</span>';

      return `<tr>
        <td><strong>#${p.id}</strong></td>
        <td style="white-space:nowrap">${data} ${hora}</td>
        <td>${origem}</td>
        <td style="font-size:12px;color:#64748b">${itens}${extra}</td>
        <td><strong>${pgtoLabel}</strong></td>
        <td><strong style="color:#16a34a">${fmt(p.valorTotal)}</strong></td>
      </tr>`;
    }).join('');

    // Guarda para exportar
    window._pgtoTransacoes = transacoes;

  } catch (e) {
    if (tbody) tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#dc2626;padding:24px">Erro: ${escapeHtml(e.message)}</td></tr>`;
  }
}

window.carregarPagamentos = carregarPagamentos;

// Turnos de caixa (abertura e fechamento no PDV): o historico e so do Gerente.
async function carregarTurnosCaixa() {
  const tbody = document.getElementById('turnosCaixaBody');
  if (!tbody || !isGerenteRole()) return;
  const vazio = (msg, cor = '#94a3b8') => `<tr><td colspan="8" style="text-align:center;color:${cor};padding:24px">${msg}</td></tr>`;
  tbody.innerHTML = vazio('Carregando...');

  const quando = (iso) => {
    if (!iso) return '-';
    const d = new Date(iso);
    return `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
  };

  try {
    const turnos = await getJson('/caixa/turnos?limite=100');
    if (!turnos || !turnos.length) {
      tbody.innerHTML = vazio('Nenhum turno de caixa fechado ainda.');
      window._turnosCaixa = [];
      return;
    }
    window._turnosCaixa = turnos;
    tbody.innerHTML = turnos.map((t) => {
      const diferenca = Number(t.diferenca || 0);
      const cor = diferenca < 0 ? '#dc2626' : diferenca > 0 ? '#2563eb' : '#16a34a';
      const texto = diferenca < 0 ? `- ${formatCurrency(-diferenca)}` : diferenca > 0 ? `+ ${formatCurrency(diferenca)}` : formatCurrency(0);
      const responsavel = [t.abertoPor, t.fechadoPor].filter(Boolean)
        .filter((nome, i, lista) => lista.indexOf(nome) === i).join(' / ') || '-';
      return `<tr>
        <td style="white-space:nowrap">${quando(t.abertoEm)}</td>
        <td style="white-space:nowrap">${quando(t.fechadoEm)}</td>
        <td>${escapeHtml(responsavel)}</td>
        <td>${formatCurrency(t.valorInicial)}</td>
        <td><strong>${formatCurrency(t.totais?.totalVendas)}</strong><br><small style="color:#64748b">${Number(t.totais?.quantidadeVendas || 0)} venda(s)</small></td>
        <td>${formatCurrency(t.valorEsperadoDinheiro)}</td>
        <td>${formatCurrency(t.valorContado)}</td>
        <td><strong style="color:${cor}" title="${escapeHtml(t.observacao || '')}">${texto}</strong></td>
      </tr>`;
    }).join('');
  } catch (e) {
    tbody.innerHTML = vazio(`Erro: ${escapeHtml(e.message)}`, '#dc2626');
  }
}
window.carregarTurnosCaixa = carregarTurnosCaixa;

window.exportarPagamentosCSV = function() {
  const transacoes = window._pgtoTransacoes || [];
  if (!transacoes.length) { alert('Nenhuma transacao para exportar.'); return; }

  const header = 'ID,Data,Hora,Origem,Pagamento,Total\n';
  const rows = transacoes.map(p => {
    const d    = new Date(p.dataHora);
    const data = d.toLocaleDateString('pt-BR');
    const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const orig = p.numeroMesa ? `Mesa ${p.numeroMesa}` : 'Balcao';
    const pgto = extrairMetodoPagamento(p.observacoes) || 'Nao registrado';
    const val  = Number(p.valorTotal).toFixed(2).replace('.', ',');
    return `${p.id},"${data}","${hora}","${orig}","${pgto}","R$ ${val}"`;
  }).join('\n');

  const blob = new Blob(['\uFEFF' + header + rows], { type: 'text/csv;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = Object.assign(document.createElement('a'), { href: url, download: `pagamentos-${new Date().toISOString().slice(0,10)}.csv` });
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
};

// Table Control
const TABLES_STORAGE_KEY = 'dataplate:adminTables';
let selectedTableId = null;

const tableStatusMeta = {
  disponivel:            { label: 'Disponível',          badge: 'badge-active',  cardClass: 'status-disponivel' },
  reservada:             { label: 'Reservada',            badge: 'badge-warning', cardClass: 'status-reservada' },
  ocupada:               { label: 'Ocupada',              badge: 'badge-info',    cardClass: 'status-ocupada' },
  manutencao:            { label: 'Manutenção',           badge: 'badge-danger',  cardClass: 'status-manutencao' },
  aguardando_pagamento:  { label: 'Aguardando pagamento', badge: 'badge-pgto',    cardClass: 'status-aguardando' }
};

let admPedidosAtivos = [];

function apiStatusToUiStatus(status) {
  const value = String(status || 'livre').trim().toLowerCase();
  const aliases = {
    livre: 'disponivel',
    disponível: 'disponivel',
    reservado: 'reservada',
    ocupado: 'ocupada',
    manutenção: 'manutencao',
    aguardando_pagamento: 'aguardando_pagamento',
    'aguardando pagamento': 'aguardando_pagamento',
    'conta fechada': 'aguardando_pagamento'
  };
  return aliases[value] || value;
}

function uiStatusToApiStatus(status) {
  const value = String(status || '').toLowerCase();
  return value === 'disponivel' ? 'livre' : value;
}

function mesaApiToTable(mesa) {
  return {
    id: mesa.id,
    number: mesa.numero,
    seats: mesa.capacidade,
    area: mesa.localizacao || 'Salão principal',
    reference: mesa.localizacao || '',
    status: apiStatusToUiStatus(mesa.status),
    reservationName: mesa.reservaNome || '',
    reservationPhone: mesa.reservaTelefone || '',
    reservationDate: mesa.reservaDataHora ? String(mesa.reservaDataHora).slice(0, 16) : '',
    notes: mesa.observacoes || ''
  };
}

function tableToMesaPayload(table) {
  return {
    numero: table.number,
    capacidade: table.seats,
    status: uiStatusToApiStatus(table.status),
    localizacao: table.reference || table.area || null,
    reservaNome: table.reservationName || null,
    reservaTelefone: table.reservationPhone || null,
    reservaDataHora: table.reservationDate || null,
    observacoes: table.notes || null
  };
}

function toDateTimeLocal(date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function currentReservationBoundary() {
  const date = new Date();
  date.setSeconds(0, 0);
  return date;
}

function reservationMinDateTimeLocal() {
  return toDateTimeLocal(currentReservationBoundary());
}

function isReservationInPast(value) {
  if (!value) return false;
  const selectedDate = new Date(value);
  if (Number.isNaN(selectedDate.getTime())) return false;
  return selectedDate.getTime() < currentReservationBoundary().getTime();
}

function updateReservationDateConstraints(form = document.getElementById('tableForm')) {
  const dateField = form?.querySelector('[name="reservationDate"]');
  if (!dateField) return;

  const status = form?.querySelector('[name="status"]')?.value;
  dateField.min = reservationMinDateTimeLocal();
  dateField.setCustomValidity(status === 'reservada' && isReservationInPast(dateField.value)
    ? 'Selecione uma data e horário que ainda não passou.'
    : ''
  );
}

function nextReservationSlot() {
  const date = new Date();
  date.setHours(20, 0, 0, 0);
  if (date.getTime() <= Date.now()) date.setDate(date.getDate() + 1);
  return toDateTimeLocal(date);
}

function getTables() {
  try {
    const saved = JSON.parse(localStorage.getItem(TABLES_STORAGE_KEY) || 'null');
    if (Array.isArray(saved) && saved.length > 0) return saved;
  } catch (_) {}

  return [];
}

function saveTables(tables) {
  localStorage.setItem(TABLES_STORAGE_KEY, JSON.stringify(tables));
}

function escapeHtml(value) {
  const div = document.createElement('div');
  div.textContent = value == null ? '' : String(value);
  return div.innerHTML;
}

function formatReservationDate(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function getStatusMeta(status) {
  return tableStatusMeta[status] || tableStatusMeta.disponivel;
}

function buildStatusBadge(status) {
  const meta = getStatusMeta(status);
  return `<span class="badge table-status-badge ${meta.badge}"><span class="table-status-dot" aria-hidden="true"></span>${meta.label}</span>`;
}

function getFilteredTables(tables) {
  const search = document.getElementById('tableSearch')?.value.toLowerCase().trim() || '';
  const filterValue = document.getElementById('tableFilter')?.value || '';
  const [filterType, filterTarget] = filterValue.split(':');

  return tables.filter((table) => {
    const haystack = [
      table.number,
      table.seats,
      table.area,
      table.reference,
      table.status,
      table.reservationName,
      table.reservationPhone,
      table.notes
    ].join(' ').toLowerCase();

    const matchesSearch = !search || haystack.includes(search);
    const matchesFilter = !filterValue
      || (filterType === 'status' && table.status === filterTarget)
      || (filterType === 'area' && table.area === filterTarget);
    return matchesSearch && matchesFilter;
  });
}

function renderTableFilter(tables) {
  const select = document.getElementById('tableFilter');
  if (!select) return;

  const current = select.value || '';
  const areas = Array.from(new Set(tables.map((table) => table.area).filter(Boolean))).sort();
  const readableStatusOptions = [
    ['status:disponivel', 'Disponível'],
    ['status:reservada', 'Reservada'],
    ['status:ocupada', 'Ocupada'],
    ['status:aguardando_pagamento', 'Aguardando pagamento'],
    ['status:manutencao', 'Manutenção']
  ];
  const areaOptions = areas.map((area) => [`area:${area}`, area]);
  const options = [['', 'Filtrar'], ...readableStatusOptions, ...areaOptions];
  select.innerHTML = options
    .map(([value, label]) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`)
    .join('');
  select.value = options.some(([value]) => value === current) ? current : '';
}

function renderTableStats(tables) {
  const available = tables.filter((table) => table.status === 'disponivel');
  const reserved = tables.filter((table) => table.status === 'reservada');
  const seats = available.reduce((sum, table) => sum + Number(table.seats || 0), 0);
  const next = reserved
    .filter((table) => table.reservationDate && new Date(table.reservationDate).getTime() >= Date.now())
    .sort((a, b) => new Date(a.reservationDate) - new Date(b.reservationDate))[0];

  const setText = (id, value) => {
    const node = document.getElementById(id);
    if (node) node.textContent = value;
  };

  setText('tablesTotal', tables.length);
  setText('tablesAvailable', available.length);
  setText('tablesReserved', reserved.length);
  setText('tablesSeats', seats);
  setText('nextReservation', next
    ? `Próxima reserva: Mesa ${next.number}, ${formatReservationDate(next.reservationDate)}`
    : 'Próxima reserva: --'
  );
}

function buildTableActions(table) {
  const reserveLabel = table.status === 'reservada' ? 'Editar reserva' : 'Reservar';
  const occupyButton = table.status !== 'ocupada'
    ? `<button class="btn-small" onclick="occupyTable(${table.id})">Ocupar</button>`
    : '';
  const releaseButton = table.status !== 'disponivel'
    ? `<button class="btn-small" onclick="releaseTable(${table.id})">Liberar</button>`
    : '';

  return `
    <button class="btn-small" onclick="abrirQRCodeMesa(${table.id})">QR Code</button>
    <button class="btn-small" onclick="gerarNovoCodigoMesa(${table.id})">Gerar novo código</button>
    <button class="btn-small" onclick="openTableModal(${table.id})">Editar</button>
    <button class="btn-small" onclick="reserveTable(${table.id})">${reserveLabel}</button>
    ${occupyButton}
    ${releaseButton}
    <button class="btn-icon btn-icon-delete" title="Excluir" onclick="deleteTable(${table.id})"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 4 14 4"/><path d="M5 4V2h6v2"/><path d="M13 4l-1 10H4L3 4"/><line x1="6" y1="7" x2="6" y2="11"/><line x1="10" y1="7" x2="10" y2="11"/></svg></button>
  `;
}

function buildTableRow(table) {
  const location = [table.area, table.reference].filter(Boolean).join(' - ');
  return `<tr>
    <td><strong>Mesa ${escapeHtml(table.number)}</strong></td>
    <td>${escapeHtml(table.seats)} lugares</td>
    <td>${escapeHtml(location || '-')}</td>
    <td>${buildStatusBadge(table.status)}</td>
    <td>${escapeHtml(table.reservationName || '-')}</td>
    <td>${escapeHtml(table.reservationPhone || '-')}</td>
    <td>${formatReservationDate(table.reservationDate)}</td>
    <td>${escapeHtml(table.notes || '-')}</td>
    <td class="table-actions">${buildTableActions(table)}</td>
  </tr>`;
}

window.abrirQRCodeMesa = function(tableId) {
  const table = getTables().find((item) => Number(item.id) === Number(tableId));
  if (!table) {
    showToast('Mesa não encontrada para gerar o QR Code.');
    return;
  }

  if (window.location.protocol !== 'http:' && window.location.protocol !== 'https:') {
    showToast('Abra o painel por HTTP ou HTTPS para gerar um QR Code que possa ser escaneado.');
    return;
  }
  const menuUrl = new URL('user.html', window.location.href);
  const qrEndpoint = `/mesas/${table.id}/qrcode.svg?url=${encodeURIComponent(menuUrl.href)}`;
  const modal = document.getElementById('tableQrModal');
  const title = document.getElementById('tableQrTitle');
  const image = document.getElementById('tableQrImage');
  const download = document.getElementById('tableQrDownload');
  if (!modal || !title || !image || !download) return;

  // O endpoint exige token: a imagem e baixada via apiFetch e exibida como blob
  async function fetchQrBlob() {
    const response = await apiFetch(qrEndpoint);
    if (!response.ok) {
      const body = await readResponseBody(response);
      throw new Error(extractErrorMessage(body, 'Não foi possível gerar o QR Code desta mesa.'));
    }
    return response.blob();
  }

  title.textContent = `QR Code — Mesa ${table.number}`;
  if (image.dataset.objectUrl) URL.revokeObjectURL(image.dataset.objectUrl);
  image.removeAttribute('src');
  image.dataset.objectUrl = '';
  image.alt = `QR Code exclusivo da Mesa ${table.number}`;
  image.onerror = null;
  fetchQrBlob()
    .then((blob) => {
      const objectUrl = URL.createObjectURL(blob);
      image.dataset.objectUrl = objectUrl;
      image.src = objectUrl;
    })
    .catch((error) => showToast(error.message || 'Não foi possível gerar o QR Code desta mesa.'));
  download.onclick = async () => {
    try {
      const imageBlob = await fetchQrBlob();
      const objectUrl = URL.createObjectURL(imageBlob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = `qrcode-mesa-${table.number}.svg`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) {
      showToast(error.message || 'Não foi possível baixar o QR Code.');
    }
  };
  window.openModal('tableQrModal');
};

window.gerarNovoCodigoMesa = async function(tableId) {
  const table = getTables().find((item) => Number(item.id) === Number(tableId));
  if (!table) return showToast('Mesa não encontrada.');
  const ok = await showConfirmModal('Gerar novo código?', `O QR Code atual da Mesa ${escapeHtml(table.number)} deixará de funcionar imediatamente. O cartão impresso antigo precisará ser substituído. Deseja continuar?`);
  if (!ok) return;
  try {
    await postJson(`/mesas/${table.id}/qrcode/novo`, {});
    showToast(`Novo código gerado para a Mesa ${table.number}.`, 'success');
    carregarMesas();
  } catch (error) {
    showToast(error.message || 'Não foi possível gerar outro código.');
  }
};

let tablePrintObjectUrls = [];
window.abrirImpressaoQrMesas = function() {
  const mesas = [...getTables()].sort((a, b) => Number(a.number) - Number(b.number));
  const selection = document.getElementById('tablePrintSelection');
  if (!mesas.length || !selection) return showToast('Cadastre mesas antes de imprimir os QR Codes.');
  selection.innerHTML = mesas.map((mesa) => `<label><input type="checkbox" value="${mesa.id}" checked> Mesa ${escapeHtml(mesa.number)}</label>`).join('');
  const selectAll = document.getElementById('tablePrintSelectAll');
  selectAll.checked = true;
  selectAll.onchange = () => selection.querySelectorAll('input').forEach((input) => { input.checked = selectAll.checked; });
  selection.onchange = (event) => {
    if (event.target.matches('input')) selectAll.checked = [...selection.querySelectorAll('input')].every((input) => input.checked);
  };
  document.querySelectorAll('#tablePrintModal .print-ui').forEach((element) => { element.hidden = false; });
  document.getElementById('tablePrintPreview').hidden = true;
  document.getElementById('tablePrintActions').hidden = true;
  window.openModal('tablePrintModal');
};

window.prepararCartoesQr = async function() {
  const selectedIds = [...document.querySelectorAll('#tablePrintSelection input:checked')].map((input) => Number(input.value));
  const mesas = getTables().filter((mesa) => selectedIds.includes(Number(mesa.id))).sort((a, b) => Number(a.number) - Number(b.number));
  if (!mesas.length) return showToast('Selecione ao menos uma mesa.');
  const preview = document.getElementById('tablePrintPreview');
  preview.innerHTML = '<p>Gerando cartões...</p>';
  preview.hidden = false;
  try {
    tablePrintObjectUrls.forEach((url) => URL.revokeObjectURL(url));
    tablePrintObjectUrls = [];
    const restaurante = await getJson('/restaurante');
    const menuUrl = new URL('user.html', window.location.href);
    const cards = await Promise.all(mesas.map(async (table) => {
      const endpoint = `/mesas/${table.id}/qrcode.svg?url=${encodeURIComponent(menuUrl.href)}`;
      const response = await apiFetch(endpoint);
      if (!response.ok) throw await buildRequestError(response, endpoint, 'Não foi possível gerar o QR Code.');
      const objectUrl = URL.createObjectURL(await response.blob());
      tablePrintObjectUrls.push(objectUrl);
      return `<article class="table-print-card"><strong class="table-print-restaurant">${escapeHtml(restaurante.nome || 'Restaurante')}</strong><h2>Mesa ${escapeHtml(table.number)}</h2><img src="${objectUrl}" alt="QR Code da Mesa ${escapeHtml(table.number)}"><p>Aponte a câmera para ver o cardápio e fazer seu pedido</p></article>`;
    }));
    preview.innerHTML = cards.join('');
    preview.dataset.count = document.getElementById('tablePrintCount').value;
    document.querySelectorAll('#tablePrintModal .print-ui').forEach((element) => { element.hidden = true; });
    document.getElementById('tablePrintActions').hidden = false;
  } catch (error) {
    preview.innerHTML = '';
    showToast(error.message || 'Não foi possível montar a prévia.');
  }
};

window.voltarSelecaoQr = function() {
  document.querySelectorAll('#tablePrintModal .print-ui').forEach((element) => { element.hidden = false; });
  document.getElementById('tablePrintPreview').hidden = true;
  document.getElementById('tablePrintActions').hidden = true;
};

window.imprimirCartoesQr = async function() {
  const preview = document.getElementById('tablePrintPreview');
  const imagens = [...(preview?.querySelectorAll('img') || [])];
  if (!imagens.length) return showToast('Gere a prévia dos QR Codes antes de imprimir.');
  try {
    await Promise.all(imagens.map((imagem) => {
      if (imagem.complete && imagem.naturalWidth > 0) return Promise.resolve();
      if (typeof imagem.decode === 'function') return imagem.decode();
      return new Promise((resolve, reject) => {
        imagem.onload = resolve;
        imagem.onerror = () => reject(new Error('Não foi possível carregar um QR Code para impressão.'));
      });
    }));
    window.print();
  } catch (error) {
    showToast(error.message || 'Não foi possível preparar os QR Codes para impressão.');
  }
};

function buildTableCard(table) {
  const meta = getStatusMeta(table.status);
  const activeClass = selectedTableId === table.id ? 'active' : '';
  const fmtBRL = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');

  // Dados operacionais - pedidos ativos para esta mesa
  const pedidosMesa = admPedidosAtivos.filter(p => p.numeroMesa === table.number);
  const totalMesa   = pedidosMesa.reduce((s, p) => s + Number(p.valorTotal || 0), 0);
  const temPronto   = pedidosMesa.some(p => String(p.status).toUpperCase() === 'PRONTO');

  const operacionalHtml = pedidosMesa.length
    ? `<span style="color:#111827;font-weight:700">${fmtBRL(totalMesa)}</span>
       <span>${pedidosMesa.length} pedido(s) ativo(s)</span>
       ${temPronto ? '<span style="color:#16a34a;font-weight:800">Pronto para entrega</span>' : ''}
       ${table.status === 'aguardando_pagamento' ? '<span style="color:#f85b15;font-weight:800">Aguardando pagamento</span>' : ''}`
    : `<span>${table.status === 'reservada' ? escapeHtml(table.reservationName || 'Reserva sem nome') : 'Sem pedidos ativos'}</span>`;

  return `
    <article class="table-card ${meta.cardClass} ${activeClass}" tabindex="0" onkeydown="if(event.target === this && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); selectTable(${table.id}); }" onclick="selectTable(${table.id})" aria-label="Mesa ${escapeHtml(table.number)}, ${meta.label}">
      <div class="table-card-header">
        <div class="table-card-number">Mesa ${escapeHtml(table.number)}</div>
        ${buildStatusBadge(table.status)}
      </div>
      <div class="table-card-meta">
        <span class="table-card-detail"><strong>Capacidade</strong>${escapeHtml(table.seats)} lugares</span>
        <span class="table-card-detail"><strong>Localização</strong>${escapeHtml(table.area || '-')}</span>
        <div class="table-card-operational">${operacionalHtml}</div>
      </div>
      <div class="table-card-actions" onclick="event.stopPropagation()">
        <button class="btn-small" onclick="reserveTable(${table.id})">Reservar</button>
        <button class="btn-small" onclick="openTableModal(${table.id})">Editar</button>
      </div>
    </article>
  `;
}

function renderTableDetail(table) {
  const panel = document.getElementById('tableDetailPanel');
  if (!panel) return;

  if (!table) {
    panel.innerHTML = `
      <div class="empty-detail">
        <strong>Selecione uma mesa</strong>
        <span>Os detalhes da reserva e da localização aparecem aqui.</span>
      </div>
    `;
    return;
  }

  const location = [table.area, table.reference].filter(Boolean).join(' - ');
  panel.innerHTML = `
    <div class="table-detail-content">
      <div class="detail-title">
        <strong>Mesa ${escapeHtml(table.number)}</strong>
        ${buildStatusBadge(table.status)}
      </div>
      <div class="detail-list">
        <div><span>Lugares</span><strong>${escapeHtml(table.seats)}</strong></div>
        <div><span>Localização</span><strong>${escapeHtml(location || '-')}</strong></div>
        <div><span>Reserva</span><strong>${escapeHtml(table.reservationName || '-')}</strong></div>
        <div><span>Telefone</span><strong>${escapeHtml(table.reservationPhone || '-')}</strong></div>
        <div><span>Data/Hora</span><strong>${formatReservationDate(table.reservationDate)}</strong></div>
        <div><span>Observações</span><strong>${escapeHtml(table.notes || '-')}</strong></div>
      </div>
      <div class="detail-actions">
        <button type="button" class="btn-secondary" onclick="openTableModal(${table.id})">Editar</button>
        <button type="button" class="btn-primary" onclick="reserveTable(${table.id})">Reservar</button>
      </div>
      <div id="mesaConsumoPanel" style="margin-top:16px;border-top:1px solid var(--color-border);padding-top:14px">
        <div style="color:#94a3b8;font-size:13px">Carregando consumo...</div>
      </div>
      <div style="margin-top:12px">
        <a href="pdv.html?modo=mesa&mesa=${escapeHtml(table.number)}" class="btn-primary" style="display:block;text-align:center;text-decoration:none;padding:10px;border-radius:6px;font-size:13px;font-weight:700">
          + Novo Pedido nesta Mesa (PDV)
        </a>
      </div>
    </div>
  `;

  carregarConsumoMesa(table.number);
}

async function carregarPedidosProntos() {
  const banner = document.getElementById('mesasProntosBanner');
  const texto = document.getElementById('mesasProntosTexto');
  const lista = document.getElementById('mesasProntosLista');
  if (!banner) return;
  try {
    const data = await getJson('/pedidos/ativos');
    const todos = Array.isArray(data) ? data : (data.content || []);
    const prontos = todos.filter(p => p.status === 'PRONTO');
    if (!prontos.length) {
      banner.style.display = 'none';
      return;
    }
    banner.style.display = 'flex';
    texto.textContent = `${prontos.length} pedido(s) pronto(s) para entrega`;
    lista.innerHTML = prontos.map(p =>
      `<span style="margin-right:12px">
        <strong>#${p.id}</strong> - ${pedidoOrigemLabel(p)}
        ${p.numeroMesa ? `<button class="btn-small" style="margin-left:6px;background:#16a34a;color:#fff;border:none" onclick="alterarStatusPedido(${p.id},'SERVIDO')">
          Confirmar entrega
        </button>` : '<span style="margin-left:6px;opacity:.8">(entrega no caixa)</span>'}
      </span>`
    ).join('');

    // Guarda todos os pedidos ativos para enriquecer os cards de mesa
    admPedidosAtivos = (data?.content || data || []).filter(p =>
      !['CANCELADO','ENTREGUE'].includes(String(p.status || '').toUpperCase())
    );
    renderTables();
  } catch (_) {
    banner.style.display = 'none';
  }
}

window.carregarPedidosProntos = carregarPedidosProntos;

async function carregarConsumoMesa(numeroMesa) {
  const panel = document.getElementById('mesaConsumoPanel');
  if (!panel) return;
  try {
    const pedidos = await getJson(`/pedidos/mesa/${numeroMesa}`);
    const ativos = (pedidos || []).filter(p => !['CANCELADO', 'ENTREGUE'].includes(p.status));
    const historico = (pedidos || []).filter(p => ['ENTREGUE'].includes(p.status));
    panel.dataset.numeroMesa = String(numeroMesa);

    if (!ativos.length && !historico.length) {
      panel.innerHTML = '<div style="color:#94a3b8;font-size:13px">Nenhum pedido nesta mesa.</div>';
      return;
    }

    const totalAtivo = ativos.reduce((s, p) => s + Number(p.valorTotal || 0), 0);
    const totalGasto = (pedidos || []).filter(p => p.status !== 'CANCELADO')
      .reduce((s, p) => s + Number(p.valorTotal || 0), 0);

    const renderItens = (pedido) => (pedido.itens || [])
      .map(i => `<div style="display:flex;justify-content:space-between;font-size:12px;padding:2px 0">
        <span>${escapeHtml(i.nomeProduto)} x${i.quantidade}</span>
        <span>${formatCurrency(i.subtotal ?? i.precoUnitario * i.quantidade)}</span>
      </div>`).join('');

    const renderPedido = (p) => `
      <div style="margin-bottom:10px;padding:10px;background:#f8fafc;border-radius:8px;border-left:3px solid ${
        p.status === 'PRONTO' ? '#10b981' : p.status === 'EM_PREPARO' ? '#f59e0b' : '#2563eb'
      }">
        <div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700;margin-bottom:6px">
          <span>#${p.id} - ${pedidoStatusBadge(p.status)}</span>
          <strong>${formatCurrency(p.valorTotal)}</strong>
        </div>
        ${renderItens(p)}
        ${p.status === 'PRONTO' ? `<button class="btn-small" style="margin-top:8px;width:100%" onclick="alterarStatusPedido(${p.id},'SERVIDO')">Confirmar Entrega</button>` : ''}
      </div>`;

    panel.innerHTML = `
      <div style="font-size:13px;font-weight:700;margin-bottom:10px;display:flex;justify-content:space-between">
        <span>Consumo da Mesa ${escapeHtml(numeroMesa)}</span>
        <span style="color:var(--color-primary)">${formatCurrency(totalAtivo)} em aberto</span>
      </div>
      ${ativos.length ? ativos.map(renderPedido).join('') : '<div style="color:#94a3b8;font-size:12px;margin-bottom:8px">Nenhum pedido ativo.</div>'}
      ${historico.length ? `<div style="font-size:12px;color:#64748b;margin-top:8px">Total consumido (entregue): <strong>${formatCurrency(totalGasto)}</strong></div>` : ''}
    `;
  } catch (_) {
    const panel2 = document.getElementById('mesaConsumoPanel');
    if (panel2) panel2.innerHTML = '<div style="color:#94a3b8;font-size:13px">Erro ao carregar consumo.</div>';
  }
}

function renderTables() {
  const tables = getTables().sort((a, b) => Number(a.number) - Number(b.number));
  renderTableFilter(tables);
  renderTableStats(tables);

  const filtered = getFilteredTables(tables);
  const map = document.getElementById('tablesMap');
  const tbody = document.getElementById('tablesTableBody');
  const selected = filtered.find((table) => table.id === selectedTableId) || filtered[0] || null;
  selectedTableId = selected ? selected.id : null;

  if (map) {
    map.innerHTML = filtered.length
      ? filtered.map(buildTableCard).join('')
      : '<p style="color:#94a3b8;font-size:14px">Nenhuma mesa encontrada.</p>';
  }

  if (tbody) {
    const cols = tbody.closest('table').querySelectorAll('th').length;
    tbody.innerHTML = filtered.length
      ? filtered.map(buildTableRow).join('')
      : `<tr><td colspan="${cols}" style="text-align:center;color:#94a3b8">Nenhuma mesa encontrada</td></tr>`;
  }

  renderTableDetail(selected);
}

function updateTableReservationFields() {
  const form = document.getElementById('tableForm');
  if (!form) return;
  const status = form.querySelector('[name="status"]')?.value;
  const fields = form.querySelectorAll('[name="reservationName"], [name="reservationPhone"], [name="reservationDate"]');
  updateReservationDateConstraints(form);
  fields.forEach((field) => {
    field.closest('.form-group')?.classList.toggle('reservation-highlight', status === 'reservada');
  });
}

function fillTableForm(table) {
  const form = document.getElementById('tableForm');
  if (!form) return;

  form.reset();
  form.querySelector('[name="id"]').value = table?.id || '';
  form.querySelector('[name="number"]').value = table?.number || '';
  form.querySelector('[name="seats"]').value = table?.seats || '';
  form.querySelector('[name="status"]').value = table?.status || 'disponivel';
  form.querySelector('[name="area"]').value = table?.area || 'Salão principal';
  form.querySelector('[name="reference"]').value = table?.reference || '';
  form.querySelector('[name="reservationName"]').value = table?.reservationName || '';
  form.querySelector('[name="reservationPhone"]').value = table?.reservationPhone || '';
  form.querySelector('[name="reservationDate"]').value = table?.reservationDate || '';
  form.querySelector('[name="notes"]').value = table?.notes || '';
  updateReservationDateConstraints(form);
  updateTableReservationFields();
}

function validateTableForm(form) {
  updateReservationDateConstraints(form);
  if (!validateForm(form)) return false;

  const fd = new FormData(form);
  const id = Number(fd.get('id')) || null;
  const isReservaMode = form.dataset.mode === 'reserva';
  const number = Number(fd.get('number'));
  const status = isReservaMode ? 'reservada' : fd.get('status');
  const tables = getTables();
  const duplicate = !isReservaMode && tables.some((table) => Number(table.number) === number && table.id !== id);

  if (duplicate) {
    const numberField = form.querySelector('[name="number"]');
    numberField.setCustomValidity('Já existe uma mesa com esse número.');
    numberField.reportValidity();
    numberField.setCustomValidity('');
    return false;
  }

  if (status === 'reservada') {
    const nameField = form.querySelector('[name="reservationName"]');
    const dateField = form.querySelector('[name="reservationDate"]');
    if (!String(fd.get('reservationName') || '').trim()) {
      nameField.setCustomValidity('Informe o nome da reserva.');
      nameField.reportValidity();
      nameField.setCustomValidity('');
      return false;
    }
    if (!String(fd.get('reservationDate') || '').trim()) {
      dateField.setCustomValidity('Informe a data e hora da reserva.');
      dateField.reportValidity();
      dateField.setCustomValidity('');
      return false;
    }
    if (isReservationInPast(fd.get('reservationDate'))) {
      dateField.setCustomValidity('Selecione uma data e horário que ainda não passou.');
      dateField.reportValidity();
      dateField.setCustomValidity('');
      return false;
    }
  }

  return true;
}

// Campos do cadastro da mesa (bloqueados quando o formulario abre so para reserva)
const TABLE_CADASTRO_FIELDS = ['number', 'seats', 'status', 'area', 'reference'];

function setTableFormMode(form, mode) {
  if (!form) return;
  form.dataset.mode = mode;
  TABLE_CADASTRO_FIELDS.forEach((name) => {
    const field = form.querySelector(`[name="${name}"]`);
    if (field) field.disabled = mode === 'reserva';
  });
}

window.openTableModal = function(tableId) {
  const table = tableId ? getTables().find((item) => item.id === tableId) : null;
  const title = document.getElementById('tableModalTitle');
  if (title) title.textContent = table ? `Editar Mesa ${table.number}` : 'Nova Mesa';
  fillTableForm(table);
  setTableFormMode(document.getElementById('tableForm'), 'cadastro');
  window.openModal('tableModal');
};

window.reserveTable = function(tableId) {
  const table = getTables().find((item) => item.id === tableId);
  if (!table) return;
  window.openTableModal(tableId);
  const form = document.getElementById('tableForm');
  if (!form) return;
  const title = document.getElementById('tableModalTitle');
  if (title) title.textContent = `Reserva da Mesa ${table.number}`;
  form.querySelector('[name="status"]').value = 'reservada';
  setTableFormMode(form, 'reserva');
  const dateField = form.querySelector('[name="reservationDate"]');
  if (!dateField.value || isReservationInPast(dateField.value)) {
    dateField.value = nextReservationSlot();
  }
  updateTableReservationFields();
};

// Somente o status (PATCH /mesas/{id}/status); nao altera capacidade, localizacao nem reserva
function alterarStatusMesa(tableId, status) {
  return patchJson(`/mesas/${tableId}/status`, { status: uiStatusToApiStatus(status) });
}

// Todos os campos nulos cancelam a reserva (status reservada volta a livre no backend)
function cancelarReservaMesa(tableId) {
  return patchJson(`/mesas/${tableId}/reserva`, {
    reservaNome: null,
    reservaTelefone: null,
    reservaDataHora: null
  });
}

window.occupyTable = function(tableId) {
  const table = getTables().find((item) => item.id === tableId);
  if (!table) return;
  alterarStatusMesa(tableId, 'ocupada')
    .then(() => showToast(`Mesa ${table.number} marcada como ocupada.`, 'success'))
    .catch((err) => showToast(err.message || 'Erro ao atualizar mesa.'))
    .finally(carregarMesas);
};

window.releaseTable = async function(tableId) {
  const table = getTables().find((item) => item.id === tableId);
  if (!table) return;
  const temReserva = Boolean(table.reservationName || table.reservationPhone || table.reservationDate);
  try {
    if (table.status !== 'reservada') await alterarStatusMesa(tableId, 'disponivel');
    if (table.status === 'reservada' || temReserva) await cancelarReservaMesa(tableId);
    showToast(`Mesa ${table.number} liberada.`, 'success');
  } catch (err) {
    showToast(err.message || 'Erro ao atualizar mesa.');
  } finally {
    carregarMesas();
  }
};

window.deleteTable = async function(tableId) {
  const tables = getTables();
  const table = tables.find((item) => item.id === tableId);
  if (!table) return;
  const ok = await showConfirmModal('Excluir mesa?', `Esta ação não pode ser desfeita.<br>Deseja excluir a <strong>Mesa ${table.number}</strong>?`);
  if (!ok) return;
  deleteJson(`/mesas/${tableId}`)
    .then(() => {
      const nextTables = tables.filter((item) => item.id !== tableId);
      if (selectedTableId === tableId) selectedTableId = null;
      saveTables(nextTables);
      showToast(`Mesa ${table.number} excluída.`, 'success');
      carregarMesas();
    })
    .catch((err) => showToast(err.message || 'Erro ao excluir mesa.'));
};

window.selectTable = function(tableId) {
  selectedTableId = tableId;
  renderTables();
};

document.getElementById('tableForm')?.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  if (!validateTableForm(form)) return;

  const fd = new FormData(form);

  // Reserva de mesa existente: PATCH /mesas/{id}/reserva (backend define status reservada)
  if (form.dataset.mode === 'reserva' && Number(fd.get('id'))) {
    const mesaId = Number(fd.get('id'));
    const notes = String(fd.get('notes') || '').trim();
    patchJson(`/mesas/${mesaId}/reserva`, {
      reservaNome: String(fd.get('reservationName') || '').trim() || null,
      reservaTelefone: String(fd.get('reservationPhone') || '').trim() || null,
      reservaDataHora: String(fd.get('reservationDate') || '').trim() || null,
      observacoes: notes || null
    })
      .then(() => {
        selectedTableId = mesaId;
        closeModal('tableModal');
        showToast('Reserva salva com sucesso!', 'success');
        carregarMesas();
      })
      .catch((err) => showToast(err.message || 'Erro ao salvar reserva.'));
    return;
  }

  const id = Number(fd.get('id')) || Date.now();
  const status = fd.get('status');
  const table = {
    id,
    number: Number(fd.get('number')),
    seats: Number(fd.get('seats')),
    area: String(fd.get('area') || '').trim(),
    reference: String(fd.get('reference') || '').trim(),
    status,
    reservationName: status === 'reservada' ? String(fd.get('reservationName') || '').trim() : '',
    reservationPhone: status === 'reservada' ? String(fd.get('reservationPhone') || '').trim() : '',
    reservationDate: status === 'reservada' ? String(fd.get('reservationDate') || '').trim() : '',
    notes: String(fd.get('notes') || '').trim()
  };

  const request = Number(fd.get('id'))
    ? putJson(`/mesas/${id}`, tableToMesaPayload(table))
    : postJson('/mesas', tableToMesaPayload(table));

  request
    .then((mesa) => {
      selectedTableId = mesa.id;
      closeModal('tableModal');
      showToast(`Mesa ${table.number} salva com sucesso!`, 'success');
      carregarMesas();
    })
    .catch((err) => showToast(err.message || 'Erro ao salvar mesa.'));
});

document.getElementById('tableForm')?.querySelector('[name="status"]')?.addEventListener('change', updateTableReservationFields);
document.getElementById('tableForm')?.querySelector('[name="reservationDate"]')?.addEventListener('input', () => {
  updateReservationDateConstraints();
});
document.getElementById('tableSearch')?.addEventListener('input', renderTables);
document.getElementById('tableFilter')?.addEventListener('change', renderTables);
document.getElementById('clearTableFilters')?.addEventListener('click', () => {
  const search = document.getElementById('tableSearch');
  const filter = document.getElementById('tableFilter');
  if (search) search.value = '';
  if (filter) filter.value = '';
  renderTables();
});

document.getElementById('profileForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!validateForm(e.target)) return;

  const fd = new FormData(e.target);
  const fullName = String(fd.get('name') || '').trim();
  const headerName = document.querySelector('.user-button span');
  const headerAvatar = document.querySelector('.user-button .user-avatar-small');
  const profileAvatar = document.querySelector('#profileModal .user-avatar-large');
  const initials = fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase() || 'GP';

  if (headerName) headerName.textContent = fullName || 'Gerente';
  if (headerAvatar) headerAvatar.textContent = initials;
  if (profileAvatar) profileAvatar.textContent = initials;

  closeModal('profileModal');
  showSuccessModal('Perfil atualizado!', 'Suas informações foram salvas com sucesso.');
});

// Trocar usuario exige novo login (sem troca de perfil sem senha)
document.getElementById('switchUserForm')?.addEventListener('submit', (e) => {
  e.preventDefault();
  window.logoutAdmin();
});

// =============================================
// KITCHEN BOARD STATUS UPDATES
// =============================================

window.marcarUrgente = async function(pedidoId, urgente, btn) {
  if (btn) btn.disabled = true;
  try {
    await putJson(`/pedidos/${pedidoId}/urgente`, { urgente });
    showToast(urgente ? 'Pedido priorizado na cozinha.' : 'Urgência removida.', 'success');
    atualizarTelasPedido();
    abrirDetalhesPedido(pedidoId);
  } catch (err) {
    showToast(err.message || 'Erro ao atualizar urgência.', 'error');
  } finally {
    if (btn) btn.disabled = false;
  }
};

// ENTREGUE nao e marcado pelo painel: so ocorre no pagamento (PDV) com formaPagamento.
window.alterarStatusPedido = function(pedidoId, novoStatus, extra = {}) {
  return putJson(`/pedidos/${pedidoId}/status`, { status: novoStatus, ...extra })
    .then(() => {
      showToast('Status atualizado com sucesso!', 'success');
      atualizarTelasPedido();
    })
    .catch((err) => showToast(err.message || 'Erro ao atualizar status.'));
};

function atualizarTelasPedido() {
  if (currentAdminSection === 'cozinha') carregarCozinha();
  if (currentAdminSection === 'pedidos') carregarPedidos(_pedidosPage);
  if (currentAdminSection === 'cancelamentos') carregarCancelamentos();
  if (currentAdminSection === 'mesas') {
    carregarPedidosProntos();
    const numeroMesa = document.getElementById('mesaConsumoPanel')?.dataset.numeroMesa;
    if (numeroMesa) carregarConsumoMesa(numeroMesa);
  }
}

// Modal de motivo obrigatorio (cancelamento - RN-AC41)
function showMotivoModal(title, message) {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'confirm-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.innerHTML = `
      <div class="confirm-box">
        <button type="button" class="confirm-close-btn" aria-label="Fechar">&#x2715;</button>
        <h3 class="confirm-title">${escapeHtml(title)}</h3>
        <p class="confirm-message">${message}</p>
        <textarea class="motivo-input" rows="3" maxlength="255" placeholder="Informe o motivo" style="width:100%;box-sizing:border-box;margin:8px 0;padding:8px;border:1px solid #e2e8f0;border-radius:6px;font:inherit;resize:vertical"></textarea>
        <small class="motivo-erro" style="display:block;color:#dc2626;min-height:16px"></small>
        <div class="confirm-actions">
          <button type="button" class="btn-secondary confirm-cancel-btn">Voltar</button>
          <button type="button" class="btn-danger confirm-ok-btn">Cancelar pedido</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const input = overlay.querySelector('.motivo-input');
    const erro = overlay.querySelector('.motivo-erro');
    window.setTimeout(() => input.focus(), 0);

    function close(result) {
      overlay.style.opacity = '0';
      overlay.style.transition = 'opacity 0.18s';
      window.setTimeout(() => overlay.remove(), 180);
      resolve(result);
    }

    overlay.querySelector('.confirm-ok-btn').addEventListener('click', () => {
      const motivo = input.value.trim();
      if (!motivo) {
        erro.textContent = 'O motivo do cancelamento e obrigatorio.';
        input.focus();
        return;
      }
      close(motivo);
    });
    overlay.querySelector('.confirm-cancel-btn').addEventListener('click', () => close(null));
    overlay.querySelector('.confirm-close-btn').addEventListener('click', () => close(null));
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(null); });
    overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(null); });
  });
}

window.cancelarPedido = async function(pedidoId) {
  const motivo = await showMotivoModal('Cancelar pedido?', `Informe o motivo do cancelamento do pedido <strong>#${Number(pedidoId)}</strong>.`);
  if (!motivo) return;
  closeModal('orderDetailsModal');
  window.alterarStatusPedido(pedidoId, 'CANCELADO', { motivo });
};

// =============================================
// SEARCH & FILTER FUNCTIONALITY
// =============================================

function parseTableCurrency(value) {
  const normalized = String(value || '')
    .replace(/[^\d,.-]/g, '')
    .replace(/\./g, '')
    .replace(',', '.');

  const number = Number.parseFloat(normalized);
  return Number.isFinite(number) ? number : 0;
}

function getCellText(row, columnIndex) {
  return row.querySelectorAll('td')[columnIndex]?.textContent.trim() || '';
}

function normalizeFilterText(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function dateInputToTableText(value) {
  if (!value) return '';
  const [year, month, day] = value.split('-');
  return year && month && day ? `${day}/${month}/${year}` : '';
}

function sortTableRows(rows, option) {
  const column = Number.parseInt(option?.dataset.sortColumn || '', 10);
  if (!Number.isInteger(column)) return rows;

  const type = option.dataset.sortType || 'text';
  const direction = option.dataset.sortDirection === 'desc' ? -1 : 1;
  const sortedRows = [...rows];
  const collator = new Intl.Collator('pt-BR', { numeric: true, sensitivity: 'base' });

  sortedRows.sort((rowA, rowB) => {
    if (type === 'number') {
      return (parseTableCurrency(getCellText(rowA, column)) - parseTableCurrency(getCellText(rowB, column))) * direction;
    }

    return collator.compare(getCellText(rowA, column), getCellText(rowB, column)) * direction;
  });

  return sortedRows;
}

function applyToolbarFilters(sectionId) {
  if (sectionId === "pedidos") return; // Filtering and pagination belong to the API.
  const section = document.getElementById(sectionId);
  const tbody = section?.querySelector('.data-table tbody');
  if (!section || !tbody) return;

  const searchTerm = normalizeFilterText(section.querySelector('[data-table-search]')?.value);
  const dateTerm = normalizeFilterText(dateInputToTableText(section.querySelector('[data-table-date]')?.value));
  const select = section.querySelector('[data-table-filter]');
  const selectedOption = select?.selectedOptions?.[0];
  const filterColumn = Number.parseInt(selectedOption?.dataset.filterColumn || '', 10);
  const filterValue = normalizeFilterText(selectedOption?.value);
  const filterMatch = selectedOption?.dataset.filterMatch || 'includes';
  const filterValues = selectedOption?.dataset.filterValues?.split(',').map(normalizeFilterText);
  const rows = Array.from(tbody.querySelectorAll('tr')).filter(row => !row.querySelector('td[colspan]'));

  sortTableRows(rows, selectedOption).forEach(row => tbody.appendChild(row));

  rows.forEach(row => {
    const rowText = normalizeFilterText(row.textContent);
    const columnText = normalizeFilterText(getCellText(row, filterColumn));
    const matchesSearch = !searchTerm || rowText.includes(searchTerm);
    const matchesDate = !dateTerm || rowText.includes(dateTerm);
    const matchesFilter = !filterValue
      || !Number.isInteger(filterColumn)
      || (filterValues ? filterValues.includes(columnText)
        : filterMatch === 'exact' ? columnText === filterValue : columnText.includes(filterValue));

    row.style.display = matchesSearch && matchesDate && matchesFilter ? '' : 'none';
  });
}

document.querySelectorAll('[data-table-filter], [data-table-search], [data-table-date]').forEach((element) => {
  const eventName = element?.tagName === 'INPUT' ? 'input' : 'change';
  element?.addEventListener(eventName, () => {
    const sectionId = element.dataset.section || element.closest('.content-section')?.id;
    if (sectionId === 'pedidos') atualizarFiltroPedidos();
    else if (sectionId) applyToolbarFilters(sectionId);
  });
});

let pedidosFilterTimer;
function atualizarFiltroPedidos() {
  clearTimeout(pedidosFilterTimer);
  carregarPedidos(0);
}
document.querySelectorAll('[data-order-filter]').forEach(element => {
  element.addEventListener(element.tagName === 'INPUT' ? 'input' : 'change', () => {
    clearTimeout(pedidosFilterTimer);
    if (element.tagName === 'INPUT') pedidosFilterTimer = setTimeout(() => carregarPedidos(0), 250);
    else carregarPedidos(0);
  });
});
document.getElementById('limparPedidosFiltros')?.addEventListener('click', () => {
  const section = document.getElementById('pedidos');
  section.querySelectorAll('input').forEach(input => { input.value = ''; });
  section.querySelectorAll('select').forEach(select => { select.selectedIndex = 0; });
  atualizarFiltroPedidos();
});

// =============================================
// EXPORT FUNCTIONALITY
// =============================================

function getActiveExportSection(trigger) {
  return trigger?.closest?.('.content-section')
    || document.querySelector('.content-section.active')
    || document.getElementById('dashboard');
}

function slugifyFileName(value) {
  return String(value || 'relatorio')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'relatorio';
}

function getSectionTitle(section) {
  return section?.querySelector('.section-header h1, .dashboard-hero h1')?.textContent.trim()
    || 'Relatorio DataPlate';
}

function cleanExportText(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .replace(/[^\S\r\n]+/g, ' ')
    .trim();
}

function getReportSummary(section) {
  return Array.from(section.querySelectorAll('.stat-card')).map((card) => ({
    label: cleanExportText(card.querySelector('.stat-label')?.textContent),
    value: cleanExportText(card.querySelector('.stat-value')?.textContent),
    change: cleanExportText(card.querySelector('.stat-change')?.textContent)
  })).filter((item) => item.label || item.value || item.change);
}

function isActionColumn(text) {
  return /^(acoes|ações|acao|ação)$/i.test(slugifyFileName(text).replace(/-/g, ''));
}

function extractTableData(section) {
  const table = section.querySelector('.data-table');
  if (!table) return { headers: [], rows: [] };

  const headerCells = Array.from(table.querySelectorAll('thead th'));
  const ignoredIndexes = new Set();
  const headers = headerCells.map((cell, index) => {
    const text = cleanExportText(cell.textContent);
    if (!text || isActionColumn(text) || cell.querySelector('input[type="checkbox"]')) {
      ignoredIndexes.add(index);
      return '';
    }
    return text;
  }).filter(Boolean);

  const rows = Array.from(table.querySelectorAll('tbody tr'))
    .filter((row) => row.offsetParent !== null && !row.querySelector('td[colspan]') && !row.classList.contains('skeleton-row'))
    .map((row) => Array.from(row.children)
      .filter((_, index) => !ignoredIndexes.has(index))
      .map((cell) => cleanExportText(cell.textContent)))
    .filter((row) => row.some(Boolean));

  return { headers, rows };
}

function collectExportData(section) {
  return {
    title: getSectionTitle(section),
    generatedAt: new Date().toLocaleString('pt-BR'),
    summary: getReportSummary(section),
    table: extractTableData(section)
  };
}

function downloadBlob(content, fileName, type) {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeXml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function exportReportToExcel(data) {
  const rows = [];
  rows.push(`<tr><th colspan="3" style="background:#f85b15;color:#fff;font-size:14pt">DataPlate</th></tr>`);
  rows.push(`<tr><th colspan="3">${escapeXml(data.title)}</th></tr>`);
  rows.push(`<tr><td colspan="3">Gerado em ${escapeXml(data.generatedAt)}</td></tr>`);

  if (data.summary.length) {
    rows.push('<tr></tr><tr><th>Indicador</th><th>Valor</th><th>Variação</th></tr>');
    data.summary.forEach((item) => {
      rows.push(`<tr><td>${escapeXml(item.label)}</td><td>${escapeXml(item.value)}</td><td>${escapeXml(item.change)}</td></tr>`);
    });
  }

  if (data.table.headers.length && data.table.rows.length) {
    rows.push('<tr></tr>');
    rows.push(`<tr>${data.table.headers.map((header) => `<th>${escapeXml(header)}</th>`).join('')}</tr>`);
    data.table.rows.forEach((row) => {
      rows.push(`<tr>${row.map((cell) => `<td>${escapeXml(cell)}</td>`).join('')}</tr>`);
    });
  }

  const html = `<!doctype html><html><head><meta charset="UTF-8"></head><body><table>${rows.join('')}</table></body></html>`;
  const fileName = `${slugifyFileName(data.title)}-${new Date().toISOString().slice(0, 10)}.xls`;
  downloadBlob(html, fileName, 'application/vnd.ms-excel;charset=utf-8');
}

function splitPdfLine(text, maxLength = 94) {
  const words = cleanExportText(text).split(' ');
  const lines = [];
  let current = '';

  words.forEach((word) => {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxLength && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  });

  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

function buildPdfLines(data) {
  // Fallback PDF (texto simples, sem jsPDF)
  const sep = '-'.repeat(80);

  const lines = [
    'DataPlate | Sistema de Gestao Gastronomica',
    sep,
    data.title,
    `Gerado em ${data.generatedAt}`,
    ''
  ];

  if (data.summary.length) {
    lines.push('Indicadores');
    lines.push(sep);
    data.summary.forEach((item) => {
      lines.push(`${item.label}: ${item.value}${item.change ? `  (${item.change})` : ''}`);
    });
    lines.push('');
  }

  if (data.table.headers.length && data.table.rows.length) {
    lines.push(sep);
    lines.push(data.table.headers.join('  |  '));
    lines.push(sep);
    data.table.rows.forEach((row) => lines.push(row.join('  |  ')));
  } else {
    lines.push('Nenhuma tabela com registros visiveis nesta tela.');
  }

  lines.push('');
  lines.push(sep);
  lines.push('DataPlate - Todos os direitos reservados');

  return lines.flatMap((line) => splitPdfLine(line));
}

function asciiBytes(value) {
  return Array.from(String(value), (char) => char.charCodeAt(0) & 0x7F);
}

function normalizePdfText(value) {
  return String(value ?? '')
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u2013\u2014]/g, '-');
}

function toWinAnsiByte(char) {
  const code = char.charCodeAt(0);
  return code <= 255 ? code : 63;
}

function pdfLiteralBytes(value) {
  const bytes = [40];
  const text = normalizePdfText(value);

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '\\' || char === '(' || char === ')') {
      bytes.push(92, toWinAnsiByte(char));
    } else if (char === '\n') {
      bytes.push(92, 110);
    } else if (char === '\r') {
      bytes.push(92, 114);
    } else {
      bytes.push(toWinAnsiByte(char));
    }
  }

  bytes.push(41);
  return bytes;
}

function joinBytes(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(total);
  let offset = 0;

  parts.forEach((part) => {
    output.set(part, offset);
    offset += part.length;
  });

  return output;
}

function buildSimplePdf(lines) {
  const pageWidth = 595;
  const pageHeight = 842;
  const marginLeft = 42;
  const lineHeight = 16;
  const linesPerPage = 46;
  const pages = [];

  for (let i = 0; i < lines.length; i += linesPerPage) {
    pages.push(lines.slice(i, i + linesPerPage));
  }

  const objects = [
    asciiBytes('<< /Type /Catalog /Pages 2 0 R >>'),
    [],
    asciiBytes('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
  ];
  const pageRefs = [];

  pages.forEach((pageLines) => {
    const pageNumber = objects.length + 1;
    const contentNumber = objects.length + 2;
    pageRefs.push(`${pageNumber} 0 R`);

    const streamParts = [
      asciiBytes(`BT\n/F1 10 Tf\n${marginLeft} ${pageHeight - 52} Td\n`)
    ];
    pageLines.forEach((line, index) => {
      if (index > 0) streamParts.push(asciiBytes(`0 -${lineHeight} Td\n`));
      streamParts.push(pdfLiteralBytes(line), asciiBytes(' Tj\n'));
    });
    streamParts.push(asciiBytes('ET'));
    const stream = joinBytes(streamParts);

    objects.push(asciiBytes(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentNumber} 0 R >>`));
    objects.push(joinBytes([
      asciiBytes(`<< /Length ${stream.length} >>\nstream\n`),
      stream,
      asciiBytes('\nendstream')
    ]));
  });

  objects[1] = asciiBytes(`<< /Type /Pages /Kids [${pageRefs.join(' ')}] /Count ${pageRefs.length} >>`);

  const pdfParts = [asciiBytes('%PDF-1.4\n')];
  const offsets = [0];
  let byteLength = pdfParts[0].length;

  objects.forEach((object, index) => {
    offsets.push(byteLength);
    const objectParts = [
      asciiBytes(`${index + 1} 0 obj\n`),
      object,
      asciiBytes('\nendobj\n')
    ];
    const objectBytes = joinBytes(objectParts);
    pdfParts.push(objectBytes);
    byteLength += objectBytes.length;
  });

  const xrefOffset = byteLength;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((offset) => {
    xref += `${String(offset).padStart(10, '0')} 00000 n \n`;
  });
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  pdfParts.push(asciiBytes(xref));

  return new Blob([joinBytes(pdfParts)], { type: 'application/pdf' });
}

function exportReportToPdf(data) {
  // Usa jsPDF quando disponivel (qualidade profissional)
  if (window.jspdf?.jsPDF) {
    exportReportToPdfJsPDF(data);
    return;
  }
  // Fallback: PDF texto simples
  const fileName = `${slugifyFileName(data.title)}-${new Date().toISOString().slice(0, 10)}.pdf`;
  downloadBlob(buildSimplePdf(buildPdfLines(data)), fileName, 'application/pdf');
}

function exportReportToPdfJsPDF(data) {
  const { jsPDF } = window.jspdf;

  // Decide orientacao conforme qtd de colunas
  const muitasColunas = data.table.headers.length > 5;
  const doc = new jsPDF({ orientation: muitasColunas ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });

  const W    = doc.internal.pageSize.getWidth();
  const PRIMARY = [248, 91, 21];   // laranja DataPlate #f85b15
  const DARK    = [17, 24, 39];    // #111827
  const GRAY    = [100, 116, 139]; // #64748b
  const LIGHT   = [241, 245, 249]; // #f1f5f9
  const WHITE   = [255, 255, 255];

  // -- Cabecalho --------------------------------------------------
  doc.setFillColor(...PRIMARY);
  doc.rect(0, 0, W, 22, 'F');

  // Palavra "Data" branca + "Plate" branca (simula logo texto)
  doc.setTextColor(...WHITE);
  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text('DataPlate', 12, 14);

  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('Sistema de Gestao Gastronomica', 46, 14);

  // -- Titulo e data ----------------------------------------------
  doc.setTextColor(...DARK);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(data.title, 12, 34);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...GRAY);
  doc.text(`Gerado em ${data.generatedAt}`, 12, 40);

  let y = 50;

  // -- Indicadores (stat cards) -----------------------------------
  if (data.summary.length > 0) {
    doc.setFontSize(9);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...DARK);
    doc.text('Indicadores', 12, y);
    y += 4;

    const cols    = Math.min(data.summary.length, 4);
    const margin  = 12;
    const gap     = 3;
    const cardW   = (W - margin * 2 - gap * (cols - 1)) / cols;
    const cardH   = 16;

    data.summary.forEach((item, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x   = margin + col * (cardW + gap);
      const cy  = y + row * (cardH + gap);

      doc.setFillColor(...LIGHT);
      doc.roundedRect(x, cy, cardW, cardH, 2, 2, 'F');

      doc.setFontSize(7);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...GRAY);
      doc.text(String(item.label || ''), x + 3, cy + 5, { maxWidth: cardW - 6 });

      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(...DARK);
      doc.text(String(item.value || '-'), x + 3, cy + 13);
    });

    const rows = Math.ceil(data.summary.length / cols);
    y += rows * (cardH + gap) + 8;
  }

  // -- Tabela -----------------------------------------------------
  if (data.table.headers.length > 0 && data.table.rows.length > 0) {
    doc.autoTable({
      head: [data.table.headers],
      body: data.table.rows,
      startY: y,
      theme: 'striped',
      headStyles: {
        fillColor: PRIMARY,
        textColor: WHITE,
        fontStyle: 'bold',
        fontSize: 8,
        cellPadding: 3
      },
      bodyStyles: {
        fontSize: 8,
        textColor: DARK,
        cellPadding: 3
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      styles: { lineColor: [226, 232, 240], lineWidth: 0.1, overflow: 'linebreak' },
      columnStyles: {},
      margin: { left: 12, right: 12 },
      didDrawPage: (hookData) => _adicionarRodapePdf(doc, hookData, data.title)
    });
  } else {
    doc.setFontSize(9);
    doc.setTextColor(...GRAY);
    doc.setFont('helvetica', 'italic');
    doc.text('Nenhum registro encontrado no período selecionado.', 12, y + 6);
    _adicionarRodapePdf(doc, null, data.title);
  }

  // Rodape na ultima pagina se autoTable nao foi chamado
  const pags = doc.internal.getNumberOfPages();
  if (data.table.rows.length === 0) {
    for (let p = 1; p <= pags; p++) {
      doc.setPage(p);
      _adicionarRodapePdf(doc, null, data.title, p, pags);
    }
  }

  const fileName = `dataplate-${slugifyFileName(data.title)}-${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(fileName);
}

function _adicionarRodapePdf(doc, hookData, title, pageNum, pageTotal) {
  const pN = pageNum  ?? doc.internal.getNumberOfPages();
  const pT = pageTotal ?? doc.internal.getNumberOfPages();
  const W  = doc.internal.pageSize.getWidth();
  const H  = doc.internal.pageSize.getHeight();
  const GRAY = [100, 116, 139];

  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.2);
  doc.line(12, H - 10, W - 12, H - 10);

  doc.setFontSize(7);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...GRAY);
  doc.text('DataPlate - Todos os direitos reservados', 12, H - 5);
  doc.text(`Pag. ${pN} / ${pT}`, W - 12, H - 5, { align: 'right' });
}

window.exportTable = function(format = 'excel', trigger = null) {
  const section = getActiveExportSection(trigger);
  if (!section) {
    showToast('Nenhuma tela encontrada para exportar.');
    return;
  }

  const data = collectExportData(section);
  const hasData = data.summary.length || data.table.rows.length;
  if (!hasData) {
    showToast('Não há dados visíveis para exportar nesta tela.');
    return;
  }

  if (format === 'pdf') {
    exportReportToPdf(data);
  } else {
    exportReportToExcel(data);
  }
  showToast(`${format === 'pdf' ? 'PDF' : 'Excel'} gerado com sucesso.`, 'success');
};

function filterCurrentSection(button) {
  const section = button.closest('.content-section, .tab-content');
  if (!section) return;

  const table = section.querySelector('table');
  if (!table) return;

  const textFilter = section.querySelector('input[type="text"], input[type="search"]');
  const selectFilter = section.querySelector('select');
  const searchTerm = textFilter ? textFilter.value.toLowerCase().trim() : '';
  const selectedOption = selectFilter ? selectFilter.value.toLowerCase().trim() : '';

  table.querySelectorAll('tbody tr').forEach(row => {
    const rowText = row.textContent.toLowerCase();
    const matchesText = !searchTerm || rowText.includes(searchTerm);
    const matchesSelect = !selectedOption ||
      selectedOption.startsWith('todos') ||
      selectedOption.startsWith('todas') ||
      rowText.includes(selectedOption);

    row.style.display = matchesText && matchesSelect ? '' : 'none';
  });
}

function buttonLabel(button) {
  return (button.getAttribute('title') || button.textContent || '').replace(/\s+/g, ' ').trim();
}

document.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button || button.closest('.modal')) return;
  if (button.dataset.crudAction) return;

  const label = buttonLabel(button);
  if (!label) return;

  if (button.classList.contains('tab-button')) {
    e.preventDefault();
    const tabs = button.closest('.tabs');
    if (tabs) {
      tabs.querySelectorAll('.tab-button').forEach(tab => tab.classList.remove('active'));
      button.classList.add('active');
    }
    return;
  }

  if (/filtrar|filtro/i.test(label)) {
    e.preventDefault();
    filterCurrentSection(button);
    return;
  }

  if (button.dataset.exportFormat || /exportar|pdf|excel/i.test(label)) {
    e.preventDefault();
    const format = button.dataset.exportFormat || (/pdf/i.test(label) ? 'pdf' : 'excel');
    window.exportTable(format, button);
    return;
  }
});

document.addEventListener('submit', (e) => {
  if (e.defaultPrevented) return;

  e.preventDefault();
  const form = e.target;
  if (!validateForm(form)) return;
  const modal = form.closest('.modal');

  if (modal) {
    window.closeModal(modal.id);
    form.reset();
    return;
  }
});

function exportTableToCSV(buttonSelector) {
  const button = document.querySelector(buttonSelector);
  if (!button) return;

  button.addEventListener('click', (e) => {
    e.preventDefault();
    window.exportTable('excel', button);
  });
}

// (exports via data-export-format no HTML, sem necessidade de init manual)

// =============================================
// WEBSOCKET
// =============================================

let adminSocket = null;
let websocketRetryTimer = null;
let websocketRetryDelay = 1000;
let wsAdminLoadTimer = null;

function connectAdminWebSocket() {
  if (adminSocket && [WebSocket.OPEN, WebSocket.CONNECTING].includes(adminSocket.readyState)) return adminSocket;

  // Eventos de pedido sao operacionais: so o Gerente recebe (Administrador e recusado com 1008)
  const session = readAdminSession();
  const token = session?.token || session?.accessToken;
  if (!isGerenteRole() || !token) return null;

  try {
    adminSocket = new WebSocket(WS_BASE_URL);

    adminSocket.addEventListener('open', () => {
      // O token vai na primeira mensagem: URLs ficam registradas nos logs de acesso.
      adminSocket.send(JSON.stringify({ type: 'AUTH', token }));
      websocketRetryDelay = 1000;
      console.info('WebSocket conectado');
    });

    adminSocket.addEventListener('message', (event) => {
      let payload = event.data;
      try {
        payload = JSON.parse(event.data);
      } catch (_) {
        // Mantem payload como texto quando nao for JSON.
      }

      if (payload?.type === 'PEDIDO_ATUALIZADO' || payload?.type === 'NOVO_PEDIDO' || payload?.type === 'VENDA_CAIXA') {
        window.clearTimeout(wsAdminLoadTimer);
        wsAdminLoadTimer = window.setTimeout(() => {
          carregarPedidos();
          carregarCozinha();
          carregarUltimosPedidosDashboard();
          if (document.getElementById('home')?.classList.contains('active')) {
            carregarRelatorios();
          }
          if (document.getElementById('insumos')?.classList.contains('active')) {
            carregarInsumos();
          }
        }, 500);
      }

      if (payload?.type === 'ESTOQUE_BAIXO' && payload.insumos?.length) {
        const nomes = payload.insumos.map((insumo) => insumo.nome).join(', ');
        showToast(`Estoque atingiu o mínimo: ${nomes}`);
        verificarEstoqueBaixo();
      }
    });

    adminSocket.addEventListener('close', (event) => {
      window.clearTimeout(websocketRetryTimer);
      // 1008 = token invalido/expirado ou perfil recusado: nao insiste na reconexao
      if (event.code === 1008) {
        console.warn('WebSocket recusado pelo servidor (1008).');
        return;
      }
      websocketRetryTimer = window.setTimeout(connectAdminWebSocket, websocketRetryDelay);
      websocketRetryDelay = Math.min(websocketRetryDelay * 2, 30000);
    });

    adminSocket.addEventListener('error', () => {
      adminSocket.close();
    });
  } catch (error) {
    console.error('Erro ao conectar WebSocket:', error);
    window.clearTimeout(websocketRetryTimer);
    websocketRetryTimer = window.setTimeout(connectAdminWebSocket, websocketRetryDelay);
  }

  return adminSocket;
}

window.connectAdminWebSocket = connectAdminWebSocket;

// =============================================
// INITIALIZATION
// =============================================

document.addEventListener('DOMContentLoaded', () => {
  // Perfil sem acesso ao painel ja esta sendo redirecionado
  if (!PANEL_ACCESS_ALLOWED) return;

  const initialSection = window.location.hash.slice(1);
  applyAdminSession();

  navigateTo(initialSection || 'home');
  initAdminHomeSearch();
  initDashboardDisclosures();
  initClientForm();
  initCepAutocomplete();
  initUserForm();
  initDashboardNavigation();
  applyCollapsedGroups();

  // Initialize dropdown toggles
  const dropdowns = document.querySelectorAll('.dropdown');
  dropdowns.forEach(dropdown => {
    const button = dropdown.querySelector('button');
    if (button) {
      button.setAttribute('aria-expanded', 'false');
      button.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const isOpening = !dropdown.classList.contains('active');

        dropdowns.forEach(d => {
          d.classList.remove('active');
          d.querySelector('button')?.setAttribute('aria-expanded', 'false');
        });

        if (isOpening) {
          dropdown.classList.add('active');
          button.setAttribute('aria-expanded', 'true');
        }
      });
    }
  });

  // Close dropdown when clicking outside
  document.addEventListener('click', () => {
    dropdowns.forEach(dropdown => {
      dropdown.classList.remove('active');
      dropdown.querySelector('button')?.setAttribute('aria-expanded', 'false');
    });
  });

  // Close dropdown when clicking a link
  document.querySelectorAll('.dropdown-link').forEach(link => {
    link.addEventListener('click', () => {
      const dropdown = link.closest('.dropdown');
      dropdown?.classList.remove('active');
      dropdown?.querySelector('button')?.setAttribute('aria-expanded', 'false');
    });
  });

  document.querySelectorAll('.modal').forEach(modal => {
    modal.setAttribute('aria-hidden', modal.classList.contains('active') ? 'false' : 'true');
  });

  document
    .querySelectorAll('form input, form select, form textarea, .config-form input, .config-form select, .config-form textarea')
    .forEach(configureField);

  connectAdminWebSocket();

  console.log('Admin panel loaded successfully');
});

// =============================================
// SKELETON LOADING
// =============================================

function showTableSkeleton(sectionId, rowCount = 6) {
  const tbody = document.querySelector(`#${sectionId} .data-table tbody`);
  if (!tbody) return;
  const cols = tbody.closest('table').querySelectorAll('th').length;
  const widths = ['', 'short', 'long', '', 'short', 'long', '', 'short', 'long', ''];
  const row = `<tr class="skeleton-row">${
    Array.from({ length: cols }, (_, i) =>
      `<td><div class="skeleton-cell ${widths[i % widths.length]}"></div></td>`
    ).join('')
  }</tr>`;
  tbody.innerHTML = Array(rowCount).fill(row).join('');
}

function showCozinhaSkeleton() {
  ['col-recebido', 'col-em_preparo', 'col-pronto'].forEach(id => {
    const col = document.getElementById(id);
    if (!col) return;
    Array.from(col.querySelectorAll('.kitchen-card, .skeleton-card, p')).forEach(el => el.remove());
    col.querySelector('.col-count').textContent = '0';
    col.insertAdjacentHTML('beforeend', `
      <div class="skeleton-card"><div class="skeleton-cell long"></div><div class="skeleton-cell"></div><div class="skeleton-cell short"></div></div>
      <div class="skeleton-card"><div class="skeleton-cell long"></div><div class="skeleton-cell"></div><div class="skeleton-cell short"></div></div>
    `);
  });
}

// =============================================
// DATA LOADING FUNCTIONS
// =============================================

function formatDate(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleDateString('pt-BR');
}

function formatDateTime(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function formatCurrency(v) {
  if (v == null) return '-';
  return 'R$ ' + Number(v).toFixed(2).replace('.', ',');
}

function pedidoOrigemLabel(pedido) {
  if (pedido?.origem === 'CAIXA' || pedido?.numeroMesa == null) return 'Caixa';
  return `Mesa ${pedido.numeroMesa}`;
}

const pedidoStatusLabel = {
  RECEBIDO: 'Recebido',
  EM_PREPARO: 'Preparando',
  PRONTO: 'Pronto',
  SERVIDO: 'Servido',
  ENTREGUE: 'Entregue',
  CANCELADO: 'Cancelado'
};

const pedidoBadgeClass = {
  RECEBIDO: 'badge-info',
  EM_PREPARO: 'badge-warning',
  PRONTO: 'badge-success',
  SERVIDO: 'badge-pgto',
  ENTREGUE: 'badge-active',
  CANCELADO: 'badge-danger'
};

function pedidoStatusBadge(status) {
  return `<span class="badge ${pedidoBadgeClass[status] || ''}">${pedidoStatusLabel[status] || escapeHtml(status || '-')}</span>`;
}

function setStatByLabel(sectionId, label, value, change) {
  const section = document.getElementById(sectionId);
  if (!section) return;
  const cards = Array.from(section.querySelectorAll('.stat-card'));
  const card = cards.find((item) => normalizeFilterText(item.querySelector('.stat-label')?.textContent) === normalizeFilterText(label));
  if (!card) return;
  const valueEl = card.querySelector('.stat-value');
  const changeEl = card.querySelector('.stat-change');
  if (valueEl) valueEl.textContent = value;
  if (changeEl && change != null) changeEl.textContent = change;
}

function updateDashboardResumo(resumo) {
  const dashboard = document.getElementById('dashboard');
  if (dashboard && resumo.inicio) dashboard.dataset.date = resumo.inicio;
  const ativos = Number(resumo.pedidosRecebidos || 0)
    + Number(resumo.pedidosEmPreparo || 0)
    + Number(resumo.pedidosProntos || 0);
  setStatByLabel('dashboard', 'Faturamento de hoje', formatCurrency(resumo.faturamento), `${formatCurrency(resumo.faturamentoRecebido)} recebido · ${formatCurrency(resumo.faturamentoEmAberto)} em aberto`);
  const total = ativos + Number(resumo.pedidosEntregues || 0) + Number(resumo.pedidosCancelados || 0);
  setStatByLabel('dashboard', 'Total de pedidos', String(total), 'Todos os pedidos de hoje, incluindo cancelados');
  setStatByLabel('dashboard', 'Pedidos ativos', String(ativos), `${resumo.pedidosEmPreparo || 0} em preparo e ${resumo.pedidosProntos || 0} prontos`);
  setStatByLabel('dashboard', 'Cozinha em preparo', String(resumo.pedidosEmPreparo || 0), `${resumo.pedidosRecebidos || 0} aguardando e ${resumo.pedidosProntos || 0} prontos para despacho`);
  setStatByLabel('dashboard', 'Ticket médio', formatCurrency(resumo.ticketMedio), 'Calculado com pedidos não cancelados');

  // Graficos do dashboard com dados reais
  if (resumo.topProdutos?.length) {
    renderTopDishesChart(resumo.topProdutos);
  }
  renderOrdersChart({
    entregues: resumo.pedidosEntregues || 0,
    emPreparo: Number(resumo.pedidosRecebidos || 0) + Number(resumo.pedidosEmPreparo || 0) + Number(resumo.pedidosProntos || 0),
    cancelados: resumo.pedidosCancelados || 0
  });

  // Label do salesChart
  const lbl = document.getElementById('dashSalesLabel');
  if (lbl) lbl.textContent = `Faturamento: ${formatCurrency(resumo.faturamento)}`;
}

// Alimenta o salesChart do dashboard com dados de hoje
function carregarSalesChartDashboard() {
  getJson('/relatorios/vendas')
    .then((data) => {
      if (data.timeline?.length) renderSalesChart(data.timeline, 'dashboardSalesChart');
    })
    .catch(() => {});
}

function updateDashboardMesas(mesas) {
  const total = mesas.length;
  const ocupadas = mesas.filter((mesa) => apiStatusToUiStatus(mesa.status) === 'ocupada').length;
  const disponiveis = mesas.filter((mesa) => apiStatusToUiStatus(mesa.status) === 'disponivel').length;
  setStatByLabel('dashboard', 'Mesas ocupadas', `${ocupadas}/${total}`, `${disponiveis} mesas disponíveis`);
  setStatByLabel('dashboard', 'Mesas disponíveis', String(disponiveis), `De ${total} mesas cadastradas`);
}

// -- Grupos colapsaveis do sidebar ------------------------------------
const SHORTCUT_COLLAPSE_KEY = 'dataplate:shortcut_collapsed';
const DASHBOARD_NAVIGATION_KEY = 'dataplate:dashboard_navigation_open';

function initDashboardNavigation() {
  const navigation = document.getElementById('dashboardNavigation');
  if (!navigation) return;

  try {
    const savedState = localStorage.getItem(DASHBOARD_NAVIGATION_KEY);
    navigation.open = savedState === null ? true : savedState === 'true';
  } catch {
    // Keep the navigation usable when browser storage is unavailable.
  }

  navigation.addEventListener('toggle', () => {
    try {
      localStorage.setItem(DASHBOARD_NAVIGATION_KEY, String(navigation.open));
    } catch {
      // The native details control still works without persisted state.
    }
  });
}

function getCollapsedGroups() {
  const defaultCollapsed = ['operacoes', 'cadastros', 'relatorios', 'configuracoes'];
  try {
    const savedState = localStorage.getItem(SHORTCUT_COLLAPSE_KEY);
    return savedState === null ? defaultCollapsed : JSON.parse(savedState);
  } catch {
    return defaultCollapsed;
  }
}

function applyCollapsedGroups() {
  const collapsed = getCollapsedGroups();
  document.querySelectorAll('.shortcut-group[data-group]').forEach(el => {
    const id = el.dataset.group;
    const isCollapsed = collapsed.includes(id);
    el.classList.toggle('collapsed', isCollapsed);
    el.querySelector('.shortcut-group-label')?.setAttribute('aria-expanded', String(!isCollapsed));
  });
}

window.toggleShortcutGroup = function(groupId) {
  const el = document.querySelector(`.shortcut-group[data-group="${groupId}"]`);
  if (!el) return;
  el.classList.toggle('collapsed');
  el.querySelector('.shortcut-group-label')?.setAttribute('aria-expanded', String(!el.classList.contains('collapsed')));
  const collapsed = Array.from(document.querySelectorAll('.shortcut-group.collapsed'))
    .map(g => g.dataset.group).filter(Boolean);
  localStorage.setItem(SHORTCUT_COLLAPSE_KEY, JSON.stringify(collapsed));
};

function carregarHomeStats() {
  const el = (id) => document.getElementById(id);

  getJson('/relatorios/resumo')
    .then((resumo) => {
      updateDashboardResumo(resumo);
      const ativos      = Number(resumo.pedidosRecebidos || 0) + Number(resumo.pedidosEmPreparo || 0) + Number(resumo.pedidosProntos || 0);
      const prontos     = Number(resumo.pedidosProntos || 0);
      const entregues   = Number(resumo.pedidosEntregues || 0);
      const cancelados  = Number(resumo.pedidosCancelados || 0);
      const totalPed    = ativos + entregues + cancelados;

      // Faturamento
      if (el('homeFaturamento'))       el('homeFaturamento').textContent       = formatCurrency(resumo.faturamento);
      if (el('homeFaturamentoDetalhe'))el('homeFaturamentoDetalhe').textContent = `${totalPed} pedido(s) no dia`;

      // Ticket medio
      if (el('homeTicketMedio'))       el('homeTicketMedio').textContent       = formatCurrency(resumo.ticketMedio);

      // Entregues
      if (el('homeEntregues'))         el('homeEntregues').textContent         = String(entregues);
      if (el('homeEntreguesDetalhe'))  el('homeEntreguesDetalhe').textContent  = entregues > 0
        ? `${formatCurrency(resumo.faturamentoRecebido)} recebido`
        : 'Nenhum entregue ainda';

      // Prontos p/ despacho
      if (el('homeProntos'))           el('homeProntos').textContent           = String(prontos);
      el('homeStatProntos')?.classList.toggle('has-alert', prontos > 0);

      // Em andamento
      if (el('homePedidosAtivos'))     el('homePedidosAtivos').textContent     = String(ativos);
      if (el('homePedidosDetalhe'))    el('homePedidosDetalhe').textContent    =
        `${resumo.pedidosRecebidos || 0} aguardando · ${resumo.pedidosEmPreparo || 0} em preparo`;

      // Cancelamentos
      if (el('homeCancelamentos'))     el('homeCancelamentos').textContent     = String(cancelados);
      const cancelCard = el('homeStatCancelamentos');
      if (cancelCard) cancelCard.classList.toggle('has-alert', cancelados > 0);
    })
    .catch((err) => console.error('[home-resumo]', err));

  // Mesas: somente perfis operacionais e Gerente
  if (!isGerenteRole()) return;
  getJson('/mesas')
    .then((mesas) => {
      const lista      = mesas || [];
      updateDashboardMesas(lista);
      renderTableOccupancyChart(lista);
      const ocupadas   = lista.filter((m) => apiStatusToUiStatus(m.status) === 'ocupada').length;
      const disponiveis= lista.filter((m) => apiStatusToUiStatus(m.status) === 'disponivel').length;
      const total      = lista.length;
      if (el('homeMesas'))       el('homeMesas').textContent       = `${ocupadas}/${total}`;
      if (el('homeMesasDetalhe'))el('homeMesasDetalhe').textContent = `${disponiveis} disponíve${disponiveis === 1 ? 'l' : 'is'}`;
    })
    .catch((err) => console.error('[home-mesas]', err));
}
window.carregarHomeStats = carregarHomeStats;

function carregarRelatorios() {
  // Uma consulta de resumo e mesas atualiza o dashboard e o painel lateral.
  carregarHomeStats();

  // Ultimos pedidos no dashboard
  carregarUltimosPedidosDashboard();

  // Grafico de vendas por hora do dashboard
  carregarSalesChartDashboard();

  // Alerta de estoque baixo (insumos: somente Gerente)
  if (isGerenteRole()) verificarEstoqueBaixo();
}

function carregarUltimosPedidosDashboard() {
  const tbody = document.getElementById('dashUltimosPedidosTbody');
  if (!tbody) return;

  getJson('/pedidos?page=0&size=5')
    .then((raw) => {
      const pedidos = Array.isArray(raw) ? raw : (raw.content || []);
      const ultimos = pedidos.slice(0, 5);
      if (!ultimos.length) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#94a3b8">Nenhum pedido registrado</td></tr>';
        return;
      }
      tbody.innerHTML = ultimos.map((p) => `<tr>
        <td><strong>#${p.id}</strong></td>
        <td>${pedidoOrigemLabel(p)}</td>
        <td>${formatCurrency(p.valorTotal)}</td>
        <td><span class="badge ${pedidoBadgeClass[p.status] || ''}">${pedidoStatusLabel[p.status] || p.status}</span></td>
      </tr>`).join('');
    })
    .catch((err) => {
      console.error('[dashboard-pedidos]', err);
      tbody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#94a3b8">Erro ao carregar pedidos</td></tr>';
    });
}

// -- Relatorio de Vendas ----------------------------------------------
function carregarRelVendas(inicio, fim) {
  const params = buildDateParams(inicio, fim);
  showTableSkeleton('rel-vendas');
  getJson(`/relatorios/vendas${params}`)
    .then((data) => {
      setStatByLabel('rel-vendas', 'Total Lançado', formatCurrency(data.faturamento), 'Pedidos não cancelados');
      setStatByLabel('rel-vendas', 'Recebido', formatCurrency(data.faturamentoRecebido), 'Pagamento registrado');
      setStatByLabel('rel-vendas', 'Em Aberto', formatCurrency(data.faturamentoEmAberto), 'Ainda não pago');
      setStatByLabel('rel-vendas', 'Quantidade de Pedidos', String(data.totalPedidos), `${data.pedidosCancelados || 0} cancelados (${formatCurrency(data.valorCancelado)})`);
      setStatByLabel('rel-vendas', 'Ticket Médio', formatCurrency(data.ticketMedio), 'Calculado do banco');
      const top = data.topProdutos?.[0];
      if (top) setStatByLabel('rel-vendas', 'Produto Mais Vendido', top.nome, `${Number(top.quantidadeVendida || 0)} unidades`);
      else setStatByLabel('rel-vendas', 'Produto Mais Vendido', '-', 'Sem vendas no período');

      // Tabela de vendas por dia
      const tbody = document.querySelector('#rel-vendas .data-table tbody');
      if (tbody) {
        if (!data.porDia?.length) {
          tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:20px">
            Nenhuma venda registrada no período selecionado.<br>
            <small>Os pedidos aparecem aqui quando forem criados pelo PDV ou pelo cardápio do cliente.</small>
          </td></tr>`;
        } else {
          tbody.innerHTML = data.porDia.map((d) => `<tr>
            <td>${d.data}</td>
            <td>${d.pedidos}</td>
            <td>${formatCurrency(d.faturamento)}</td>
            <td>${formatCurrency(d.ticketMedio)}</td>
            <td>${data.topProdutos?.[0]?.nome || '-'}</td>
          </tr>`).join('');
        }
      }

      // Grafico de vendas
      renderHistoricoVendas(data.historico || []);
      if (data.timeline?.length) renderSalesChart(data.timeline, 'salesChart');
    })
    .catch((err) => {
      console.error('[rel-vendas]', err);
      showToast(err.message || 'Erro ao carregar relatório de vendas.');
    });
}

function renderHistoricoVendas(historico) {
  const tbody = document.querySelector('#relVendasHistoricoTable tbody');
  if (!tbody) return;
  if (!historico.length) {
    tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#94a3b8">Nenhuma venda no período selecionado</td></tr>';
    return;
  }
  tbody.innerHTML = historico.map(v => {
    const origem = v.origem === 'CAIXA' || v.numeroMesa == null ? 'Caixa' : `Mesa ${v.numeroMesa}`;
    return `<tr>
      <td><strong>#${v.id}</strong></td>
      <td>${v.dataHora ? new Date(v.dataHora).toLocaleString('pt-BR') : '-'}</td>
      <td>${origem}</td>
      <td>${v.itens}</td>
      <td>${formatCurrency(v.valorTotal)}</td>
      <td>${pedidoStatusBadge(v.status)}</td>
    </tr>`;
  }).join('');
}

// -- Relatorio Financeiro ---------------------------------------------
function carregarRelFinanceiro(inicio, fim) {
  const params = buildDateParams(inicio, fim);
  getJson(`/relatorios/vendas${params}`)
    .then((data) => {
      const lancado = Number(data.faturamento || 0);
      const percentual = (valor) => (lancado > 0 ? formatarPercentual((Number(valor || 0) / lancado) * 100) : '—');
      const semFicha = Number(data.produtosSemFicha || 0);
      const avisoLucro = semFicha ? `${semFicha} produto(s) sem ficha técnica: valor superestimado` : null;
      setStatByLabel('rel-financeiro', 'Total Lançado', formatCurrency(data.faturamento), `${data.totalPedidos} pedidos no período`);
      setStatByLabel('rel-financeiro', 'Recebido', formatCurrency(data.faturamentoRecebido), `${percentual(data.faturamentoRecebido)} do lançado`);
      setStatByLabel('rel-financeiro', 'Em Aberto', formatCurrency(data.faturamentoEmAberto), `${percentual(data.faturamentoEmAberto)} do lançado`);
      setStatByLabel('rel-financeiro', 'Custo de Insumos', data.custoTotal ? formatCurrency(data.custoTotal) : 'Não integrado', data.custoTotal ? 'Calculado pela ficha técnica' : 'Vincule insumos aos produtos');
      const lucro = data.custoTotal ? lancado - Number(data.custoTotal) : null;
      setStatByLabel('rel-financeiro', 'Lucro Estimado', lucro != null ? formatCurrency(lucro) : '-', lucro != null ? (avisoLucro || 'Lançado menos insumos') : 'Cadastre as fichas técnicas');
      const margem = (lancado > 0 && lucro != null) ? formatarPercentual((lucro / lancado) * 100) : '-';
      setStatByLabel('rel-financeiro', 'Margem Estimada', margem, margem !== '-' ? (avisoLucro || 'Sobre o total lançado') : 'Depende dos insumos cadastrados');

      renderProfitChart(data.faturamento, data.custoTotal || 0);

      const tbody = document.querySelector('#rel-financeiro .data-table tbody');
      if (tbody) {
        tbody.innerHTML = `
          <tr><td>Total lançado</td><td>${formatCurrency(data.faturamento)}</td><td>100%</td><td>Pedidos não cancelados</td></tr>
          <tr><td>Recebido</td><td>${formatCurrency(data.faturamentoRecebido)}</td><td>${percentual(data.faturamentoRecebido)}</td><td>Pagamento registrado</td></tr>
          <tr><td>Em aberto</td><td>${formatCurrency(data.faturamentoEmAberto)}</td><td>${percentual(data.faturamentoEmAberto)}</td><td>Ainda não pago</td></tr>
          <tr><td>Cancelado</td><td>${formatCurrency(data.valorCancelado)}</td><td>&mdash;</td><td>${data.pedidosCancelados || 0} pedidos, fora do total lançado</td></tr>
          ${data.custoTotal ? `<tr><td>Custo de insumos</td><td>${formatCurrency(data.custoTotal)}</td><td>${percentual(data.custoTotal)}</td><td>Calculado pela ficha técnica</td></tr>` : `<tr><td>Custo de insumos</td><td colspan="3" style="color:#94a3b8">Vincule insumos aos produtos para calcular custos</td></tr>`}`;
      }
    })
    .catch((err) => console.error('[rel-financeiro]', err));
}

// -- Relatorio de Cardapio --------------------------------------------
function carregarRelCardapio(inicio, fim) {
  const params = buildDateParams(inicio, fim);
  showTableSkeleton('rel-cardapio');
  carregarCategorias()
    .then(() => getJson(`/relatorios/cardapio${params}`))
    .then((data) => {
      const tbody = document.querySelector('#rel-cardapio .data-table tbody');
      if (!tbody) return;
      const aviso = document.getElementById('relCardapioAviso');
      const semFicha = Number(data.produtosSemFicha || 0);
      if (aviso) {
        aviso.hidden = semFicha === 0;
        aviso.textContent = `${semFicha} produto(s) vendido(s) sem ficha técnica: o custo é desconhecido, então o lucro não é calculado. Cadastre a ficha técnica para incluí-los.`;
      }
      if (!data.topProdutos?.length) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#94a3b8">Nenhum produto vendido no período</td></tr>';
        return;
      }
      const totalQtd = Number(data.totalItensVendidos || 0);
      const totalFat = Number(data.faturamentoTotal || 0);
      tbody.innerHTML = data.topProdutos.map((p) => {
        const qtd = Number(p.quantidadeVendida || 0);
        const pct = totalQtd > 0 ? ((qtd / totalQtd) * 100).toFixed(1) : '0.0';
        const custoTotal = Number(p.custoTotal || 0);
        const custoMedio = qtd > 0 ? custoTotal / qtd : 0;
        return `<tr>
          <td><strong>${escapeHtml(p.nome)}</strong></td>
          <td>${escapeHtml(getCategoryLabel(p.idCategoria))}</td>
          <td>${qtd}</td>
          <td>${formatCurrency(p.faturamento)}</td>
          <td>${pct}%</td>
          <td>${custoTotal > 0 ? formatCurrency(custoMedio) : '-'}</td>
          <td>${p.temFichaTecnica ? formatCurrency(p.lucro) : '<span class="badge badge-warning">Sem ficha técnica</span>'}</td>
        </tr>`;
      }).join('');
    })
    .catch((err) => {
      console.error('[rel-cardapio]', err);
      showToast(err.message || 'Erro ao carregar desempenho do cardápio.');
    });
}

// -- Matriz BCG --------------------------------------------------------
const BCG_QUADRANTES = {
  // Nome simples primeiro e o termo oficial da Matriz BCG entre parenteses.
  ESTRELA: { titulo: 'Em alta (Estrela)', eixos: 'Vende muito e está crescendo', classe: 'bcg-estrela' },
  INTERROGACAO: { titulo: 'Promissor (Interrogação)', eixos: 'Vende pouco, mas está crescendo', classe: 'bcg-interrogacao' },
  VACA_LEITEIRA: { titulo: 'Garantido (Vaca Leiteira)', eixos: 'Vende muito, mas parou de crescer', classe: 'bcg-vaca' },
  ABACAXI: { titulo: 'Em queda (Abacaxi)', eixos: 'Vende pouco e está caindo', classe: 'bcg-abacaxi' }
};

function formatarPercentual(valor, casas = 1) {
  return `${Number(valor || 0).toFixed(casas).replace('.', ',')}%`;
}

function formatarCrescimentoBcg(item) {
  if (item.crescimento == null) return item.faturamento > 0 ? 'Novo' : 'Sem vendas';
  const sinal = item.crescimento > 0 ? '+' : '';
  return `${sinal}${formatarPercentual(item.crescimento)}`;
}

function formatarDataBcg(data) {
  return new Date(`${data}T00:00:00`).toLocaleDateString('pt-BR');
}

function renderQuadranteBcg(chave, itens) {
  const meta = BCG_QUADRANTES[chave];
  const lista = itens.length
    ? `<ul class="bcg-lista">${itens.map((item) => `<li>
        <strong>${escapeHtml(item.nome)}</strong>
        <span>${formatarPercentual(item.participacao)} · ${formatarCrescimentoBcg(item)}</span>
      </li>`).join('')}</ul>`
    : '';
  return `<article class="bcg-quadrante ${meta.classe}">
    <div class="bcg-quadrante-topo">
      <h3>${meta.titulo}</h3>
      <span class="bcg-contagem" aria-label="${itens.length} itens">${itens.length}</span>
    </div>
    <p class="bcg-eixos">${meta.eixos}</p>
    <p class="bcg-acao">${itens.length ? escapeHtml(itens[0].acaoSugerida) : 'Nenhum item neste quadrante.'}</p>
    ${lista}
  </article>`;
}

function carregarRelBcg(inicio, fim) {
  const params = buildDateParams(inicio, fim);
  showTableSkeleton('rel-bcg');
  carregarCategorias()
    .then(() => getJson(`/relatorios/bcg${params}`))
    .then((data) => {
      const matriz = document.getElementById('bcgMatriz');
      const criterio = document.getElementById('bcgCriterio');
      const aviso = document.getElementById('bcgAviso');
      if (!matriz) return;

      const crescimentoTotal = data.crescimentoTotal == null
        ? 'sem base de comparação'
        : `${data.crescimentoTotal > 0 ? '+' : ''}${formatarPercentual(data.crescimentoTotal)} sobre o período anterior`;
      // A BCG original usa dados de mercado; o restaurante so tem as proprias vendas.
      criterio.textContent = 'Matriz BCG com os dados do restaurante: a participação de mercado é medida pela participação '
        + 'de cada item no faturamento, e o crescimento do mercado, pelo crescimento das vendas do item. '
        + `Período de ${formatarDataBcg(data.inicio)} a ${formatarDataBcg(data.fim)}, comparado com ${formatarDataBcg(data.inicioAnterior)} a ${formatarDataBcg(data.fimAnterior)}. `
        + `Faturamento: ${formatCurrency(data.faturamentoTotal)} (${crescimentoTotal}). `
        + `Participação alta: ${formatarPercentual(data.limiteParticipacao, 2)} ou mais do faturamento, a média por item do cardápio. `
        + 'Em crescimento: faturou mais do que no período anterior.';

      if (!(data.faturamentoTotal > 0)) {
        matriz.innerHTML = '<div class="bcg-vazio">Nenhuma venda no período selecionado.</div>';
        setTableBody('rel-bcg', []);
        if (aviso) aviso.hidden = true;
        return;
      }

      const semFicha = data.itens.filter((item) => !item.temFichaTecnica).length;
      if (aviso) {
        aviso.hidden = semFicha === 0;
        aviso.textContent = `${semFicha} item(ns) sem ficha técnica: a classificação vale, mas o lucro não é calculado.`;
      }

      matriz.innerHTML = Object.keys(BCG_QUADRANTES)
        .map((chave) => renderQuadranteBcg(chave, data.itens.filter((item) => item.classificacao === chave)))
        .join('');

      setTableBody('rel-bcg', data.itens.map((item) => {
        const meta = BCG_QUADRANTES[item.classificacao];
        return `<tr>
          <td><strong>${escapeHtml(item.nome)}</strong></td>
          <td>${escapeHtml(getCategoryLabel(item.idCategoria))}</td>
          <td><span class="bcg-selo ${meta.classe}">${meta.titulo}</span></td>
          <td>${formatCurrency(item.faturamento)}</td>
          <td>${formatarPercentual(item.participacao)}</td>
          <td>${formatarCrescimentoBcg(item)}</td>
          <td>${item.temFichaTecnica ? formatCurrency(item.lucro) : '<span class="badge badge-warning">Sem ficha técnica</span>'}</td>
          <td>${escapeHtml(item.acaoSugerida)}</td>
        </tr>`;
      }));
    })
    .catch((err) => {
      console.error('[rel-bcg]', err);
      setTableBody('rel-bcg', [], err.message || 'Erro ao carregar a Matriz BCG.');
      showToast(err.message || 'Erro ao carregar a Matriz BCG.');
    });
}

// -- Relatorio Operacional --------------------------------------------
function carregarRelOperacional(inicio, fim) {
  const params = buildDateParams(inicio, fim);
  getJson(`/relatorios/operacional${params}`)
    .then((data) => {
      const tempoMedio = data.tempoMedioPreparoMin > 0
        ? `${data.tempoMedioPreparoMin.toFixed(1)} min`
        : '-';
      const tempoChange = data.tempoMedioPreparoMin > 0
        ? 'Calculado via histórico de status'
        : 'Novos pedidos registrarão o tempo automaticamente';
      setStatByLabel('rel-operacional', 'Tempo Médio de Preparo', tempoMedio, tempoChange);
      setStatByLabel('rel-operacional', 'Taxa de Rejeição', `${data.taxaCancelamento || 0}%`, `${data.pedidosCancelados || 0} cancelados`);
      setStatByLabel('rel-operacional', 'Ocupação Cozinha', `${data.pedidosEntregues || 0}`, 'Pedidos entregues');
      setStatByLabel('rel-operacional', 'Pedidos Entregues no Prazo', `${data.taxaEntrega || 0}%`, `de ${data.totalPedidos || 0} pedidos`);
    })
    .catch((err) => console.error('[rel-operacional]', err));
}

function carregarRelAvaliacoes(inicio, fim) {
  const params = buildDateParams(inicio, fim);
  getJson(`/relatorios/avaliacoes${params}`)
    .then((data) => {
      const notaMedia = Number(data.notaMedia || 0);
      const totalAvaliacoes = Number(data.totalAvaliacoes || 0);
      const distribuicao = Array.isArray(data.quantidadePorNota) ? data.quantidadePorNota : [];
      const maxQuantidade = distribuicao.reduce((max, item) => Math.max(max, Number(item.quantidade || 0)), 0);

      setStatByLabel('rel-avaliacoes', 'Nota Média', `${notaMedia.toFixed(1).replace('.', ',')}/5`, `${totalAvaliacoes} avaliação(ões) no período`);
      setStatByLabel('rel-avaliacoes', 'Total de Avaliações', String(totalAvaliacoes), `${data.comentariosRecentes?.length || 0} comentários recentes`);

      const chartEl = document.getElementById('avaliacaoBarChart');
      if (chartEl) {
        if (!distribuicao.length) {
          chartEl.innerHTML = '<div style="color:#94a3b8;padding:18px 0;text-align:center">Nenhuma avaliação registrada no período.</div>';
        } else {
          chartEl.innerHTML = distribuicao.map((item) => {
            const nota = Number(item.nota || 0);
            const quantidade = Number(item.quantidade || 0);
            const width = maxQuantidade > 0 ? Math.max(8, (quantidade / maxQuantidade) * 100) : 0;
            return `
              <div style="display:grid;grid-template-columns:52px 1fr 36px;align-items:center;gap:10px;margin-bottom:10px;">
                <strong style="font-size:14px;">${nota}★</strong>
                <div style="background:#e5e7eb;border-radius:999px;overflow:hidden;height:12px;">
                  <div style="height:100%;background:linear-gradient(90deg,#f59e0b,#fbbf24);width:${width}%;border-radius:999px;"></div>
                </div>
                <span style="font-size:13px;color:#475569;text-align:right;">${quantidade}</span>
              </div>`;
          }).join('');
        }
      }

      const tbody = document.querySelector('#rel-avaliacoes .data-table tbody');
      if (!tbody) return;
      const comentarios = Array.isArray(data.comentariosRecentes) ? data.comentariosRecentes : [];
      if (!comentarios.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#94a3b8;padding:20px">Nenhum comentário registrado para esse período.</td></tr>';
        return;
      }

      tbody.innerHTML = comentarios.map((item) => {
        const dataHora = item.dataHora ? new Date(item.dataHora).toLocaleString('pt-BR') : '—';
        const mesaNumero = item.mesaNumero != null ? `Mesa ${item.mesaNumero}` : 'Mesa não informada';
        return `
          <tr>
            <td>${mesaNumero}</td>
            <td>${item.nota}★</td>
            <td>${dataHora}</td>
            <td>${escapeHtml(item.comentario || 'Sem comentário')}</td>
          </tr>`;
      }).join('');
    })
    .catch((err) => {
      console.error('[rel-avaliacoes]', err);
      const tbody = document.querySelector('#rel-avaliacoes .data-table tbody');
      if (tbody) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:#dc2626;padding:20px">Erro ao carregar avaliações.</td></tr>';
      }
      showToast(err.message || 'Erro ao carregar relatório de avaliações.');
    });
}

function buildDateParams(inicio, fim) {
  const p = [];
  if (inicio) p.push(`inicio=${inicio}`);
  if (fim)    p.push(`fim=${fim}`);
  return p.length ? '?' + p.join('&') : '';
}

function getRelDateRange(sectionId) {
  const section = document.getElementById(sectionId);
  if (!section) return {};
  const inputs = section.querySelectorAll('input[type="date"]');
  return { inicio: inputs[0]?.value || null, fim: inputs[1]?.value || null };
}

// Preenche os campos de data com um range padrao (dias atras ate hoje)
// So preenche se ainda estiverem vazios (nao substitui escolha do usuario)
function preencherDatasRelatorio(sectionId, diasAtras) {
  const section = document.getElementById(sectionId);
  if (!section) return;
  const inputs = section.querySelectorAll('input[type="date"]');
  if (!inputs[0] || !inputs[1]) return;
  if (inputs[0].value && inputs[1].value) return; // ja preenchido

  const hoje = new Date();
  const inicio = new Date(hoje);
  inicio.setDate(inicio.getDate() - diasAtras);

  const fmt = (d) => d.toISOString().slice(0, 10);
  inputs[0].value = fmt(inicio);
  inputs[1].value = fmt(hoje);
}

window.__clientes = [];
window.__funcionarios = [];
window.__fornecedores = [];
window.__produtos = [];
window.__usuarios = [];

const _sectionLoaderNames = {
  clientes: 'carregarClientes',
  funcionarios: 'carregarFuncionarios',
  fornecedores: 'carregarFornecedores',
  cardapio: 'carregarProdutos',
  pedidos: 'carregarPedidos',
  mesas: 'carregarMesas',
  'config-usuarios': 'carregarUsuarios'
};

function setTableBody(sectionId, rows, errorMsg) {
  const tbody = document.querySelector(`#${sectionId} .data-table tbody`);
  if (!tbody) return;
  if (!rows || rows.length === 0) {
    const cols = tbody.closest('table').querySelectorAll('th').length;
    if (errorMsg) {
      const fn = _sectionLoaderNames[sectionId];
      const retryBtn = fn
        ? `<button onclick="${fn}()" style="margin-left:12px;padding:4px 12px;border:1px solid #dc2626;background:#fff;color:#dc2626;border-radius:6px;cursor:pointer;font-size:13px">Tentar novamente</button>`
        : '';
      tbody.innerHTML = `<tr><td colspan="${cols}" style="text-align:center;color:#dc2626;padding:20px">&#9888; ${errorMsg}${retryBtn}</td></tr>`;
    } else {
      tbody.innerHTML = `<tr><td colspan="${cols}" style="text-align:center;color:#94a3b8">Nenhum registro encontrado</td></tr>`;
    }
    return;
  }
  tbody.innerHTML = rows.join('');
}

function adicionarLinhaCliente(c) {
  const tbody = document.querySelector('#clientes .data-table tbody');
  if (!tbody) return;
  const placeholder = tbody.querySelector('td[colspan]');
  if (placeholder) tbody.innerHTML = '';
  tbody.insertAdjacentHTML('beforeend', buildLinhaCliente(c));
  applyToolbarFilters('clientes');
}

function buildLinhaCliente(c) {
  return `<tr>
    <td><input type="checkbox" /></td>
    <td><strong>${escapeHtml(displayCode(c, 'CLI'))}</strong></td>
    <td><strong>${escapeHtml(c.nome)}</strong></td>
    <td>${escapeHtml(c.email || '-')}</td>
    <td>${escapeHtml(c.telefone || '-')}</td>
    <td>${Number(c.totalPedidos || 0)}</td><td>${formatCurrency(c.totalGasto || 0)}</td>
    <td><span class="badge badge-active">${c.ativo ? 'Ativo' : 'Inativo'}</span></td>
    <td>${formatDate(c.criadoEm)}</td>
    <td>
      <button class="btn-icon btn-icon-view" title="Ver perfil" onclick="verPerfilCliente(${c.id})"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="5.5" r="2.5"/><path d="M3 13.5c0-2.5 2.2-4 5-4s5 1.5 5 4"/></svg></button>
      <button class="btn-icon btn-icon-edit" title="Editar" data-crud-action="edit" onclick="editarCliente(${c.id})"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 2.5l2 2L5 13l-2.5.5.5-2.5z"/></svg></button>
      <button class="btn-icon btn-icon-delete" title="Excluir" data-crud-action="delete" onclick="excluirCliente(${c.id})"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 4 14 4"/><path d="M5 4V2h6v2"/><path d="M13 4l-1 10H4L3 4"/><line x1="6" y1="7" x2="6" y2="11"/><line x1="10" y1="7" x2="10" y2="11"/></svg></button>
    </td>
  </tr>`;
}

function carregarClientes() {
  showTableSkeleton('clientes');
  getJson('/clientes')
    .then(list => {
      window.__clientes = list || [];
      setTableBody('clientes', window.__clientes.map(buildLinhaCliente));
      applyToolbarFilters('clientes');
    })
    .catch((err) => {
      const msg = err.message || 'Erro ao carregar clientes.';
      setTableBody('clientes', [], msg);
      console.error('[clientes]', err);
    });
}

function adicionarLinhaFuncionario(f) {
  const tbody = document.querySelector('#funcionarios .data-table tbody');
  if (!tbody) return;
  const placeholder = tbody.querySelector('td[colspan]');
  if (placeholder) tbody.innerHTML = '';
  tbody.insertAdjacentHTML('beforeend', buildLinhaFuncionario(f));
  applyToolbarFilters('funcionarios');
}

function buildLinhaFuncionario(f) {
  return `<tr>
    <td><strong>${escapeHtml(displayCode(f, 'FUN'))}</strong></td>
    <td><strong>${escapeHtml(f.nome)}</strong></td>
    <td><span class="badge badge-info">${escapeHtml(f.cargo)}</span></td>
    <td>${escapeHtml(f.telefone || '-')}</td>
    <td>${f.salario ? formatCurrency(f.salario) : '-'}</td>
    <td><span class="badge badge-active">${f.ativo ? 'Ativo' : 'Inativo'}</span></td>
    <td>${formatDate(f.criadoEm)}</td>
    <td>${isGerenteRole() ? `
      <button class="btn-icon btn-icon-edit" title="Editar" data-crud-action="edit" onclick="editarFuncionario(${f.id})"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 2.5l2 2L5 13l-2.5.5.5-2.5z"/></svg></button>
      <button class="btn-icon btn-icon-delete" title="Excluir" data-crud-action="delete" onclick="excluirFuncionario(${f.id})"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 4 14 4"/><path d="M5 4V2h6v2"/><path d="M13 4l-1 10H4L3 4"/><line x1="6" y1="7" x2="6" y2="11"/><line x1="10" y1="7" x2="10" y2="11"/></svg></button>
    ` : '-'}</td>
  </tr>`;
}

function carregarFuncionarios() {
  showTableSkeleton('funcionarios');
  getJson('/funcionarios')
    .then(list => {
      window.__funcionarios = list || [];
      setTableBody('funcionarios', window.__funcionarios.map(buildLinhaFuncionario));
      applyToolbarFilters('funcionarios');
    })
    .catch((err) => {
      const msg = err.message || 'Erro ao carregar funcionários.';
      setTableBody('funcionarios', [], msg);
      console.error('[funcionarios]', err);
    });
}

function adicionarLinhaFornecedor(f) {
  const tbody = document.querySelector('#fornecedores .data-table tbody');
  if (!tbody) return;
  const placeholder = tbody.querySelector('td[colspan]');
  if (placeholder) tbody.innerHTML = '';
  tbody.insertAdjacentHTML('beforeend', buildLinhaFornecedor(f));
  applyToolbarFilters('fornecedores');
}

function buildLinhaFornecedor(f) {
  return `<tr>
    <td><strong>${escapeHtml(displayCode(f, 'FOR'))}</strong></td>
    <td><strong>${escapeHtml(f.razaoSocial)}</strong></td>
    <td>${escapeHtml(f.telefone || '-')}</td>
    <td>${escapeHtml(f.email || '-')}</td>
    <td>${escapeHtml(f.cidade ? [f.cidade, f.uf].filter(Boolean).join(' - ') : '-')}</td>
    <td><span class="badge badge-active">${f.ativo ? 'Ativo' : 'Inativo'}</span></td>
    <td>${formatDate(f.criadoEm)}</td>
    <td>
      <button class="btn-icon btn-icon-edit" title="Editar" data-crud-action="edit" onclick="editarFornecedor(${f.id})"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 2.5l2 2L5 13l-2.5.5.5-2.5z"/></svg></button>
      <button class="btn-icon btn-icon-delete" title="Excluir" data-crud-action="delete" onclick="excluirFornecedor(${f.id})"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 4 14 4"/><path d="M5 4V2h6v2"/><path d="M13 4l-1 10H4L3 4"/><line x1="6" y1="7" x2="6" y2="11"/><line x1="10" y1="7" x2="10" y2="11"/></svg></button>
    </td>
  </tr>`;
}

function carregarFornecedores() {
  showTableSkeleton('fornecedores');
  getJson('/fornecedores')
    .then(list => {
      window.__fornecedores = list || [];
      setTableBody('fornecedores', window.__fornecedores.map(buildLinhaFornecedor));
      applyToolbarFilters('fornecedores');
    })
    .catch((err) => {
      const msg = err.message || 'Erro ao carregar fornecedores.';
      setTableBody('fornecedores', [], msg);
      console.error('[fornecedores]', err);
    });
}

function adicionarLinhaProduto(p) {
  const tbody = document.querySelector('#cardapio .data-table tbody');
  if (!tbody) return;
  const placeholder = tbody.querySelector('td[colspan]');
  if (placeholder) tbody.innerHTML = '';
  tbody.insertAdjacentHTML('beforeend', buildLinhaProduto(p));
  applyToolbarFilters('cardapio');
}

function buildLinhaProduto(p) {
  return `<tr>
    <td><strong>${escapeHtml(displayCode(p, 'PRO'))}</strong></td>
    <td><strong${p.esgotado ? ' class="produto-esgotado-nome"' : ''}>${escapeHtml(p.nome)}</strong>${p.esgotado
      ? `<small class="produto-esgotado-motivo">${escapeHtml(['Indisponível', p.motivoEsgotado].filter(Boolean).join(' · '))}</small>`
      : ''}</td>
    <td>${escapeHtml(getCategoryLabel(p.idCategoria))}</td>
    <td>${formatCurrency(p.preco)}</td>
    <td>${p.tempoPreparo ? `${p.tempoPreparo} min` : '-'}</td>
    <td><span class="badge ${p.destaque ? 'badge-info' : 'badge-warning'}">${p.destaque ? 'Sim' : 'Não'}</span></td>
    <td><span class="badge badge-active">${p.ativo !== false ? 'Sim' : 'Não'}</span></td>
    <td>${formatDate(p.criadoEm)}</td>
    <td>
      <button class="btn-icon btn-icon-edit" title="Editar" data-crud-action="edit" onclick="editarProduto(${p.id})"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 2.5l2 2L5 13l-2.5.5.5-2.5z"/></svg></button>
      <button class="btn-icon btn-icon-delete" title="Excluir" data-crud-action="delete" onclick="excluirProduto(${p.id})"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 4 14 4"/><path d="M5 4V2h6v2"/><path d="M13 4l-1 10H4L3 4"/><line x1="6" y1="7" x2="6" y2="11"/><line x1="10" y1="7" x2="10" y2="11"/></svg></button>
    </td>
  </tr>`;
}

async function carregarProdutos() {
  showTableSkeleton('cardapio');
  try {
    await carregarCategorias();
    const list = await getJson('/produtos');
    window.__produtos = list || [];
    setTableBody('cardapio', window.__produtos.map(buildLinhaProduto));
    applyToolbarFilters('cardapio');
  } catch (err) {
    const msg = err.message || 'Erro ao carregar produtos.';
    setTableBody('cardapio', [], msg);
    console.error('[cardapio]', err);
  }
}

window.editarCliente = function(id) {
  const cliente = (window.__clientes || []).find((item) => item.id === id);
  const form = document.getElementById('addClientForm');
  if (!cliente || !form) return;

  resetCrudForm(form, 'addClientModal');
  form.querySelector('[name="id"]').value = cliente.id;
  form.querySelector('[name="codigo"]').value = cliente.codigo || '';
  const isCnpj = onlyDigits(cliente.cpf).length === 14;
  form.querySelector('[name="tipoPessoa"]').value = isCnpj ? 'juridica' : 'fisica';
  configureClientPersonType(form);
  form.querySelector('[name="name"]').value = cliente.nome || '';
  form.querySelector('[name="email"]').value = cliente.email || '';
  form.querySelector('[name="cpf"], [name="cnpj"]').value = isCnpj ? formatCnpj(cliente.cpf) : formatCpf(cliente.cpf);
  const phones = splitPhone(cliente.telefone);
  form.querySelector('[name="phone"]').value = phones.phone;
  form.querySelector('[name="phone2"]').value = phones.phone2;
  form.querySelector('[name="address"]').value = cliente.endereco || '';
  setModalMode(form, 'addClientModal', true);
  window.openModal('addClientModal');
};

window.excluirCliente = async function(id) {
  const cliente = (window.__clientes || []).find((item) => item.id === id);
  if (!cliente) return;
  const ok = await showConfirmModal('Excluir cliente?', `Esta ação não pode ser desfeita.<br>Deseja excluir <strong>${cliente.nome}</strong>?`);
  if (!ok) return;
  deleteJson(`/clientes/${id}`)
    .then(() => { showToast('Cliente excluído com sucesso!', 'success'); carregarClientes(); })
    .catch((err) => showToast(err.message || 'Erro ao excluir cliente.'));
};

// =============================================
// PERFIL DO CLIENTE (histórico de compras)
// =============================================

function textoPerfilCliente(id, valor) {
  const el = document.getElementById(id);
  if (el) el.textContent = valor;
}

window.verPerfilCliente = async function(id) {
  const cliente = (window.__clientes || []).find((item) => item.id === id);
  const carregando = document.getElementById('clientePerfilCarregando');
  const dados = document.getElementById('clientePerfilDados');
  const vazio = document.getElementById('clientePerfilVazio');
  const selo = document.getElementById('clientePerfilSelo');
  if (!carregando || !dados || !vazio || !selo) return;

  textoPerfilCliente('clientePerfilNome', cliente?.nome || 'Cliente');
  textoPerfilCliente('clientePerfilCodigo', cliente ? displayCode(cliente, 'CLI') : '');
  carregando.textContent = 'Carregando perfil...';
  carregando.hidden = false;
  dados.hidden = true;
  vazio.hidden = true;
  selo.hidden = true;
  destroyChart('clientePerfilChart');
  window.openModal('clientePerfilModal');

  try {
    const resumo = await getJson(`/clientes/${id}/resumo`);
    renderPerfilCliente(resumo);
  } catch (err) {
    carregando.textContent = err.message || 'Erro ao carregar o perfil do cliente.';
    console.error('[clientes] perfil', err);
  }
};

function renderPerfilCliente(resumo) {
  const carregando = document.getElementById('clientePerfilCarregando');
  const dados = document.getElementById('clientePerfilDados');
  const vazio = document.getElementById('clientePerfilVazio');
  const selo = document.getElementById('clientePerfilSelo');

  textoPerfilCliente('clientePerfilNome', resumo.nome);
  textoPerfilCliente('clientePerfilCodigo', resumo.codigo);
  carregando.hidden = true;
  // Selo: 5 pedidos ou mais nos últimos 30 dias (regra do backend).
  selo.hidden = !resumo.clienteFrequente;
  selo.title = `${resumo.pedidosUltimos30Dias} pedido(s) nos últimos 30 dias`;

  if (!resumo.totalPedidos) {
    vazio.hidden = false;
    dados.hidden = true;
    return;
  }

  vazio.hidden = true;
  dados.hidden = false;
  textoPerfilCliente('clientePerfilGasto', formatCurrency(resumo.totalGasto));
  textoPerfilCliente('clientePerfilPedidos', String(resumo.totalPedidos));
  textoPerfilCliente('clientePerfilPeriodo', `Primeira compra ${formatDate(resumo.primeiraCompra)} · última ${formatDate(resumo.ultimaCompra)}`);
  textoPerfilCliente('clientePerfilTicket', formatCurrency(resumo.ticketMedio));
  textoPerfilCliente('clientePerfilPrato', resumo.pratoMaisPedido?.nome || '—');
  textoPerfilCliente('clientePerfilPratoQtd', resumo.pratoMaisPedido
    ? `${Number(resumo.pratoMaisPedido.quantidade)} unidade(s) pedida(s)`
    : 'Nenhum item registrado');

  const tbody = document.getElementById('clientePerfilPedidosBody');
  if (tbody) {
    tbody.innerHTML = (resumo.ultimosPedidos || []).map((p) => {
      const quando = new Date(p.dataHora);
      const data = `${quando.toLocaleDateString('pt-BR')} ${quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
      const itens = (p.itens || []).map((i) => `${i.quantidade}x ${escapeHtml(i.nomeProduto)}`).join(', ') || '-';
      return `<tr>
        <td style="white-space:nowrap">${data}</td>
        <td>${escapeHtml(pedidoOrigemLabel(p))}</td>
        <td style="font-size:12px;color:#64748b">${itens}</td>
        <td><strong>${formatCurrency(p.valorTotal)}</strong></td>
        <td><span class="badge ${pedidoBadgeClass[p.status] || 'badge-info'}">${escapeHtml(pedidoStatusLabel[p.status] || p.status)}</span></td>
      </tr>`;
    }).join('');
  }

  renderClientePerfilChart(resumo.gastoPorMes || []);
}

function renderClientePerfilChart(gastoPorMes) {
  if (!hasChartLibrary()) return;
  const canvas = document.getElementById('clientePerfilChart');
  if (!canvas) return;
  destroyChart('clientePerfilChart');

  _charts['clientePerfilChart'] = new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: {
      labels: gastoPorMes.map((m) => m.label),
      datasets: [{
        label: 'Gasto (R$)',
        data: gastoPorMes.map((m) => Number(m.valor || 0)),
        backgroundColor: '#2563eb',
        borderRadius: 6,
        borderSkipped: false,
        maxBarThickness: 32
      }]
    },
    options: currencyTooltipOptions()
  });
}

window.editarFuncionario = function(id) {
  const funcionario = (window.__funcionarios || []).find((item) => item.id === id);
  const form = document.getElementById('addFunctForm');
  if (!funcionario || !form) return;

  resetCrudForm(form, 'addFunctModal');
  form.querySelector('[name="id"]').value = funcionario.id;
  form.querySelector('[name="codigo"]').value = funcionario.codigo || '';
  form.querySelector('[name="name"]').value = funcionario.nome || '';
  form.querySelector('[name="cpf"]').value = formatCpf(funcionario.cpf || '');
  form.querySelector('[name="phone"]').value = funcionario.telefone || '';
  form.querySelector('[name="role"]').value = funcionario.cargo || 'Atendente';
  form.querySelector('[name="salary"]').value = funcionario.salario ? formatCurrencyInput(floatToInputDigits(funcionario.salario)) : '';
  setModalMode(form, 'addFunctModal', true);
  window.openModal('addFunctModal');
};

window.excluirFuncionario = async function(id) {
  const funcionario = (window.__funcionarios || []).find((item) => item.id === id);
  if (!funcionario) return;
  const ok = await showConfirmModal('Excluir funcionário?', `Esta ação não pode ser desfeita.<br>Deseja excluir <strong>${funcionario.nome}</strong>?`);
  if (!ok) return;
  deleteJson(`/funcionarios/${id}`)
    .then(() => { showToast('Funcionário excluído com sucesso!', 'success'); carregarFuncionarios(); })
    .catch((err) => showToast(err.message || 'Erro ao excluir funcionário.'));
};

window.editarFornecedor = function(id) {
  const fornecedor = (window.__fornecedores || []).find((item) => item.id === id);
  const form = document.getElementById('addSupplierForm');
  if (!fornecedor || !form) return;

  resetCrudForm(form, 'addSupplierModal');
  form.querySelector('[name="id"]').value = fornecedor.id;
  form.querySelector('[name="codigo"]').value = fornecedor.codigo || '';
  form.querySelector('[name="company"]').value = fornecedor.razaoSocial || '';
  form.querySelector('[name="cnpj"]').value = formatCnpj(fornecedor.cnpj || '');
  form.querySelector('[name="specialty"]').value = fornecedor.especialidade || '';
  form.querySelector('[name="email"]').value = fornecedor.email || '';
  form.querySelector('[name="cep"]').value = fornecedor.cep || '';
  form.querySelector('[name="address"]').value = fornecedor.endereco || '';
  form.querySelector('[name="complemento"]').value = fornecedor.complemento || '';
  form.querySelector('[name="bairro"]').value = fornecedor.bairro || '';
  form.querySelector('[name="cidade"]').value = fornecedor.cidade || '';
  form.querySelector('[name="uf"]').value = fornecedor.uf || '';
  const phones = splitPhone(fornecedor.telefone);
  form.querySelector('[name="phone"]').value = phones.phone;
  form.querySelector('[name="phone2"]').value = phones.phone2;
  setModalMode(form, 'addSupplierModal', true);
  window.openModal('addSupplierModal');
};

window.excluirFornecedor = async function(id) {
  const fornecedor = (window.__fornecedores || []).find((item) => item.id === id);
  if (!fornecedor) return;
  const ok = await showConfirmModal('Excluir fornecedor?', `Esta ação não pode ser desfeita.<br>Deseja excluir <strong>${fornecedor.razaoSocial}</strong>?`);
  if (!ok) return;
  deleteJson(`/fornecedores/${id}`)
    .then(() => { showToast('Fornecedor excluído com sucesso!', 'success'); carregarFornecedores(); })
    .catch((err) => showToast(err.message || 'Erro ao excluir fornecedor.'));
};

window.editarProduto = function(id) {
  const produto = (window.__produtos || []).find((item) => item.id === id);
  const form = document.getElementById('addDishForm');
  if (!produto || !form) return;

  resetCrudForm(form, 'addDishModal');
  form.querySelector('[name="id"]').value = produto.id;
  form.querySelector('[name="codigo"]').value = produto.codigo || '';
  form.querySelector('[name="name"]').value = produto.nome || '';
  form.querySelector('[name="category"]').value = String(produto.idCategoria || 1);
  form.querySelector('[name="price"]').value = produto.preco ? formatCurrencyInput(floatToInputDigits(produto.preco)) : '';
  form.querySelector('[name="unitCost"]').value = produto.custoUnitario != null ? formatCurrencyInput(floatToInputDigits(produto.custoUnitario)) : '';
  form.querySelector('[name="targetMargin"]').value = produto.margemDesejada != null ? String(produto.margemDesejada) : '';
  atualizarPrecoVendaProduto();
  form.querySelector('[name="prepTime"]').value = produto.tempoPreparo || '';
  form.querySelector('[name="description"]').value = produto.descricao || '';
  form.querySelector('[name="available"]').checked = produto.ativo !== false;
  form.querySelector('[name="featured"]').checked = produto.destaque === true;
  setModalMode(form, 'addDishModal', true);
  window.openModal('addDishModal');
  window.__produtoAtivoId = id;
  const secFT = document.getElementById('fichaTecnicaSection');
  if (secFT) secFT.style.display = 'block';
  const formFT = document.getElementById('fichaTecnicaForm');
  if (formFT) formFT.style.display = 'none';
  carregarFichaTecnica(id);
};

window.excluirProduto = async function(id) {
  const produto = (window.__produtos || []).find((item) => item.id === id);
  if (!produto) return;
  const ok = await showConfirmModal('Excluir item do cardápio?', `Esta ação não pode ser desfeita.<br>Deseja excluir <strong>${produto.nome}</strong>?`);
  if (!ok) return;
  deleteJson(`/produtos/${id}`)
    .then(() => { showToast('Item excluído com sucesso!', 'success'); carregarProdutos(); })
    .catch((err) => showToast(err.message || 'Erro ao excluir item.'));
};

// =============================================
// FICHA TECNICA (INSUMOS DO PRODUTO)
// =============================================

window.__produtoAtivoId = null;

function carregarFichaTecnica(produtoId) {
  const lista = document.getElementById('fichaTecnicaLista');
  if (!lista) return;
  lista.textContent = 'Carregando...';
  getJson(`/produtos/${produtoId}/insumos`)
    .then((vinculosList) => renderFichaTecnica(vinculosList || []))
    .catch(() => { lista.textContent = 'Erro ao carregar ficha técnica.'; });
}

function renderFichaTecnica(vinculosList) {
  const lista = document.getElementById('fichaTecnicaLista');
  if (!lista) return;
  if (!vinculosList.length) {
    lista.innerHTML = '<span style="color:#94a3b8">Nenhum insumo vinculado.</span>';
    return;
  }
  lista.innerHTML = vinculosList.map((v) => `
    <div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #f1f5f9">
      <span>${escapeHtml(v.nomeInsumo)} <small style="color:#94a3b8">(${Number(v.quantidade).toFixed(3)} ${escapeHtml(v.unidade)})</small></span>
      <button type="button" class="btn-icon btn-icon-delete" title="Remover" onclick="removerVinculoInsumo(${v.insumoId}, '${escapeHtml(v.nomeInsumo)}')">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 4 14 4"/><path d="M5 4V2h6v2"/><path d="M13 4l-1 10H4L3 4"/></svg>
      </button>
    </div>
  `).join('');
}

window.abrirAdicionarInsumo = function() {
  const form = document.getElementById('fichaTecnicaForm');
  if (form) form.style.display = 'block';
  const select = document.getElementById('ftInsumoSelect');
  if (!select) return;

  const populate = (list) => {
    select.innerHTML = list.length
      ? list.map((i) => `<option value="${i.id}">${escapeHtml(i.nome)} (${escapeHtml(i.unidade)})</option>`).join('')
      : '<option value="">Nenhum insumo cadastrado</option>';
  };

  if (window.__insumos && window.__insumos.length) {
    populate(window.__insumos);
  } else {
    select.innerHTML = '<option value="">Carregando...</option>';
    getJson('/insumos')
      .then((list) => { window.__insumos = list || []; populate(window.__insumos); })
      .catch(() => { select.innerHTML = '<option value="">Erro ao carregar insumos</option>'; });
  }
};

window.salvarVinculoInsumo = async function() {
  const produtoId = window.__produtoAtivoId;
  if (!produtoId) return;
  const insumoId = Number(document.getElementById('ftInsumoSelect')?.value);
  const quantidade = Number(document.getElementById('ftQuantidade')?.value);
  if (!insumoId || !quantidade || quantidade < 0.001) {
    showToast('Selecione um insumo e informe a quantidade (mínimo 0.001).');
    return;
  }
  try {
    await postJson(`/produtos/${produtoId}/insumos`, { insumoId, quantidade });
    document.getElementById('fichaTecnicaForm').style.display = 'none';
    document.getElementById('ftQuantidade').value = '';
    carregarFichaTecnica(produtoId);
  } catch (err) {
    showToast(err.message || 'Erro ao adicionar insumo.');
  }
};

window.removerVinculoInsumo = async function(insumoId, nome) {
  const produtoId = window.__produtoAtivoId;
  if (!produtoId) return;
  const ok = await showConfirmModal('Remover insumo?', `Deseja remover <strong>${nome}</strong> desta ficha técnica?`);
  if (!ok) return;
  deleteJson(`/produtos/${produtoId}/insumos/${insumoId}`)
    .then(() => { showToast('Insumo removido.', 'success'); carregarFichaTecnica(produtoId); })
    .catch((err) => showToast(err.message || 'Erro ao remover insumo.'));
};

function carregarMesas() {
  getJson('/mesas')
    .then((mesas) => {
      saveTables((mesas || []).map(mesaApiToTable));
      renderTables();
    })
    .catch((err) => {
      console.error('[mesas]', err);
      showToast(err.message || 'Erro ao carregar mesas.');
      renderTables();
    });
}

function buildLinhaPedido(p) {
  const qtd = p.itens ? p.itens.reduce((s, i) => s + (i.quantidade || 0), 0) : '-';
  const encerradoEm = p.status === 'CANCELADO' ? p.canceladoEm : p.status === 'ENTREGUE' ? p.entregueEm : null;
  const evento = p.status === 'CANCELADO' ? 'Cancelado' : 'Entregue';
  const dataPedido = p.dataHora ? new Date(p.dataHora).toLocaleString('pt-BR') : '-';
  const dataExibida = encerradoEm
    ? `<span>${evento}: ${new Date(encerradoEm).toLocaleString('pt-BR')}</span><small class="order-created-date">Pedido: ${dataPedido}</small>`
    : dataPedido;
  return `<tr>
    <td><strong>#${p.id}</strong></td>
    <td>${pedidoOrigemLabel(p)}</td>
    <td>${escapeHtml(p.clienteNome || '-')}</td>
    <td>${dataExibida}</td>
    <td>${qtd} item(s)</td>
    <td>${formatCurrency(p.valorTotal)}</td>
    <td>${pedidoStatusBadge(p.status)} ${p.urgente ? '<strong class="order-urgent-label">Urgente</strong>' : ''}</td>
    <td>-</td>
    <td><button class="btn-small" type="button" onclick="abrirDetalhesPedido(${p.id})">Ver</button></td>
  </tr>`;
}

window.abrirDetalhesPedido = function(id) {
  openModal('orderDetailsModal');
  const content = document.getElementById('orderDetailsContent');
  content.innerHTML = '<div class="modal-description">Carregando pedido...</div>';

  getJson(`/pedidos/${id}`)
    .then(p => {
      const itens = (p.itens || []).map(i => `
        <tr>
          <td>${escapeHtml(i.nomeProduto || '-')}</td>
          <td style="text-align:center">${i.quantidade}</td>
          <td style="text-align:right">${formatCurrency(i.precoUnitario)}</td>
          <td style="text-align:right"><strong>${formatCurrency(i.subtotal)}</strong></td>
        </tr>`).join('');

      content.innerHTML = `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 16px;margin-bottom:16px;font-size:13px">
          <div><span style="color:#64748b;font-weight:600">ID</span><br/><strong>#${p.id}</strong></div>
          <div><span style="color:#64748b;font-weight:600">Origem</span><br/>${pedidoOrigemLabel(p)}</div>
          <div><span style="color:#64748b;font-weight:600">Cliente</span><br/>${escapeHtml(p.clienteNome || 'Não identificado')}</div>
          <div><span style="color:#64748b;font-weight:600">Status</span><br/>${pedidoStatusBadge(p.status)}</div>
          <div><span style="color:#64748b;font-weight:600">Pedido realizado em</span><br/>${p.dataHora ? new Date(p.dataHora).toLocaleString('pt-BR') : '-'}</div>
        </div>
        ${p.urgente ? '<p class="order-urgent-label">Urgente — prioridade no painel da cozinha</p>' : ''}
        ${p.status === 'CANCELADO' ? `<div class="order-cancellation-details"><p><strong>Cancelado em:</strong> ${p.canceladoEm ? new Date(p.canceladoEm).toLocaleString('pt-BR') : 'Horário não registrado'}</p><p><strong>Origem do cancelamento:</strong> ${escapeHtml(p.origemCancelamento || 'Origem não registrada')}</p><p><strong>Motivo:</strong> ${escapeHtml(p.motivoCancelamento || 'Motivo não registrado')}</p></div>` : ''}
        <table class="data-table" style="font-size:13px">
          <thead><tr><th>Item</th><th style="text-align:center">Qtd</th><th style="text-align:right">Unitário</th><th style="text-align:right">Subtotal</th></tr></thead>
          <tbody>${itens || '<tr><td colspan="4" style="text-align:center;color:#94a3b8">Sem itens</td></tr>'}</tbody>
        </table>
        <div style="text-align:right;margin-top:12px;font-size:15px;font-weight:700">
          Total: ${formatCurrency(p.valorTotal)}
        </div>
        ${isGerenteRole() ? `<div style="display:flex;gap:8px;margin-top:16px;justify-content:flex-end;flex-wrap:wrap">
          ${p.status === 'PRONTO' && p.numeroMesa ? `<button class="btn-primary" type="button" onclick="alterarStatusPedido(${p.id},'SERVIDO');closeModal('orderDetailsModal')">Confirmar Entrega</button>` : ''}
          ${['RECEBIDO','EM_PREPARO','PRONTO'].includes(p.status) ? `<button class="btn-secondary" style="color:#f59e0b;border-color:#fde68a" type="button" aria-pressed="${!!p.urgente}" onclick="marcarUrgente(${p.id},${!p.urgente},this)">${p.urgente ? 'Remover urgência' : 'Marcar urgente'}</button>` : ''}
          ${!['CANCELADO','ENTREGUE'].includes(p.status) ? `<button class="btn-secondary" style="color:#dc2626;border-color:#fecaca" type="button" onclick="cancelarPedido(${p.id})">Cancelar Pedido</button>` : ''}
        </div>` : ''}`;
    })
    .catch(err => {
      content.innerHTML = `<div class="modal-description" style="color:#dc2626">Erro ao carregar pedido: ${escapeHtml(err.message || 'tente novamente.')}</div>`;
    });
};

let _pedidosPage = 0;
let _pedidosRequest = 0;

function carregarPedidos(page = 0) {
  const requestId = ++_pedidosRequest;
  _pedidosPage = page;
  showTableSkeleton('pedidos');
  const params = new URLSearchParams({ page: String(page), size: '50' });
  const section = document.getElementById('pedidos');
  const date = section?.querySelector('[data-table-date]')?.value;
  const statuses = section?.querySelector('[data-table-filter]')?.selectedOptions[0]?.dataset.pedidoStatus;
  if (date) params.set('data', date);
  statuses?.split(',').forEach(status => params.append('status', status));
  for (const [param, id] of [['mesa', 'pedidosMesa'], ['cliente', 'pedidosCliente'], ['numero', 'pedidosNumero'], ['ordem', 'pedidosOrdem']]) {
    const value = document.getElementById(id)?.value.trim();
    if (value) params.set(param, value);
  }
  renderPedidosPaginacao(0, 0);
  document.getElementById('pedidosResultado').textContent = 'Buscando pedidos...';
  getJson(`/pedidos?${params}`)
    .then(data => {
      if (requestId !== _pedidosRequest) return;
      // suporta resposta paginada {content, totalPages} ou lista simples
      const list = Array.isArray(data) ? data : (data.content || []);
      const totalPages = data.totalPages ?? 1;
      setTableBody('pedidos', list.map(buildLinhaPedido));

      renderPedidosPaginacao(data.page ?? page, totalPages);
      const count = data.totalElements ?? list.length;
      document.getElementById('pedidosResultado').textContent = `${count} pedido${count === 1 ? '' : 's'} encontrado${count === 1 ? '' : 's'}`;
    })
    .catch((err) => {
      if (requestId !== _pedidosRequest) return;
      const msg = err.message || 'Erro ao carregar pedidos.';
      setTableBody('pedidos', [], msg);
      renderPedidosPaginacao(0, 0);
      document.getElementById('pedidosResultado').textContent = '';
      console.error('[pedidos]', err);
    });
}

// -- Cancelamentos ----------------------------------------------------
let _todosCancelados = [];

function carregarCancelamentos() {
  const tbody = document.getElementById('cancelTbody');
  if (tbody) tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#94a3b8;padding:24px">Carregando...</td></tr>';

  // Limpa filtros de data
  const ini = document.getElementById('cancelDataInicio');
  const fim = document.getElementById('cancelDataFim');
  const busca = document.getElementById('cancelSearchInput');
  if (ini) ini.value = '';
  if (fim) fim.value = '';
  if (busca) busca.value = '';

  getJson('/pedidos?page=0&size=200&status=CANCELADO')
    .then(raw => {
      const todos = Array.isArray(raw) ? raw : (raw.content || []);
      _todosCancelados = todos.filter(p => String(p.status).toUpperCase() === 'CANCELADO');
      renderTabelaCancelamentos(_todosCancelados);
    })
    .catch(err => {
      if (tbody) tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:#dc2626;padding:24px">Erro: ${escapeHtml(err.message)}</td></tr>`;
    });
}
window.carregarCancelamentos = carregarCancelamentos;

window.filtrarCancelamentos = function() {
  const busca = (document.getElementById('cancelSearchInput')?.value || '').toLowerCase().trim();
  const ini   = document.getElementById('cancelDataInicio')?.value;
  const fim   = document.getElementById('cancelDataFim')?.value;

  const filtrado = _todosCancelados.filter(p => {
    if (busca) {
      const origem = pedidoOrigemLabel(p).toLowerCase();
      if (!String(p.id).includes(busca) && ![origem, p.origemCancelamento, p.motivoCancelamento].filter(Boolean).join(' ').toLowerCase().includes(busca)) return false;
    }
    if (ini && p.dataHora && new Date(p.dataHora) < new Date(ini)) return false;
    if (fim && p.dataHora && new Date(p.dataHora) > new Date(fim + 'T23:59:59')) return false;
    return true;
  });
  renderTabelaCancelamentos(filtrado);
};

function renderTabelaCancelamentos(lista) {
  const tbody = document.getElementById('cancelTbody');
  if (!tbody) return;

  const total30 = lista.filter(p => {
    if (!p.dataHora) return false;
    return (Date.now() - new Date(p.dataHora).getTime()) <= 30 * 24 * 60 * 60 * 1000;
  }).length;
  const valorTotal = lista.reduce((s, p) => s + Number(p.valorTotal || 0), 0);

  const el = id => document.getElementById(id);
  if (el('cancelTotalQtd'))   el('cancelTotalQtd').textContent   = String(lista.length);
  if (el('cancelTotalValor')) el('cancelTotalValor').textContent = formatCurrency(valorTotal);
  if (el('cancelUltimos30'))  el('cancelUltimos30').textContent  = String(total30);

  if (!lista.length) {
    tbody.innerHTML = '<tr><td colspan="9" style="text-align:center;color:#94a3b8;padding:24px">Nenhum cancelamento encontrado.</td></tr>';
    return;
  }

  tbody.innerHTML = lista
    .sort((a, b) => new Date(b.canceladoEm || b.atualizadoEm || b.dataHora) - new Date(a.canceladoEm || a.atualizadoEm || a.dataHora))
    .map(p => {
      const qtd = (p.itens || []).reduce((s, i) => s + (i.quantidade || 0), 0);
      const obs = escapeHtml([p.origemCancelamento && `Origem: ${p.origemCancelamento}`, p.motivoCancelamento || p.observacoes].filter(Boolean).join(' \u00b7 ') || '-');
      return `<tr>
        <td><strong>#${p.id}</strong></td>
        <td>${pedidoOrigemLabel(p)}</td>
        <td>${escapeHtml(p.clienteNome || "-")}</td>
        <td>${p.dataHora ? new Date(p.dataHora).toLocaleString('pt-BR') : '—'}</td>
        <td>${p.canceladoEm ? new Date(p.canceladoEm).toLocaleString('pt-BR') : '-'}</td>
        <td>${qtd} item(s)</td>
        <td>${formatCurrency(p.valorTotal)}</td>
        <td style="max-width:320px;white-space:normal;overflow-wrap:anywhere" title="${obs}">${obs}</td>
        <td><button class="btn-small" type="button" onclick="abrirDetalhesPedido(${p.id})">Ver</button></td>
      </tr>`;
    }).join('');
}

function renderPedidosPaginacao(page, totalPages) {
  const section = document.getElementById('pedidos');
  if (!section || totalPages <= 1) {
    section?.querySelector('.pagination-bar')?.remove();
    return;
  }
  let bar = section.querySelector('.pagination-bar');
  if (!bar) {
    bar = document.createElement('div');
    bar.className = 'pagination-bar';
    bar.style.cssText = 'display:flex;justify-content:center;align-items:center;gap:8px;padding:12px 0;font-size:13px';
    section.querySelector('.table-container')?.after(bar);
  }
  bar.innerHTML = `
    <button class="btn-secondary" style="padding:4px 10px" ${page === 0 ? 'disabled' : ''} onclick="carregarPedidos(${page - 1})">&larr; Anterior</button>
    <span style="color:#64748b">Página ${page + 1} de ${totalPages}</span>
    <button class="btn-secondary" style="padding:4px 10px" ${page >= totalPages - 1 ? 'disabled' : ''} onclick="carregarPedidos(${page + 1})">Próxima &rarr;</button>
  `;
}

function carregarCozinha() {
  showCozinhaSkeleton();
  getJson('/pedidos/ativos').then(raw => {
  const pedidos = Array.isArray(raw) ? raw : (raw.content || []);
    const cols = {
      RECEBIDO:   document.getElementById('col-recebido'),
      EM_PREPARO: document.getElementById('col-em_preparo'),
      PRONTO:     document.getElementById('col-pronto'),
    };

    Object.values(cols).forEach(col => {
      if (!col) return;
      Array.from(col.querySelectorAll('.kitchen-card, .skeleton-card, p')).forEach(c => c.remove());
      col.querySelector('.col-count').textContent = '0';
    });

    const filtro = document.getElementById('filtroCozinha')?.value || '';
    const date = document.getElementById('filtroCozinhaData')?.value || '';
    
    Object.entries(cols).forEach(([status, col]) => {
      if (!col) return;

      if (!filtro) {
      // Todos
      col.style.display = '';
    } else {
      // Mostra somente a coluna correspondente
      col.style.display = status === filtro ? '' : 'none';
    }
    });
    const ativos = pedidos.filter(p => {
      const ativo = ['RECEBIDO', 'EM_PREPARO', 'PRONTO'].includes(p.status);

      if (!ativo) return false;
      if (date && p.dataHora?.slice(0, 10) !== date) return false;

      // Sem filtro = mostra todos
      if (!filtro) return true;

      // Mostra somente o status selecionado
      return p.status === filtro;
    });

    ativos.forEach(p => {
      const col = cols[p.status];
      if (!col) return;

      const itensTexto = p.itens && p.itens.length
        ? p.itens.map(i => `${i.quantidade}x ${i.nomeProduto}`).join(', ')
        : 'Sem itens';

      // Fluxo do KDS: RECEBIDO -> EM_PREPARO -> PRONTO; PRONTO -> SERVIDO ("Confirmar entrega").
      // ENTREGUE so no pagamento (PDV). Balcao pronto e entregue pelo Caixa (PRONTO -> ENTREGUE).
      const proximoStatus = p.status === 'PRONTO' && !p.numeroMesa
        ? null
        : { RECEBIDO: 'EM_PREPARO', EM_PREPARO: 'PRONTO', PRONTO: 'SERVIDO' }[p.status];
      const labelBotao   = { RECEBIDO: 'Iniciar Preparo', EM_PREPARO: 'Marcar Pronto', PRONTO: 'Confirmar entrega' }[p.status];

      // Calcula há quantos minutos o pedido foi criado
  // A API grava dataHora no fuso do restaurante, sem informar o offset.
  const dataPedido = p.dataHora
    ? new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(p.dataHora) ? p.dataHora : `${p.dataHora}-03:00`)
    : null;

  const minutosDecorridos = dataPedido
    ? Math.max(0, Math.floor((Date.now() - dataPedido.getTime()) / 60000))
    : 0;

  // Pega o maior tempo de preparo entre os itens do pedido
  const temposPreparo = (p.itens || [])
    .map(item => Number(item.tempoPreparo))
    .filter(tempo => Number.isFinite(tempo) && tempo > 0);

  const tempoLimite = temposPreparo.length
    ? Math.max(...temposPreparo)
    : null;
      
  // Pedido está atrasado quando ultrapassa o tempo de preparo
  const atrasado =
    p.status === 'EM_PREPARO' &&
    tempoLimite !== null &&
    minutosDecorridos > tempoLimite;
      
  const minutosAtraso = atrasado
  ? minutosDecorridos - tempoLimite
  : 0;

  const card = document.createElement('div');
      
  card.className = atrasado
    ? 'kitchen-card pedido-atrasado'
    : 'kitchen-card';
      
  card.innerHTML = `
    <div class="card-id">
      Pedido #${p.id} &bull; ${pedidoOrigemLabel(p)}
      ${atrasado ? `<span class="badge-atrasado">ATRASADO • ${minutosAtraso} min</span>`: ''}
    </div>
      
  <div class="card-items">${itensTexto}</div>

  <div class="card-time">
    ${dataPedido
  ? dataPedido.toLocaleTimeString('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: 'America/Sao_Paulo'
    })
  : ''}
  </div>

  ${proximoStatus ? `<button
    class="btn-small"
    onclick="alterarStatusPedido(${p.id}, '${proximoStatus}')"
  >
    ${labelBotao}
  </button>` : '<div class="card-time">Entrega no caixa</div>'}
`;

col.appendChild(card);

col.querySelector('.col-count').textContent =
  String(col.querySelectorAll('.kitchen-card').length);
});

    if (ativos.length === 0) {
      Object.values(cols).forEach(col => {
        if (col) col.insertAdjacentHTML('beforeend', '<p style="color:#94a3b8;font-size:14px">Nenhum pedido</p>');
      });
    }
  }).catch((err) => {
    ['col-recebido', 'col-em_preparo', 'col-pronto'].forEach(id => {
      const col = document.getElementById(id);
      if (!col) return;
      Array.from(col.querySelectorAll('.skeleton-card')).forEach(el => el.remove());
      col.insertAdjacentHTML('beforeend', '<p style="color:#94a3b8;font-size:14px">Erro ao carregar</p>');
    });
    showToast(err.message || 'Erro ao carregar cozinha.');
  });
}
// =============================================
// FILTROS DA COZINHA
// =============================================

document.addEventListener('DOMContentLoaded', () => {

  const filtroCozinha = document.getElementById('filtroCozinha');
  const btnAtualizarCozinha = document.getElementById('btnAtualizarCozinha');



  filtroCozinha?.addEventListener('change', () => {
    console.log('Status selecionado:', filtroCozinha.value);
    carregarCozinha();
  });

  btnAtualizarCozinha?.addEventListener('click', () => {
    console.log('Atualizando cozinha...');
    carregarCozinha();
  });

});

// =============================================
// INSUMOS
// =============================================

window.__insumos = [];

function carregarFornecedoresInsumo(selectedFornecedores = []) {
  const select = document.querySelector('#addInsumoForm [name="fornecedorIds"]');
  if (!select) return;
  const fornecedoresAtuais = Array.isArray(selectedFornecedores) ? selectedFornecedores : [];
  const ids = new Set(fornecedoresAtuais.map((fornecedor) => Number(
    typeof fornecedor === 'object' ? fornecedor.id : fornecedor
  )));
  select.innerHTML = '<option value="">Carregando fornecedores...</option>';
  getJson('/fornecedores')
    .then((list) => {
      window.__fornecedores = list || [];
      const ativos = window.__fornecedores.map((fornecedor) =>
        `<option value="${Number(fornecedor.id)}"${ids.has(Number(fornecedor.id)) ? ' selected' : ''}>${escapeHtml(fornecedor.razaoSocial)}</option>`
      );
      const ativosIds = new Set(window.__fornecedores.map((fornecedor) => Number(fornecedor.id)));
      const inativosVinculados = fornecedoresAtuais
        .filter((fornecedor) => typeof fornecedor === 'object' && fornecedor.ativo === false && !ativosIds.has(Number(fornecedor.id)))
        .map((fornecedor) => `<option value="${Number(fornecedor.id)}" selected disabled>${escapeHtml(fornecedor.razaoSocial)} (inativo)</option>`);
      select.innerHTML = [...ativos, ...inativosVinculados].join('')
        || '<option value="" disabled>Nenhum fornecedor cadastrado</option>';
    })
    .catch(() => {
      select.innerHTML = '<option value="" disabled>Não foi possível carregar fornecedores</option>';
    });
}

function buildLinhaInsumo(i) {
  const qtd    = Number(i.quantidadeAtual || 0);
  const minima = Number(i.quantidadeMinima || 0);
  const status = qtd <= 0
    ? '<span class="badge badge-danger">Zerado</span>'
    : qtd <= minima
      ? '<span class="badge badge-warning">Estoque baixo</span>'
      : '<span class="badge badge-active">Normal</span>';

  return `<tr>
    <td><strong>${escapeHtml(i.nome)}</strong></td>
    <td>${escapeHtml(i.unidade)}</td>
    <td>${Number(i.quantidadeAtual).toFixed(3)}</td>
    <td>${Number(i.quantidadeMinima).toFixed(3)}</td>
    <td>${formatCurrency(i.custoUnitario)}</td>
    <td>${status}</td>
    <td>${(i.fornecedores || []).length ? (i.fornecedores || []).map(f => escapeHtml(f.razaoSocial)).join(', ') : '-'}</td>
    <td>
      <button class="btn-icon btn-icon-edit" title="Editar" onclick="editarInsumo(${i.id})"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 2.5l2 2L5 13l-2.5.5.5-2.5z"/></svg></button>
      <button class="btn-icon btn-icon-delete" title="Excluir" onclick="excluirInsumo(${i.id}, '${escapeHtml(i.nome)}')"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 4 14 4"/><path d="M5 4V2h6v2"/><path d="M13 4l-1 10H4L3 4"/><line x1="6" y1="7" x2="6" y2="11"/><line x1="10" y1="7" x2="10" y2="11"/></svg></button>
    </td>
  </tr>`;
}

function carregarInsumos() {
  showTableSkeleton('insumos');
  getJson('/insumos')
    .then((list) => {
      window.__insumos = list || [];
      setTableBody('insumos', window.__insumos.map(buildLinhaInsumo));
      applyToolbarFilters('insumos');
    })
    .catch((err) => {
      const msg = err.message || 'Erro ao carregar insumos.';
      setTableBody('insumos', [], msg);
      console.error('[insumos]', err);
    });
  carregarMovimentosEstoque();
}

const ESTOQUE_TIPOS = {
  BAIXA_PEDIDO: 'Baixa do pedido',
  AJUSTE_PEDIDO: 'Ajuste do pedido',
  AJUSTE_MANUAL: 'Ajuste manual'
};

function carregarMovimentosEstoque() {
  const tbody = document.querySelector('#movimentosEstoqueTable tbody');
  if (!tbody) return;
  getJson('/insumos/movimentos?limite=15')
    .then((movimentos) => {
      if (!movimentos?.length) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#94a3b8">Nenhuma movimentação registrada</td></tr>';
        return;
      }
      tbody.innerHTML = movimentos.map((m) => {
        const quantidade = Number(m.quantidade);
        const unidade = escapeHtml(m.unidade);
        return `<tr>
          <td>${new Date(m.criadoEm).toLocaleString('pt-BR')}</td>
          <td><strong>${escapeHtml(m.insumoNome)}</strong></td>
          <td>${ESTOQUE_TIPOS[m.tipo] || escapeHtml(m.tipo)}</td>
          <td class="${quantidade < 0 ? 'estoque-saida' : 'estoque-entrada'}">${quantidade > 0 ? '+' : ''}${quantidade.toFixed(3)} ${unidade}</td>
          <td>${Number(m.saldoApos).toFixed(3)} ${unidade}</td>
          <td>${m.pedidoId ? `Pedido #${m.pedidoId}` : escapeHtml(m.motivo || '-')}</td>
          <td>${escapeHtml(m.usuarioNome || '-')}</td>
        </tr>`;
      }).join('');
    })
    .catch((err) => {
      console.error('[estoque-movimentos]', err);
      tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#dc2626">Erro ao carregar as movimentações</td></tr>';
    });
}

window.editarInsumo = function(id) {
  const insumo = (window.__insumos || []).find((item) => item.id === id);
  const form = document.getElementById('addInsumoForm');
  if (!insumo || !form) return;

  form.querySelector('[name="id"]').value = insumo.id;
  form.querySelector('[name="nome"]').value = insumo.nome || '';
  form.querySelector('[name="unidade"]').value = insumo.unidade || 'kg';
  form.querySelector('[name="quantidadeAtual"]').value = insumo.quantidadeAtual || '';
  form.querySelector('[name="quantidadeMinima"]').value = insumo.quantidadeMinima || '';
  form.querySelector('[name="custoUnitario"]').value = insumo.custoUnitario
    ? formatCurrencyInput(floatToInputDigits(insumo.custoUnitario)) : '';
  carregarFornecedoresInsumo(insumo.fornecedores || []);
  atualizarAlertaEstoqueInsumo(form);
  const header = document.querySelector('#addInsumoModal .modal-header');
  if (header) header.textContent = 'Editar Insumo';
  const submit = form.querySelector('button[type="submit"]');
  if (submit) submit.textContent = 'Atualizar';
  window.openModal('addInsumoModal');
};

window.excluirInsumo = async function(id, nome) {
  const ok = await showConfirmModal('Excluir insumo?', `Deseja excluir <strong>${nome}</strong>?`);
  if (!ok) return;
  deleteJson(`/insumos/${id}`)
    .then(() => { showToast('Insumo excluído.', 'success'); carregarInsumos(); })
    .catch((err) => showToast(err.message || 'Erro ao excluir insumo.'));
};

(function initInsumoForm() {
  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('addInsumoForm');
    if (!form) return;

    const quantidadeAtual = form.querySelector('[name="quantidadeAtual"]');
    const quantidadeMinima = form.querySelector('[name="quantidadeMinima"]');
    [quantidadeAtual, quantidadeMinima].forEach((input) => {
      input.addEventListener('input', () => atualizarAlertaEstoqueInsumo(form));
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!validateForm(form)) return;

      const fd = new FormData(form);
      const id = fd.get('id') ? Number(fd.get('id')) : null;
      const payload = {
        nome: fd.get('nome'),
        unidade: fd.get('unidade'),
        quantidadeAtual: Number(fd.get('quantidadeAtual')),
        quantidadeMinima: Number(fd.get('quantidadeMinima')),
        custoUnitario: parseCurrencyValue(fd.get('custoUnitario')) ?? Number(fd.get('custoUnitario')),
        fornecedorIds: Array.from(form.querySelector('[name="fornecedorIds"]').selectedOptions)
          .filter((option) => option.value !== '')
          .map((option) => Number(option.value)).filter(Number.isInteger)
      };

      try {
        if (id) {
          await putJson(`/insumos/${id}`, payload);
          showToast('Insumo atualizado!', 'success');
        } else {
          await postJson('/insumos', payload);
          showToast('Insumo cadastrado!', 'success');
        }
        closeModal('addInsumoModal');
        form.reset();
        form.querySelector('[name="id"]').value = '';
        carregarFornecedoresInsumo();
        atualizarAlertaEstoqueInsumo(form);
        const header = document.querySelector('#addInsumoModal .modal-header');
        if (header) header.textContent = 'Novo Insumo';
        const submit = form.querySelector('button[type="submit"]');
        if (submit) submit.textContent = 'Cadastrar';
        carregarInsumos();
      } catch (err) {
        showToast(err.message || 'Erro ao salvar insumo.');
      }
    }, true);
  });
})();

function atualizarAlertaEstoqueInsumo(form) {
  const alerta = document.getElementById('insumoEstoqueAlerta');
  if (!alerta) return;

  const atualInput = form.querySelector('[name="quantidadeAtual"]');
  const minimaInput = form.querySelector('[name="quantidadeMinima"]');
  const atual = Number(atualInput.value);
  const minima = Number(minimaInput.value);
  const abaixoDoMinimo = atualInput.value !== '' && minimaInput.value !== ''
    && Number.isFinite(atual) && Number.isFinite(minima) && atual <= minima;

  alerta.hidden = !abaixoDoMinimo;
  alerta.textContent = abaixoDoMinimo
    ? `Atenção: estoque no limite mínimo ou abaixo (${atual.toFixed(3)}; mínimo: ${minima.toFixed(3)}).`
    : '';
}

// =============================================
// CHARTS - dados reais da API
// =============================================

const CHART_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#06b6d4', '#7c3aed'];

const chartBaseOptions = {
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: {
      display: false,
      labels: { font: { family: '"Inter", sans-serif', size: 12 }, color: '#64748b', padding: 20, usePointStyle: true }
    },
    tooltip: {
      backgroundColor: '#0f172a',
      padding: 10,
      titleFont: { family: '"Inter", sans-serif', size: 12, weight: '700' },
      bodyFont: { family: '"Inter", sans-serif', size: 12 },
      callbacks: {
        label: (context) => {
          const label = context.dataset.label ? `${context.dataset.label}: ` : '';
          return `${label}${context.formattedValue}`;
        }
      }
    }
  },
  scales: {
    x: { grid: { color: '#e2e8f0' }, ticks: { color: '#64748b', font: { size: 12 }, maxRotation: 0 } },
    y: { grid: { color: '#e2e8f0' }, ticks: { color: '#64748b', font: { size: 12 }, precision: 0 } }
  }
};

function currencyTooltipOptions() {
  return {
    ...chartBaseOptions,
    plugins: {
      ...chartBaseOptions.plugins,
      tooltip: {
        ...chartBaseOptions.plugins.tooltip,
        callbacks: {
          label: (context) => `${context.dataset.label}: ${formatCurrency(context.parsed.y)}`
        }
      }
    }
  };
}

function horizontalBarOptions(unitLabel) {
  return {
    ...chartBaseOptions,
    indexAxis: 'y',
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: '#e2e8f0' },
        ticks: { color: '#64748b', font: { size: 12 }, precision: 0 }
      },
      y: {
        grid: { display: false },
        ticks: { color: '#334155', font: { size: 12, weight: '600' } }
      }
    },
    plugins: {
      ...chartBaseOptions.plugins,
      tooltip: {
        ...chartBaseOptions.plugins.tooltip,
        callbacks: {
          label: (context) => `${context.parsed.x} ${unitLabel}`
        }
      }
    }
  };
}

function hasChartLibrary() { return typeof Chart !== 'undefined'; }

// Instancias dos charts (para destruir antes de recriar)
const _charts = {};

function destroyChart(id) {
  if (_charts[id]) { _charts[id].destroy(); delete _charts[id]; }
}

function renderSalesChart(timeline, canvasId = 'salesChart') {
  if (!hasChartLibrary()) return;
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  destroyChart(canvasId);

  const labels = timeline.map((t) => t.label);
  const data   = timeline.map((t) => Number(t.valor || 0));

  _charts[canvasId] = new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: {
      labels,
      datasets: [{
        label: 'Vendas (R$)',
        data,
        backgroundColor: '#2563eb',
        borderRadius: 6,
        borderSkipped: false,
        maxBarThickness: 26
      }]
    },
    options: currencyTooltipOptions()
  });
}

function renderTableOccupancyChart(mesas) {
  if (!hasChartLibrary()) return;
  const canvas = document.getElementById('tablesOccupancyChart');
  if (!canvas) return;
  destroyChart('tablesOccupancyChart');

  const counts = (mesas || []).reduce((acc, mesa) => {
    const status = apiStatusToUiStatus(mesa.status);
    acc[status] = (acc[status] || 0) + 1;
    return acc;
  }, { disponivel: 0, reservada: 0, ocupada: 0, manutencao: 0 });

  _charts['tablesOccupancyChart'] = new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: {
      labels: ['Disponíveis', 'Reservadas', 'Ocupadas', 'Manutenção'],
      datasets: [{
        label: 'Mesas',
        data: [counts.disponivel, counts.reservada, counts.ocupada, counts.manutencao],
        backgroundColor: ['#10b981', '#f59e0b', '#2563eb', '#ef4444'],
        borderRadius: 6,
        borderSkipped: false,
        maxBarThickness: 28
      }]
    },
    options: horizontalBarOptions('mesas')
  });
}

function renderOrdersChart(statusData) {
  if (!hasChartLibrary()) return;
  const canvas = document.getElementById('ordersChart');
  if (!canvas) return;
  destroyChart('ordersChart');

  _charts['ordersChart'] = new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: {
      labels: ['Entregues', 'Em andamento', 'Cancelados'],
      datasets: [{
        label: 'Pedidos',
        data: [Number(statusData.entregues || 0), Number(statusData.emPreparo || 0), Number(statusData.cancelados || 0)],
        backgroundColor: ['#10b981', '#f59e0b', '#ef4444'],
        borderRadius: 6,
        borderSkipped: false,
        maxBarThickness: 30
      }]
    },
    options: horizontalBarOptions('pedidos')
  });
}

function renderTopDishesChart(topProdutos) {
  if (!hasChartLibrary()) return;
  const canvas = document.getElementById('topDishesChart');
  if (!canvas) return;
  destroyChart('topDishesChart');

  const top5 = topProdutos.slice(0, 5);
  _charts['topDishesChart'] = new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: {
      labels: top5.map((p) => p.nome),
      datasets: [{
        label: 'Quantidade Vendida',
        data: top5.map((p) => Number(p.quantidadeVendida || 0)),
        backgroundColor: CHART_COLORS,
        borderRadius: 6,
        borderSkipped: false,
        maxBarThickness: 28
      }]
    },
    options: horizontalBarOptions('vendidos')
  });
}

function renderProfitChart(faturamento, custo) {
  if (!hasChartLibrary()) return;
  const canvas = document.getElementById('profitChart');
  if (!canvas) return;
  destroyChart('profitChart');

  const fat    = Number(faturamento || 0);
  const cst    = Number(custo || 0);
  const lucro  = Math.max(0, fat - cst);

  _charts['profitChart'] = new Chart(canvas.getContext('2d'), {
    type: 'doughnut',
    data: {
      labels: ['Lucro', 'Custo estimado'],
      datasets: [{
        data: cst > 0 ? [lucro, cst] : [fat, 0],
        backgroundColor: ['#10b981', '#f85b15'],
        borderColor: '#fff',
        borderWidth: 2
      }]
    },
    options: {
      ...chartBaseOptions,
      // Grafico de rosca nao tem eixos.
      scales: { x: { display: false }, y: { display: false } },
      plugins: { ...chartBaseOptions.plugins, legend: { position: 'bottom', labels: { font: { family: '"Inter", sans-serif', size: 12 }, color: '#64748b', padding: 16, usePointStyle: true } } }
    }
  });
}

// Inicializa charts vazios - serao preenchidos pelas chamadas de API
window.addEventListener('load', () => {
  if (!hasChartLibrary()) return;
  // nao renderiza placeholder; aguarda dados reais
});

// =============================================
// CONFIG INTEGRACAO - localStorage
// =============================================
const INTEGRACAO_KEY    = 'dataplate:integracao';
const NOTIFICACOES_KEY  = 'dataplate:notificacoes';

function carregarIntegracao() {
  const saved = JSON.parse(localStorage.getItem(INTEGRACAO_KEY) || '{}');
  const form  = document.getElementById('formIntegracao');
  if (!form) return;
  Object.entries(saved).forEach(([k, v]) => {
    const el = form.querySelector(`[name="${k}"]`);
    if (el) el.value = v;
  });
}

function carregarNotificacoes() {
  const saved = JSON.parse(localStorage.getItem(NOTIFICACOES_KEY) || '{}');
  const form  = document.getElementById('formNotificacoes');
  if (!form) return;
  form.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
    if (cb.name in saved) cb.checked = saved[cb.name];
  });
}

(function initPreferencias() {
  document.addEventListener('DOMContentLoaded', () => {
    carregarIntegracao();
    carregarNotificacoes();

    document.getElementById('formIntegracao')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!isAdminRole()) {
        showToast('Somente o Administrador altera as integrações.', 'error');
        return;
      }
      const fd = new FormData(e.target);
      const data = {};
      fd.forEach((v, k) => { if (v) data[k] = v; });
      localStorage.setItem(INTEGRACAO_KEY, JSON.stringify(data));
      showSuccessModal('Integrações salvas!', 'As configurações foram salvas localmente.');
    });

    document.getElementById('formNotificacoes')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const data = {};
      e.target.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
        data[cb.name] = cb.checked;
      });
      localStorage.setItem(NOTIFICACOES_KEY, JSON.stringify(data));
      showSuccessModal('Preferências salvas!', 'Suas configurações de notificação foram atualizadas.');
    });
  });
})();

// Alerta de estoque baixo no dashboard
const alertaEstoqueBaixo = document.getElementById('lowStockAlert');
const cienciaEstoqueBaixo = document.getElementById('lowStockAcknowledgement');
alertaEstoqueBaixo?.addEventListener('cancel', (event) => event.preventDefault());
document.getElementById('lowStockAlertConfirm')?.addEventListener('click', () => {
  alertaEstoqueBaixo.close();
  cienciaEstoqueBaixo?.showModal();
});
document.getElementById('lowStockAcknowledgementClose')?.addEventListener('click', () => {
  cienciaEstoqueBaixo.close();
});

function mostrarAlertaEstoqueBaixo(quantidade) {
  if (!alertaEstoqueBaixo || cienciaEstoqueBaixo?.open) return;
  document.getElementById('lowStockAlertSummary').textContent = quantidade === 1
    ? '1 insumo com estoque baixo.'
    : `${quantidade} insumos com estoque baixo.`;
  if (!alertaEstoqueBaixo.open) alertaEstoqueBaixo.showModal();
}

function verificarEstoqueBaixo() {
  const prefs = JSON.parse(localStorage.getItem(NOTIFICACOES_KEY) || '{}');

  getJson('/insumos')
    .then((insumos) => {
      const criticos = (insumos || []).filter((i) => Number(i.quantidadeAtual) <= Number(i.quantidadeMinima));
      const card = document.getElementById('dashboardLowStockCard');
      const value = document.getElementById('dashboardLowStockValue');
      const detail = document.getElementById('dashboardLowStockDetail');

      if (value) value.textContent = String(criticos.length);
      if (detail) {
        detail.textContent = criticos.length
          ? `${criticos.slice(0, 2).map((item) => item.nome).join(', ')} · Ver insumos`
          : 'Todos os insumos estão em nível normal';
      }
      card?.classList.toggle('has-critical', criticos.length > 0);

      if (criticos.length && prefs.alertaEstoqueBaixo !== false) {
        mostrarAlertaEstoqueBaixo(criticos.length);
      }
    })
    .catch(() => {
      const value = document.getElementById('dashboardLowStockValue');
      const detail = document.getElementById('dashboardLowStockDetail');
      if (value) value.textContent = '-';
      if (detail) detail.textContent = 'Não foi possível consultar o estoque';
    });
}

// =============================================
// CONFIG RESTAURANTE
// =============================================

function carregarConfiguracaoRestaurante() {
  getJson('/restaurante')
    .then((data) => {
      const form = document.getElementById('formConfigRestaurante');
      if (!form) return;
      const set = (name, val) => { const el = form.querySelector(`[name="${name}"]`); if (el && val != null) el.value = val; };
      set('nomeRestaurante', data.nome);
      set('cnpjRestaurante', data.cnpj);
      set('telefoneRestaurante', data.telefone);
      set('enderecoRestaurante', data.endereco);
      set('emailRestaurante', data.email);
    })
    .catch((err) => console.error('[config-restaurante load]', err));
}

(function initConfigRestaurante() {
  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('formConfigRestaurante');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!isAdminRole()) {
        showToast('Somente o Administrador altera os dados do restaurante.');
        return;
      }
      const fd = new FormData(form);
      const payload = {
        nome: fd.get('nomeRestaurante') || '',
        cnpj: fd.get('cnpjRestaurante') || '',
        telefone: fd.get('telefoneRestaurante') || '',
        endereco: fd.get('enderecoRestaurante') || '',
        email: fd.get('emailRestaurante') || ''
      };
      try {
        await putJson('/restaurante', payload);
        showSuccessModal('Configurações salvas!', 'As informações do restaurante foram atualizadas com sucesso.');
      } catch (err) {
        showToast(err.message || 'Erro ao salvar configurações.', 'error');
      }
    });
  });
})();

// =============================================
// CONFIG USUARIOS - CRUD (rotas /api/usuarios: ADMIN todos os perfis; GERENTE so operacionais)
// =============================================

const USER_ROLE_LABEL = {
  ADMIN: 'Administrador',
  GERENTE: 'Gerente',
  FUNCIONARIO: 'Atendente',
  CAIXA: 'Caixa',
  COZINHA: 'Cozinha'
};
const USER_ROLE_CLASS = {
  ADMIN: 'badge-info',
  GERENTE: 'badge-pgto',
  FUNCIONARIO: 'badge-active',
  CAIXA: 'badge-success',
  COZINHA: 'badge-warning'
};
const USER_ROLE_MODULES = {
  ADMIN: 'Sistema, usuários e relatórios',
  GERENTE: 'Gestão, cadastros e operação',
  FUNCIONARIO: 'Atendimento (salão)',
  CAIXA: 'PDV e pagamentos',
  COZINHA: 'Cozinha'
};
// Texto do <select name="accessType"> -> role do backend
const USER_ACCESS_TYPE_TO_ROLE = {
  'Administrador': 'ADMIN',
  'Gerente': 'GERENTE',
  'Atendente': 'FUNCIONARIO',
  'Caixa': 'CAIXA',
  'Cozinha': 'COZINHA'
};
const USER_OPERATIONAL_ROLES = ['FUNCIONARIO', 'CAIXA', 'COZINHA'];

// Perfis que o usuario logado pode atribuir (RN-AC21 / RN-AC22)
function getAssignableUserRoles() {
  if (isAdminRole()) return ['ADMIN', 'GERENTE', ...USER_OPERATIONAL_ROLES];
  if (isGerenteRole()) return [...USER_OPERATIONAL_ROLES];
  return [];
}

function renderUserRoleOptions(form, currentRole = null) {
  const select = form?.querySelector('[name="accessType"]');
  if (!select) return;
  const roles = getAssignableUserRoles();
  if (currentRole && USER_ROLE_LABEL[currentRole] && !roles.includes(currentRole)) roles.unshift(currentRole);
  select.innerHTML = roles
    .map((role) => `<option value="${escapeHtml(USER_ROLE_LABEL[role])}">${escapeHtml(USER_ROLE_LABEL[role])}</option>`)
    .join('');
  if (currentRole && USER_ROLE_LABEL[currentRole]) select.value = USER_ROLE_LABEL[currentRole];
}

function getSessionUserId() {
  const id = readAdminSession()?.backendUserId;
  return id == null ? null : Number(id);
}

function isCurrentUser(u) {
  const id = getSessionUserId();
  return id != null && Number(u?.id) === id;
}

function buildLinhaUsuario(u) {
  const ativo = u.ativo !== false;
  const proprio = isCurrentUser(u);
  const toggleButton = proprio
    ? ''
    : `<button class="btn-small" type="button" onclick="alternarSituacaoUsuario(${Number(u.id)})">${ativo ? 'Inativar' : 'Ativar'}</button>`;
  const deleteButton = isAdminRole() && !proprio
    ? `<button class="btn-icon btn-icon-delete" title="Excluir" onclick="excluirUsuario(${Number(u.id)})"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 4 14 4"/><path d="M5 4V2h6v2"/><path d="M13 4l-1 10H4L3 4"/><line x1="6" y1="7" x2="6" y2="11"/><line x1="10" y1="7" x2="10" y2="11"/></svg></button>`
    : '';
  return `<tr>
    <td><strong>${escapeHtml(u.nome)}</strong>${proprio ? ' <small style="color:#64748b">(você)</small>' : ''}</td>
    <td>${escapeHtml(u.cpf ? formatCpf(u.cpf) : '-')}</td>
    <td>${escapeHtml(u.funcionarioNome || '-')}</td>
    <td><span class="badge ${USER_ROLE_CLASS[u.role] || 'badge-active'}">${escapeHtml(USER_ROLE_LABEL[u.role] || u.role || '-')}</span></td>
    <td>${escapeHtml(USER_ROLE_MODULES[u.role] || '-')}</td>
    <td><span class="badge ${ativo ? 'badge-active' : 'badge-danger'}">${ativo ? 'Ativo' : 'Inativo'}</span></td>
    <td>${escapeHtml(formatDateTime(u.ultimoAcesso))}</td>
    <td>
      <button class="btn-icon btn-icon-edit" title="Editar" onclick="editarUsuario(${Number(u.id)})"><svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 2.5l2 2L5 13l-2.5.5.5-2.5z"/></svg></button>
      ${toggleButton}
      ${deleteButton}
    </td>
  </tr>`;
}

function carregarFuncionariosUsuario(selectedId = null) {
  const select = document.querySelector('#addUserForm [name="funcionarioId"]');
  if (!select) return;
  select.innerHTML = '<option value="">Sem associação</option>';
  getJson('/funcionarios')
    .then((list) => {
      const funcionarios = list || [];
      window.__funcionarios = funcionarios;
      select.innerHTML = '<option value="">Sem associação</option>' + funcionarios.map((funcionario) =>
        `<option value="${Number(funcionario.id)}">${escapeHtml(funcionario.nome)}${funcionario.cpf ? ` · ${escapeHtml(funcionario.cpf)}` : ''}</option>`
      ).join('');
      select.value = selectedId == null ? '' : String(selectedId);
    })
    .catch(() => {
      select.innerHTML = '<option value="">Não foi possível carregar funcionários</option>';
    });
}

function carregarUsuarios() {
  showTableSkeleton('config-usuarios');
  getJson('/usuarios')
    .then((list) => {
      window.__usuarios = list || [];
      setTableBody('config-usuarios', window.__usuarios.map(buildLinhaUsuario));
    })
    .catch((err) => {
      const msg = err.message || 'Erro ao carregar usuários.';
      setTableBody('config-usuarios', [], msg);
      console.error('[usuarios]', err);
    });
}

// Tela inicial do Administrador: visao dos usuarios e perfis (sem dados operacionais)
const PAINEL_ADMIN_PERFIS = [
  { role: 'ADMIN', tela: 'Painel · Administração', resp: 'Usuários, perfis e configurações do sistema' },
  { role: 'GERENTE', tela: 'Painel · Gestão', resp: 'Cardápio, estoque, equipe, salão e relatórios' },
  { role: 'FUNCIONARIO', tela: 'Atendente', resp: 'Pedidos de mesa, reservas e entrega' },
  { role: 'CAIXA', tela: 'PDV', resp: 'Vendas, pagamentos e fechamento de contas' },
  { role: 'COZINHA', tela: 'Cozinha', resp: 'Fila de preparo dos pedidos' }
];

function carregarPainelAdministrador() {
  const setText = (id, text) => {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
  };
  const perfisTbody = document.getElementById('adminPerfisTbody');
  const usuariosTbody = document.getElementById('adminUsuariosResumoTbody');
  const ordemPerfil = Object.fromEntries(PAINEL_ADMIN_PERFIS.map((p, i) => [p.role, i]));

  getJson('/usuarios')
    .then((list) => {
      const usuarios = list || [];
      const ativos = usuarios.filter((u) => u.ativo !== false);
      const contar = (role) => ativos.filter((u) => u.role === role).length;

      setText('adminStatAtivos', String(ativos.length));
      setText('adminStatAtivosDetalhe', `${usuarios.length} usuário(s) cadastrado(s)`);
      setText('adminStatInativos', String(usuarios.length - ativos.length));
      setText('adminStatGestores', `${contar('ADMIN')} / ${contar('GERENTE')}`);

      if (perfisTbody) {
        perfisTbody.innerHTML = PAINEL_ADMIN_PERFIS.map((p) => `<tr>
          <td><span class="badge ${USER_ROLE_CLASS[p.role] || 'badge-active'}">${escapeHtml(USER_ROLE_LABEL[p.role])}</span></td>
          <td><strong>${contar(p.role)}</strong></td>
          <td>${escapeHtml(p.tela)}</td>
          <td>${escapeHtml(p.resp)}</td>
        </tr>`).join('');
      }

      if (usuariosTbody) {
        const ordenados = [...usuarios].sort((a, b) =>
          (ordemPerfil[a.role] ?? 99) - (ordemPerfil[b.role] ?? 99) || String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
        usuariosTbody.innerHTML = ordenados.length
          ? ordenados.map((u) => {
            const ativo = u.ativo !== false;
            return `<tr>
              <td><strong>${escapeHtml(u.nome)}</strong>${isCurrentUser(u) ? ' <small style="color:#64748b">(você)</small>' : ''}</td>
              <td>${escapeHtml(u.cpf ? formatCpf(u.cpf) : '-')}</td>
              <td><span class="badge ${USER_ROLE_CLASS[u.role] || 'badge-active'}">${escapeHtml(USER_ROLE_LABEL[u.role] || u.role || '-')}</span></td>
              <td>${escapeHtml(u.funcionarioNome || '-')}</td>
              <td><span class="badge ${ativo ? 'badge-active' : 'badge-danger'}">${ativo ? 'Ativo' : 'Inativo'}</span></td>
            </tr>`;
          }).join('')
          : '<tr><td colspan="5" style="text-align:center;color:#94a3b8">Nenhum usuário cadastrado</td></tr>';
      }
    })
    .catch((err) => {
      const msg = escapeHtml(err.message || 'Erro ao carregar usuários.');
      ['adminStatAtivos', 'adminStatInativos', 'adminStatGestores'].forEach((id) => setText(id, '-'));
      if (perfisTbody) perfisTbody.innerHTML = `<tr><td colspan="4" style="text-align:center;color:#dc2626">${msg}</td></tr>`;
      if (usuariosTbody) usuariosTbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#dc2626">${msg}</td></tr>`;
      console.error('[painel-admin]', err);
    });

  getJson('/funcionarios')
    .then((list) => {
      const funcionarios = list || [];
      setText('adminStatFuncionarios', String(funcionarios.filter((f) => f.ativo).length));
      setText('adminStatFuncionariosDetalhe', `${funcionarios.length} cadastrado(s) pelo Gerente`);
    })
    .catch((err) => {
      setText('adminStatFuncionarios', '-');
      console.error('[painel-admin-funcionarios]', err);
    });
}

window.abrirNovoUsuarioPainel = function() {
  navigateTo('config-usuarios');
  document.querySelector('#config-usuarios [data-open-modal="addUserModal"]')?.click();
};

window.__usuarioEditando = null;

// Volta o formulario para o modo "Novo Usuario"
function resetUserFormMode(form) {
  if (!form) return;
  window.__usuarioEditando = null;

  const idField = form.querySelector('[name="id"]');
  if (idField) idField.value = '';

  renderUserRoleOptions(form);
  const roleSelect = form.querySelector('[name="accessType"]');
  if (roleSelect) {
    roleSelect.disabled = false;
    roleSelect.title = '';
  }

  const pwField = form.querySelector('[name="temporaryPassword"]');
  if (pwField) {
    pwField.disabled = false;
    pwField.required = true;
    pwField.placeholder = pwField.dataset.originalPlaceholder || 'Senha temporária';
    pwField.value = '';
  }
  const passwordHint = document.getElementById('userPasswordHint');
  if (passwordHint) passwordHint.textContent = '';

  const header = document.querySelector('#addUserModal .modal-header');
  if (header) header.textContent = 'Novo Usuário';
  const submit = form.querySelector('button[type="submit"]');
  if (submit) submit.textContent = 'Cadastrar';
}

window.editarUsuario = function(id) {
  const u = (window.__usuarios || []).find((item) => item.id === id);
  const form = document.getElementById('addUserForm');
  if (!u || !form) {
    showToast('Usuário não encontrado. Atualize a lista e tente novamente.');
    return;
  }

  form.reset();
  window.__usuarioEditando = u;

  const idField = form.querySelector('[name="id"]');
  if (idField) idField.value = u.id;
  form.querySelector('[name="name"]').value = u.nome || '';
  form.querySelector('[name="cpf"]').value = formatCpf(u.cpf || '');
  const emailField = form.querySelector('[name="email"]');
  if (emailField) emailField.value = u.email || '';

  renderUserRoleOptions(form, u.role);
  // RN-AC23: ninguem altera o proprio perfil
  const roleSelect = form.querySelector('[name="accessType"]');
  if (roleSelect) {
    roleSelect.disabled = isCurrentUser(u);
    roleSelect.title = isCurrentUser(u) ? 'Você não pode alterar o próprio perfil.' : '';
  }
  carregarFuncionariosUsuario(u.funcionarioId);

  const pwField = form.querySelector('[name="temporaryPassword"]');
  if (pwField) {
    if (!pwField.dataset.originalPlaceholder) pwField.dataset.originalPlaceholder = pwField.placeholder;
    pwField.required = false;
    pwField.disabled = false;
    pwField.placeholder = 'Deixe em branco para manter';
  }
  const passwordHint = document.getElementById('userPasswordHint');
  if (passwordHint) passwordHint.textContent = '(opcional; mínimo de 8 caracteres)';

  const header = document.querySelector('#addUserModal .modal-header');
  if (header) header.textContent = 'Editar Usuário';
  const submit = form.querySelector('button[type="submit"]');
  if (submit) submit.textContent = 'Atualizar';
  window.openModal('addUserModal');
};

// RN-AC25: inativacao em vez de exclusao (funcionarioId omitido mantem a associacao)
window.alternarSituacaoUsuario = async function(id) {
  const u = (window.__usuarios || []).find((item) => item.id === id);
  if (!u) return;
  const ativo = u.ativo !== false;
  const ok = await showConfirmModal(
    ativo ? 'Inativar usuário?' : 'Ativar usuário?',
    `Deseja ${ativo ? 'inativar' : 'ativar'} o usuário <strong>${escapeHtml(u.nome)}</strong>?`
  );
  if (!ok) return;
  putJson(`/usuarios/${id}`, {
    nome: u.nome,
    cpf: u.cpf,
    email: u.email || null,
    role: u.role,
    ativo: !ativo
  })
    .then(() => { showToast(ativo ? 'Usuário inativado.' : 'Usuário ativado.', 'success'); carregarUsuarios(); })
    .catch((err) => showToast(err.message || 'Erro ao alterar a situação do usuário.'));
};

window.excluirUsuario = async function(id) {
  if (!isAdminRole()) {
    showToast('Gerente nao exclui usuarios; use a inativacao');
    return;
  }
  const u = (window.__usuarios || []).find((item) => item.id === id);
  const nome = u?.nome || 'este usuário';
  const ok = await showConfirmModal('Excluir usuário?', `Deseja excluir o usuário <strong>${escapeHtml(nome)}</strong>?`);
  if (!ok) return;
  deleteJson(`/usuarios/${id}`)
    .then(() => { showToast('Usuário excluído.', 'success'); carregarUsuarios(); })
    .catch((err) => showToast(err.message || 'Erro ao excluir usuário.'));
};

// Submit unico do formulario de usuario: cria (POST /usuarios) ou edita (PUT /usuarios/{id})
function initUserForm() {
  const form = document.getElementById('addUserForm');
  if (!form) return;

  renderUserRoleOptions(form);

  const pwField = form.querySelector('[name="temporaryPassword"]');
  if (pwField) {
    pwField.dataset.originalPlaceholder = pwField.placeholder;
    pwField.minLength = 8;
    pwField.maxLength = 64;
    pwField.title = 'A senha deve ter de 8 a 64 caracteres.';
  }

  // Erros de regra (400/403/409) mostram a mensagem do backend; duplicidade de CPF destaca o campo
  function mostrarErroUsuario(err, fallback) {
    const message = err?.message || fallback;
    if ([400, 403].includes(err?.status) || (err?.status === 409 && !/cpf/i.test(message))) {
      showToast(message);
      return;
    }
    mostrarErroCpf(form, message);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!validateForm(form)) return;

    const fd = new FormData(form);
    const editing = window.__usuarioEditando;
    const editingId = editing?.id ?? null;
    const role = editing && isCurrentUser(editing)
      ? editing.role
      : USER_ACCESS_TYPE_TO_ROLE[fd.get('accessType')];

    if (!role || (!getAssignableUserRoles().includes(role) && role !== editing?.role)) {
      showToast('Perfil nao permitido para o seu acesso.');
      return;
    }

    if (editingId) {
      const payload = {
        nome: fd.get('name'),
        cpf: fd.get('cpf'),
        email: fd.get('email'),
        role,
        funcionarioId: fd.get('funcionarioId') ? Number(fd.get('funcionarioId')) : null
      };
      const newPassword = String(fd.get('temporaryPassword') || '');
      if (newPassword) payload.senha = newPassword;
      putJson(`/usuarios/${editingId}`, payload)
        .then(() => {
          showToast('Usuário atualizado!', 'success');
          closeModal('addUserModal');
          form.reset();
          resetUserFormMode(form);
          carregarUsuarios();
        })
        .catch((err) => mostrarErroUsuario(err, 'Erro ao atualizar usuário.'));
      return;
    }

    const payload = {
      nome: fd.get('name'),
      cpf: fd.get('cpf'),
      email: fd.get('email'),
      senha: fd.get('temporaryPassword'),
      role,
      funcionarioId: fd.get('funcionarioId') ? Number(fd.get('funcionarioId')) : null
    };
    postJson('/usuarios', payload)
      .then(() => {
        showToast('Usuário criado com sucesso!', 'success');
        closeModal('addUserModal');
        form.reset();
        resetUserFormMode(form);
        carregarUsuarios();
      })
      .catch((err) => mostrarErroUsuario(err, 'Erro ao criar usuário.'));
  });
}
