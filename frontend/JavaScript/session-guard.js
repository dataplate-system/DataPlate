// A tela so aparece depois de o servidor confirmar identidade e perfil.
(() => {
  const key = 'dataplate:adminSession';
  const homes = { ADMIN: 'adm.html', GERENTE: 'adm.html', FUNCIONARIO: 'atendente.html', COZINHA: 'cozinha.html', CAIXA: 'pdv.html' };
  const keys = { ADMIN: 'admin', GERENTE: 'gerente', FUNCIONARIO: 'atendente', COZINHA: 'cozinha', CAIXA: 'caixa' };
  const allowed = {
    'adm.html': ['ADMIN', 'GERENTE'],
    'atendente.html': ['FUNCIONARIO', 'GERENTE'],
    'cozinha.html': ['COZINHA', 'GERENTE'],
    'pdv.html': ['CAIXA', 'GERENTE'],
    'minha-conta.html': ['ADMIN', 'GERENTE', 'FUNCIONARIO', 'COZINHA', 'CAIXA']
  };
  const page = location.pathname.split('/').pop();
  document.documentElement.style.visibility = 'hidden';
  const deny = () => { sessionStorage.removeItem(key); location.replace('adm-login.html'); };
  let session;
  try { session = JSON.parse(sessionStorage.getItem(key)); } catch (_) {}
  if (!session?.token || !allowed[page]) { deny(); return; }
  const host = location.hostname || 'localhost';
  const base = window.DATAPLATE_API_BASE_URL || localStorage.getItem('DATAPLATE_API_BASE_URL')
    || (location.port === '8081' ? '/api' : `http://${host}:8081/api`);
  window.DATAPLATE_API_BASE_URL = base;
  window.DATAPLATE_SESSION_READY = fetch(`${base}/auth/me`, { headers: { Authorization: `Bearer ${session.token}` }, signal: AbortSignal.timeout(10000) })
    .then(async response => {
      if (!response.ok) throw new Error('Sessao invalida');
      const user = await response.json();
      if (!homes[user.role]) throw new Error('Perfil invalido');
      window.DATAPLATE_CURRENT_USER = user;
      const initials = String(user.nome || '').trim().split(/\s+/).filter(Boolean)
        .slice(0, 2).map(part => part[0]).join('').toUpperCase();
      const fresh = { ...session, backendRole: user.role, userKey: keys[user.role],
        name: user.nome || session.name, initials: initials || session.initials };
      if (!allowed[page].includes(user.role) || session.backendRole !== user.role) {
        sessionStorage.setItem(key, JSON.stringify(fresh));
        location.replace(homes[user.role]);
        return;
      }
      // Nome alterado no servidor depois do login: atualiza a sessao e recarrega uma vez.
      if (fresh.name !== session.name || fresh.initials !== session.initials) {
        sessionStorage.setItem(key, JSON.stringify(fresh));
        location.reload();
        return;
      }
      document.documentElement.style.visibility = '';
    }).catch(deny);
})();
