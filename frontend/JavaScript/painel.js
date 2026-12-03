const api = window.DATAPLATE_API_BASE_URL || (location.port === '5500'
  ? `${location.protocol}//${location.hostname}:8081/api`
  : '/api');
const listaPreparo = document.getElementById('preparo');
const listaRetirada = document.getElementById('retirada');
const conexao = document.getElementById('conexaoPainel');
const mensagem = document.getElementById('mensagemPainel');
const botaoTela = document.getElementById('telaCheia');
const audio = criarAudio();
let pedidosProntosAnteriores = null;

function criarAudio() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  return Audio ? new Audio() : null;
}

function liberarAudio() {
  if (audio?.state === 'suspended') audio.resume().catch(() => {});
}

document.addEventListener('pointerdown', liberarAudio, { passive: true });
document.addEventListener('keydown', liberarAudio);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) liberarAudio();
});
liberarAudio();

async function consultar(rota) {
  const response = await fetch(`${api}${rota}`, {
    cache: 'no-store',
    signal: AbortSignal.timeout(5000)
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

function renderizarLista(lista, totalElemento, pedidos, novos = new Set()) {
  totalElemento.textContent = String(pedidos.length);
  if (!pedidos.length) {
    const vazio = document.createElement('li');
    vazio.className = 'vazio';
    vazio.textContent = 'Nenhum pedido aguardando';
    lista.replaceChildren(vazio);
    return;
  }

  lista.replaceChildren(...pedidos.map(pedido => {
    const numero = String(pedido.numeroPedido);
    const status = {
      RECEBIDO: 'Recebido',
      EM_PREPARO: 'Em preparo',
      PRONTO: 'Pronto para retirar'
    }[pedido.status] || 'Pedido';
    const item = document.createElement('li');
    item.className = 'pedido-numero';
    if (numero.length > 4) item.classList.add('numero-longo');
    item.setAttribute('aria-label', `Pedido ${numero}, ${status}`);
    const rotulo = document.createElement('span');
    rotulo.className = 'rotulo-pedido';
    rotulo.textContent = status;
    const valor = document.createElement('strong');
    valor.textContent = numero;
    item.append(rotulo, valor);
    if (novos.has(pedido.numeroPedido)) item.classList.add('recem-pronto');
    return item;
  }));
}

async function tocarAviso() {
  if (!audio) return;
  if (audio.state !== 'running') {
    try {
      await audio.resume();
    } catch {
      return;
    }
  }
  if (audio.state !== 'running') return;

  const inicio = audio.currentTime;
  [660, 880].forEach((frequencia, indice) => {
    const quando = inicio + indice * .18;
    const tom = audio.createOscillator();
    const volume = audio.createGain();
    tom.frequency.value = frequencia;
    volume.gain.setValueAtTime(.12, quando);
    volume.gain.exponentialRampToValueAtTime(.001, quando + .25);
    tom.connect(volume).connect(audio.destination);
    tom.start(quando);
    tom.stop(quando + .25);
  });
}

function mostrarConexao(online) {
  conexao.textContent = online ? 'Conectado' : 'Sem conexão';
  conexao.classList.toggle('online', online);
  conexao.classList.toggle('offline', !online);
}

async function atualizarPainel() {
  try {
    const pedidos = await consultar('/pedidos/painel');
    if (!Array.isArray(pedidos)) throw new Error('Resposta inválida do painel');

    const emPreparo = pedidos.filter(pedido => ['RECEBIDO', 'EM_PREPARO'].includes(pedido.status));
    const prontos = pedidos.filter(pedido => pedido.status === 'PRONTO');
    const numerosProntos = new Set(prontos.map(pedido => pedido.numeroPedido));
    const novosProntos = new Set(pedidosProntosAnteriores
      ? [...numerosProntos].filter(numero => !pedidosProntosAnteriores.has(numero))
      : []);

    renderizarLista(listaPreparo, document.getElementById('totalPreparo'), emPreparo);
    renderizarLista(listaRetirada, document.getElementById('totalRetirada'), prontos, novosProntos);
    pedidosProntosAnteriores = numerosProntos;
    mostrarConexao(true);
    mensagem.classList.remove('erro');
    document.getElementById('atualizadoEm').textContent =
      `Atualizado às ${new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' }).format(new Date())}`;
    if (novosProntos.size) await tocarAviso();
  } catch {
    mostrarConexao(false);
    mensagem.classList.add('erro');
    mensagem.textContent = 'Não foi possível consultar os pedidos. Tentando novamente…';
  } finally {
    window.setTimeout(atualizarPainel, 2500);
  }
}

botaoTela.hidden = !document.fullscreenEnabled;
botaoTela.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    botaoTela.textContent = 'Tela cheia indisponível';
  }
});
document.addEventListener('fullscreenchange', () => {
  botaoTela.textContent = document.fullscreenElement ? 'Sair da tela cheia' : 'Tela cheia';
});

consultar('/restaurante').then(restaurante => {
  if (restaurante.nome) document.getElementById('restaurante').textContent = restaurante.nome;
}).catch(() => {});

atualizarPainel();
