const MESA_QR_TOKEN_CONTEXT = (new URLSearchParams(window.location.search).get("mesaToken") || "").trim();
const PARAMETROS_MESA = new URLSearchParams(window.location.search);
const NUMERO_MESA_PARAMETRO = Number(PARAMETROS_MESA.get("mesaNumero"));
const MESA_MANUAL_SELECIONADA_SESSION_KEY = "mesaNumeroSelecionadaNestaSessao";
const MESA_MANUAL_NUMERO_CONTEXT = Number.isInteger(NUMERO_MESA_PARAMETRO) && NUMERO_MESA_PARAMETRO > 0
  ? NUMERO_MESA_PARAMETRO
  : null;
function chaveLocalStorage(base) {
  const contextoMesa = MESA_QR_TOKEN_CONTEXT
    ? `qr:${MESA_QR_TOKEN_CONTEXT}`
    : MESA_MANUAL_NUMERO_CONTEXT
      ? `numero:${MESA_MANUAL_NUMERO_CONTEXT}`
      : null;
  return contextoMesa ? `${base}:mesa:${contextoMesa}` : base;
}

const CARRINHO_KEY = chaveLocalStorage("carrinho");
const PEDIDO_ATIVO_KEY = chaveLocalStorage("pedidoAtivo");
const PEDIDO_ATIVO_ID_KEY = chaveLocalStorage("pedidoAtivoId");
const PEDIDO_ATIVO_TOKEN_KEY = chaveLocalStorage("pedidoAtivoToken");
const PEDIDO_SELECIONADO_STATUS_KEY = chaveLocalStorage("pedidoSelecionadoStatus");
const OBSERVACAO_PEDIDO_RASCUNHO_KEY = chaveLocalStorage("observacaoPedidoRascunho");

const botoes = document.querySelectorAll(".categorias button");
const itens = document.querySelectorAll(".item");
const searchInput = document.getElementById("search");
const API_BASE_URL = window.DATAPLATE_API_BASE_URL
  || localStorage.getItem('DATAPLATE_API_BASE_URL')
  || (() => {
  const h = window.location.hostname;
  const isLocalFile = window.location.protocol === 'file:' || !h;
  const isLocal = isLocalFile || h === 'localhost' || h === '127.0.0.1';
  if (isLocal && window.location.port === '8081') return '/api';
  if (isLocalFile) return 'http://localhost:8081/api';
  if (isLocal) return `http://${h}:8081/api`;
  // Quando o cardapio e aberto pelo IP da rede, a API esta no mesmo computador.
  // "localhost" nesse caso apontaria para o celular, e nao para o servidor.
  return `http://${h}:8081/api`;
  })();

async function readResponseBody(response) {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch (_) {
    return text;
  }
}

function extractErrorMessage(body, fallback) {
  if (!body) return fallback;
  if (typeof body === "string") return body || fallback;
  if (typeof body.detail === "string") return body.detail;
  return body.message || body.mensagem || body.erro || fallback;
}

const PEDIDOS_ACOMPANHAMENTO_KEY = chaveLocalStorage("pedidosAcompanhamento");
let pedidosAcompanhamento = (() => {
  try {
    const salvos = JSON.parse(localStorage.getItem(PEDIDOS_ACOMPANHAMENTO_KEY) || "[]");
    return Array.isArray(salvos) ? salvos.filter((pedido) => pedido?.id && pedido?.token) : [];
  } catch (_) {
    return [];
  }
})();
const pedidoLegadoId = localStorage.getItem(PEDIDO_ATIVO_ID_KEY) || "";
const pedidoLegadoToken = localStorage.getItem(PEDIDO_ATIVO_TOKEN_KEY) || "";
if (!pedidosAcompanhamento.length && localStorage.getItem(PEDIDO_ATIVO_KEY) === "true" && pedidoLegadoId && pedidoLegadoToken) {
  pedidosAcompanhamento.push({ id: pedidoLegadoId, token: pedidoLegadoToken, status: "RECEBIDO", criadoEm: Date.now() });
}
const pedidoSelecionadoSalvo = pedidosAcompanhamento.find((pedido) => String(pedido.id) === String(localStorage.getItem(PEDIDO_SELECIONADO_STATUS_KEY)));
let pedidoAtivoId = pedidoSelecionadoSalvo?.id || pedidosAcompanhamento.at(-1)?.id || pedidoLegadoId;
let pedidoAtivoToken = pedidoSelecionadoSalvo?.token || pedidosAcompanhamento.at(-1)?.token || pedidoLegadoToken;
let pedidoEmAndamento = pedidosAcompanhamento.length > 0 || localStorage.getItem(PEDIDO_ATIVO_KEY) === "true";
// Pedido salvo sem token de acesso (versao anterior) nao pode mais ser consultado
if (pedidoAtivoId && !pedidoAtivoToken) {
  localStorage.removeItem(PEDIDO_ATIVO_KEY);
  localStorage.removeItem(PEDIDO_ATIVO_ID_KEY);
  pedidoEmAndamento = false;
  pedidoAtivoId = "";
}
let pedidoStatusTimer = null;
let pedidoStatusSocket = null;
let notaSelecionadaAvaliacao = 0;

function salvarPedidosAcompanhamento() {
  localStorage.setItem(PEDIDOS_ACOMPANHAMENTO_KEY, JSON.stringify(pedidosAcompanhamento));
  pedidoEmAndamento = pedidosAcompanhamento.length > 0;
  localStorage.setItem(PEDIDO_ATIVO_KEY, String(pedidoEmAndamento));
  if (pedidoAtivoId && pedidoAtivoToken) {
    localStorage.setItem(PEDIDO_ATIVO_ID_KEY, pedidoAtivoId);
    localStorage.setItem(PEDIDO_ATIVO_TOKEN_KEY, pedidoAtivoToken);
    localStorage.setItem(PEDIDO_SELECIONADO_STATUS_KEY, pedidoAtivoId);
  } else {
    localStorage.removeItem(PEDIDO_ATIVO_ID_KEY);
    localStorage.removeItem(PEDIDO_ATIVO_TOKEN_KEY);
    localStorage.removeItem(PEDIDO_SELECIONADO_STATUS_KEY);
  }
  renderizarSeletorPedidosStatus();
}

function renderizarSeletorPedidosStatus() {
  const seletor = document.getElementById("seletorPedidoStatus");
  if (!seletor) return;
  const rotulo = document.getElementById("rotuloSeletorPedidoStatus");
  const mostrarSeletor = pedidosAcompanhamento.length > 1;
  const rotulosStatus = {
    RECEBIDO: "Recebido",
    EM_PREPARO: "Em preparo",
    PRONTO: "Pronto",
    SERVIDO: "Entregue",
    ENTREGUE: "Entregue",
    CANCELADO: "Cancelado"
  };
  seletor.replaceChildren();
  pedidosAcompanhamento.forEach((pedido) => {
    const opcao = document.createElement("option");
    opcao.value = String(pedido.id);
    const status = String(pedido.status || "RECEBIDO").toUpperCase();
    opcao.textContent = `Pedido #${pedido.id} · ${rotulosStatus[status] || "Recebido"}`;
    seletor.appendChild(opcao);
  });
  seletor.hidden = !mostrarSeletor;
  seletor.style.display = mostrarSeletor ? "block" : "none";
  if (rotulo) {
    rotulo.hidden = !mostrarSeletor;
    rotulo.style.display = mostrarSeletor ? "block" : "none";
  }
  if (pedidoAtivoId) seletor.value = String(pedidoAtivoId);
}

function selecionarPedidoStatus(pedidoId) {
  const pedido = pedidosAcompanhamento.find((item) => String(item.id) === String(pedidoId));
  if (!pedido) return;
  pedidoAtivoId = String(pedido.id);
  pedidoAtivoToken = pedido.token;
  pedidoEmAndamento = true;
  salvarPedidosAcompanhamento();
  const numero = document.getElementById("pedidoNumero");
  if (numero) numero.textContent = `Pedido #${pedidoAtivoId}`;
  notaSelecionadaAvaliacao = 0;
  document.querySelectorAll(".avaliacao-estrela").forEach((estrela) => {
    estrela.classList.remove("selecionada");
    estrela.setAttribute("aria-pressed", "false");
  });
  aplicarStatusPedidoReal(pedido.status || "RECEBIDO");
  iniciarAcompanhamentoPedidoReal();
}

document.getElementById("seletorPedidoStatus")?.addEventListener("change", (event) => {
  selecionarPedidoStatus(event.target.value);
});
if (pedidoAtivoId && pedidoAtivoToken) salvarPedidosAcompanhamento();

let categoriaAtual = "todos";

const observacaoPedidoInput = document.getElementById("observacaoPedido");
if (observacaoPedidoInput) {
  observacaoPedidoInput.value = localStorage.getItem(OBSERVACAO_PEDIDO_RASCUNHO_KEY) || "";
  observacaoPedidoInput.addEventListener("input", () => {
    localStorage.setItem(OBSERVACAO_PEDIDO_RASCUNHO_KEY, observacaoPedidoInput.value);
  });
}

let produtosCardapio = [];

function getImagemProduto(produto) {
  return produto.imagem || "../images/menu/hamburguer.jpg";
}

function getCategoriaProduto(produto) {
  return produto.idCategoria != null ? String(produto.idCategoria) : "";
}

async function carregarCategoriasCardapio() {
  const container = document.querySelector(".categorias");
  if (!container) return;
  let cats = [];
  try {
    const resp = await fetch(`${API_BASE_URL}/categorias`);
    if (resp.ok) cats = await resp.json();
  } catch (e) {
    console.error("Erro ao carregar categorias:", e);
  }
  container.innerHTML = [`<button class="ativo" data-categoria="todos">Todos</button>`]
    .concat((cats || []).map(c => `<button data-categoria="${c.id}">${escaparHtml(c.nome)}</button>`))
    .join("");
  categoriaAtual = "todos";
}

function formatarPreco(valor) {
  return "R$ " + Number(valor || 0).toFixed(2).replace(".", ",");
}

const MENSAGEM_LER_QR = "Leia o QR Code ou informe o número da mesa para fazer o pedido";
const INTERVALO_MESA_FECHADA_MS = 15000;

// A mesa do cliente vem exclusivamente do token do QR Code (RN-AC36)
let mesaQrContext = null;
localStorage.removeItem("mesaId");
localStorage.removeItem("numeroMesa");

const mesaQrToken = MESA_QR_TOKEN_CONTEXT || null;
let mesaManualNumero = MESA_MANUAL_NUMERO_CONTEXT;
let mesaQrResolucaoFalhou = false;
let timerMesaFechada = null;
let timerChamadosMesa = null;
let chamadosAbertosMesa = new Map();
const TIPOS_CHAMADO_MESA = {
  ATENDENTE: "Chamar atendente",
  CONTA: "Pedir a conta",
  AGUA: "Pedir água",
};

async function consultarMesaQr() {
  const response = await fetch(`${API_BASE_URL}/mesas/por-token/${encodeURIComponent(mesaQrToken)}`);
  const body = await readResponseBody(response);
  if (!response.ok) {
    throw new Error(extractErrorMessage(body, 'Este QR Code não identifica uma mesa ativa.'));
  }
  const mesaId = Number(body?.mesaId);
  const numero = Number(body?.numero);
  const status = String(body?.status || (body?.aberta === true ? "ocupada" : "desconhecido")).trim().toLowerCase();
  if (!(mesaId > 0) || !(numero > 0)) {
    throw new Error('A resposta da mesa vinculada ao QR Code é inválida.');
  }
  return { mesaId, numeroMesa: numero, status, aberta: body?.aberta === true };
}

// O primeiro pedido abre a mesa livre; os chamados ficam disponiveis depois.
function atualizarAvisoMesaFechada() {
  const aberta = mesaQrContext?.aberta === true;
  const aviso = document.getElementById("avisoMesaFechada");
  if (aviso) aviso.hidden = aberta;
  const tituloAviso = document.getElementById("avisoMesaTitulo");
  const descricaoAviso = document.getElementById("avisoMesaDescricao");
  if (mesaQrContext && !aberta) {
    const mesaLivre = mesaQrContext.status === "livre";
    const statusDesconhecido = mesaQrContext.status === "desconhecido";
    if (tituloAviso) {
      tituloAviso.textContent = mesaLivre ? "Mesa livre" : statusDesconhecido ? "Mesa identificada" : "Mesa indisponível";
    }
    if (descricaoAviso) {
      descricaoAviso.textContent = mesaLivre
        ? "Faça seu primeiro pedido para abrir a mesa. Chamar o atendente é opcional."
        : statusDesconhecido
          ? "Mesas livres são abertas no primeiro pedido. Se esta mesa estiver indisponível, o sistema avisará."
          : "Esta mesa não está disponível para pedidos. Fale com a equipe.";
    }
  }
  atualizarControlesChamadosMesa();
  if (!timerMesaFechada) {
    timerMesaFechada = window.setInterval(() => {
      mesaAbertaParaPedidos();
    }, INTERVALO_MESA_FECHADA_MS);
  }
  if (aberta) {
    if (!timerChamadosMesa) {
      carregarChamadosMesa();
      timerChamadosMesa = window.setInterval(carregarChamadosMesa, 3000);
    }
  } else {
    window.clearInterval(timerChamadosMesa);
    timerChamadosMesa = null;
    chamadosAbertosMesa.clear();
    atualizarControlesChamadosMesa();
  }
}

async function mesaAbertaParaPedidos() {
  try {
    mesaQrContext = await consultarMesaQr();
    atualizarAvisoMesaFechada();
  } catch (error) {
    console.error('Erro ao consultar a mesa do QR Code:', error);
    if (mesaQrContext) {
      mesaQrContext.aberta = false;
      atualizarAvisoMesaFechada();
    }
  }
  return mesaQrContext?.aberta === true;
}

const mesaQrPronto = mesaQrToken
  ? consultarMesaQr()
    .then((contexto) => {
      mesaQrContext = contexto;
      atualizarAvisoMesaFechada();
    })
    .catch((error) => {
      mesaQrResolucaoFalhou = true;
      console.error('Erro ao identificar mesa pelo QR Code:', error);
      mostrarNotificacao('erro', 'Não foi possível identificar a mesa', MENSAGEM_LER_QR);
    })
  : Promise.resolve();

function mesaQrValida() {
  return Boolean(mesaQrToken && mesaQrContext && !mesaQrResolucaoFalhou);
}

function mesaSelecionadaParaPedido() {
  return mesaQrValida() || Number.isInteger(mesaManualNumero) && mesaManualNumero > 0;
}

function atualizarControlesChamadosMesa() {
  const secao = document.getElementById("chamadosMesa");
  if (!secao) return;
  const aberta = mesaQrValida() && mesaQrContext.aberta;
  secao.hidden = !aberta;
  secao.querySelectorAll("[data-tipo-chamado]").forEach((botao) => {
    const tipo = botao.dataset.tipoChamado;
    const aberto = chamadosAbertosMesa.has(tipo);
    botao.disabled = aberto || botao.dataset.enviando === "true";
    botao.textContent = aberto ? "Chamado aberto" : TIPOS_CHAMADO_MESA[tipo];
  });
  const mensagem = document.getElementById("chamadosMesaMensagem");
  if (mensagem) {
    const ativos = [...chamadosAbertosMesa.keys()].map((tipo) => TIPOS_CHAMADO_MESA[tipo]);
    mensagem.textContent = ativos.length
      ? `A equipe foi avisada: ${ativos.join(", ")}.`
      : "A equipe será avisada.";
  }
}

async function carregarChamadosMesa() {
  if (!mesaQrValida() || !mesaQrContext.aberta) return;
  try {
    const response = await fetch(`${API_BASE_URL}/chamados/mesa?token=${encodeURIComponent(mesaQrToken)}`);
    const body = await readResponseBody(response);
    if (!response.ok) throw new Error(extractErrorMessage(body, "Não foi possível atualizar os chamados."));
    chamadosAbertosMesa = new Map((body || []).map((chamado) => [chamado.tipo, chamado]));
    atualizarControlesChamadosMesa();
  } catch (error) {
    console.error("Erro ao consultar chamados da mesa:", error);
  }
}

async function enviarChamadoMesa(botao) {
  const tipo = botao.dataset.tipoChamado;
  if (!mesaQrValida() || !mesaQrContext.aberta) {
    mostrarNotificacao("aviso", "Mesa fechada", "Os chamados ficam disponíveis somente com a mesa aberta.");
    return;
  }
  botao.dataset.enviando = "true";
  botao.disabled = true;
  botao.textContent = "Enviando...";
  try {
    const response = await fetch(
      `${API_BASE_URL}/chamados/mesa?token=${encodeURIComponent(mesaQrToken)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tipo }),
      }
    );
    const body = await readResponseBody(response);
    if (!response.ok) throw new Error(extractErrorMessage(body, "Não foi possível enviar o chamado."));
    chamadosAbertosMesa.set(tipo, body);
    atualizarControlesChamadosMesa();
    mostrarNotificacao("sucesso", TIPOS_CHAMADO_MESA[tipo], "O atendente foi avisado.");
  } catch (error) {
    mostrarNotificacao("erro", "Chamado não enviado", error.message || "Tente novamente.");
    await carregarChamadosMesa();
  } finally {
    delete botao.dataset.enviando;
    atualizarControlesChamadosMesa();
  }
}

function avisarMesaSemQr() {
  mostrarNotificacao("aviso", "Mesa não identificada", MENSAGEM_LER_QR);
}

function escaparHtml(valor) {
  const div = document.createElement("div");
  div.textContent = valor == null ? "" : String(valor);
  return div.innerHTML;
}

function escaparJsString(valor) {
  return String(valor == null ? "" : valor)
    .replace(/\\/g, "\\\\")
    .replace(/'/g, "\\'")
    .replace(/\n/g, " ");
}

function esconderTelasProduto() {
  document.querySelectorAll('[id^="telaProduto"]').forEach((tela) => {
    tela.style.display = "none";
  });
}

// BOTÃO VOLTAR
function voltarPagina() {
  esconderTelasProduto();
  const telaLista = document.getElementById("telaLista");
  if (telaLista) telaLista.style.display = "block";
  mostrarAvisoMesaSemQr();
}

// BOTÃO CARRINHO
function abrirCarrinho() {
  document.getElementById("telaLista").style.display = "none";

  // esconder todos os produtos
  esconderTelasProduto();

  document.getElementById("telaCarrinho").style.display = "block";

  carregarCarrinho();
}




// FUNÇÃO PRINCIPAL (filtra tudo junto)
function filtrar() {
  const textoBusca = searchInput.value.toLowerCase();
  const itensAtuais = document.querySelectorAll("#listaPratos .item");

  itensAtuais.forEach(item => {
    const nome = item.querySelector("h3").textContent.toLowerCase();
    const categoriaItem = item.getAttribute("data-categoria");

    const correspondeCategoria =
      categoriaAtual === "todos" || categoriaAtual === categoriaItem;

    const correspondeBusca = nome.includes(textoBusca);

    if (correspondeCategoria && correspondeBusca) {
      item.style.display = "flex";
    } else {
      item.style.display = "none";
    }
  });
}
// ABRIR PRODUTO HAMBURGER
function abrirProduto() {
  document.getElementById("telaLista").style.display = "none";
  document.getElementById("telaProduto").style.display = "block";
}

function voltarLista() {
  document.getElementById("telaProduto").style.display = "none";
  document.getElementById("telaLista").style.display = "block";
}

// ABRIR PRODUTO PASTA CARBONARA

function abrirProduto2() {
  document.getElementById("telaLista").style.display = "none";
  document.getElementById("telaProduto2").style.display = "block";
}

function voltarLista2() {
  document.getElementById("telaProduto2").style.display = "none";
  document.getElementById("telaLista").style.display = "block";
}

// ABRIR PRODUTO SALMAO

function abrirProduto3() {
  document.getElementById("telaLista").style.display = "none";
  document.getElementById("telaProduto3").style.display = "block";
}

function voltarLista3() {
  document.getElementById("telaProduto3").style.display = "none";
  document.getElementById("telaLista").style.display = "block";
}

// ABRIR PRODUTO SALADA

function abrirProduto4() {
  document.getElementById("telaLista").style.display = "none";
  document.getElementById("telaProduto4").style.display = "block";
}

function voltarLista4() {
  document.getElementById("telaProduto4").style.display = "none";
  document.getElementById("telaLista").style.display = "block";
}

// ABRIR PRODUTO BOLO DE CHOCOLATE

function abrirProduto5() {
  document.getElementById("telaLista").style.display = "none";
  document.getElementById("telaProduto5").style.display = "block";
}

function voltarLista5() {
  document.getElementById("telaProduto5").style.display = "none";
  document.getElementById("telaLista").style.display = "block";
}

// ABRIR PRODUTO TIRAMESEU

function abrirProduto6() {
  document.getElementById("telaLista").style.display = "none";
  document.getElementById("telaProduto6").style.display = "block";
}

function voltarLista6() {
  document.getElementById("telaProduto6").style.display = "none";
  document.getElementById("telaLista").style.display = "block";
}

// ABRIR PRODUTO ÁGUA

function abrirProduto7() {
  document.getElementById("telaLista").style.display = "none";
  document.getElementById("telaProduto7").style.display = "block";
}

function voltarLista7() {
  document.getElementById("telaProduto7").style.display = "none";
  document.getElementById("telaLista").style.display = "block";
}
// QUANTIDADE

function aumentarQtd(btn) {
  let qtd = btn.parentElement.querySelector(".qtd");
  qtd.innerText = parseInt(qtd.innerText) + 1;
}

function diminuirQtd(btn) {
  let qtd = btn.parentElement.querySelector(".qtd");
  if (qtd.innerText > 1)
    qtd.innerText = parseInt(qtd.innerText) - 1;
}

// CLIQUE NOS BOTÕES (delegação — botões são renderizados dinamicamente)
const categoriasContainer = document.querySelector(".categorias");
if (categoriasContainer) {
  categoriasContainer.addEventListener("click", (e) => {
    const botao = e.target.closest("button[data-categoria]");
    if (!botao) return;

    categoriasContainer.querySelectorAll("button").forEach(b => b.classList.remove("ativo"));
    botao.classList.add("ativo");

    categoriaAtual = botao.getAttribute("data-categoria");
    filtrar();
  });
}

// DIGITAÇÃO NA BUSCA
if (searchInput) {
  searchInput.addEventListener("input", filtrar);
}

// CODIGO DO CARINHO


function carregarCarrinho() {
  let carrinho = JSON.parse(localStorage.getItem(CARRINHO_KEY)) || [];

  const lista = document.getElementById("listaCarrinho");
  if (!lista) return;

  lista.innerHTML = "";

  let total = 0;

  carrinho.forEach((item, index) => {
    total += item.preco * item.quantidade;
    const esgotado = produtoEsgotado(item.produtoId);

    lista.innerHTML += `
      <div class="item${esgotado ? " is-esgotado" : ""}">
        <img src="${escaparHtml(item.imagem)}">
        <div class="info">
          <h3>${escaparHtml(item.nome)}</h3>
          <p>R$ ${item.preco}</p>
          ${esgotado ? `<span class="carrinho-esgotado">Esgotado no momento · remova para continuar</span>` : ""}
          <div class="quantidade">
            <button onclick="diminuir(${index})">-</button>
            <span>${item.quantidade}</span>
            <button onclick="aumentar(${index})">+</button>
          </div>
          ${item.quantidade > 1 ? `<button type="button" class="dividir-item" onclick="separarItemCarrinho(${index})">Separar uma unidade</button>` : ''}
        </div>
        <div class="acoes">
          <span onclick="remover(${index})"><img src="../images/ui/lixeira.png" alt="Remover"></span>
        </div>
      </div>
    `;
  });

  document.getElementById("total").innerText = "Total: R$ " + total.toFixed(2);
  atualizarBadge();
}

function separarItemCarrinho(i) {
  const carrinho = JSON.parse(localStorage.getItem(CARRINHO_KEY)) || [];
  const item = carrinho[i];
  if (!item || item.quantidade < 2) return;
  item.quantidade--;
  carrinho.splice(i + 1, 0, { ...item, quantidade: 1 });
  localStorage.setItem(CARRINHO_KEY, JSON.stringify(carrinho));
  carregarCarrinho();
}

function aumentar(i) {
  let carrinho = JSON.parse(localStorage.getItem(CARRINHO_KEY));
  carrinho[i].quantidade++;
  localStorage.setItem(CARRINHO_KEY, JSON.stringify(carrinho));
  carregarCarrinho();
  atualizarBarraFlutuante();
}

function diminuir(i) {
  let carrinho = JSON.parse(localStorage.getItem(CARRINHO_KEY));
  if (carrinho[i].quantidade > 1) {
    carrinho[i].quantidade--;
    atualizarBarraFlutuante();
  }
  localStorage.setItem(CARRINHO_KEY, JSON.stringify(carrinho));
  carregarCarrinho();
}

function remover(i) {
  let carrinho = JSON.parse(localStorage.getItem(CARRINHO_KEY));
  carrinho.splice(i, 1);
  localStorage.setItem(CARRINHO_KEY, JSON.stringify(carrinho));
  carregarCarrinho();
  atualizarBarraFlutuante();
}

carregarCarrinho();


//adição de produtos ao carrinho

function adicionarCarrinho(produtoId, nome, preco, imagem, qtd) {

  if (produtoEsgotado(produtoId)) {
    mostrarNotificacao(
      "aviso",
      "Item esgotado",
      `${nome} não está disponível no momento.`
    );
    return;
  }

  if (!produtoId || !nome || !preco || !imagem || !Number.isInteger(qtd) || qtd < 1) {

    mostrarNotificacao(
      "aviso",
      "Quantidade inválida",
      "Selecione uma quantidade válida antes de adicionar ao carrinho."
    );

    return;
  }

  let carrinho = JSON.parse(localStorage.getItem(CARRINHO_KEY)) || [];

  carrinho.push({
    produtoId: produtoId,
    nome: nome,
    preco: preco,
    imagem: imagem,
    quantidade: qtd
  });

  localStorage.setItem(CARRINHO_KEY, JSON.stringify(carrinho));

  mostrarNotificacao(
    "sucesso",
    "Carrinho atualizado",
    "Produto adicionado ao carrinho!"
  );

  // FECHA TODAS AS TELAS DE PRODUTO
  esconderTelasProduto();

  // VOLTA PARA O CARDÁPIO
  document.getElementById("telaLista").style.display = "block";

  // ATUALIZA CARRINHO
  carregarCarrinho();

  atualizarBarraFlutuante();
  atualizarBadge();
}

function voltarCarrinho() {
  document.getElementById("telaCarrinho").style.display = "none";
  document.getElementById("telaLista").style.display = "block";

  // esconder produtos
  esconderTelasProduto();

}

function voltarListaDinamica() {
  esconderTelasProduto();
  document.getElementById("telaLista").style.display = "block";
}

function abrirProdutoDinamico(produtoId) {
  const produto = produtosCardapio.find((item) => Number(item.id) === Number(produtoId));
  if (!produto) return;
  produtoDinamicoAberto = { id: Number(produto.id), esgotado: Boolean(produto.esgotado) };

  esconderTelasProduto();
  document.getElementById("telaLista").style.display = "none";

  let tela = document.getElementById("telaProdutoDinamico");
  if (!tela) {
    tela = document.createElement("div");
    tela.id = "telaProdutoDinamico";
    tela.style.display = "none";
    document.body.appendChild(tela);
  }

  const imagem = getImagemProduto(produto);
  const nome = escaparHtml(produto.nome);
  const descricao = escaparHtml(produto.descricao || "Sem descrição cadastrada.");
  tela.innerHTML = `
    <header class="topo">
      <button class="voltar" onclick="voltarListaDinamica()">←</button>
      <img src="../images/brand/logo-dataplate.png" class="logo-topo">
    </header>
    <div class="detalhe-corpo">
      <div class="topo-img${produto.esgotado ? " is-esgotado" : ""}">
        <img src="${escaparHtml(imagem)}">
        ${produto.esgotado ? `<span class="carimbo-esgotado carimbo-grande" aria-hidden="true">Esgotado</span>` : ""}
      </div>
      <div class="container${produto.esgotado ? " is-esgotado" : ""}">
        <h2>${nome}</h2>
        <p>${descricao}</p>
        <span class="preco">${formatarPreco(produto.preco)}</span>
        ${produto.esgotado ? `
        <div class="aviso-esgotado" role="status">
          <strong>Esgotado no momento</strong>
          ${produto.motivoEsgotado ? `<span>${escaparHtml(produto.motivoEsgotado)}</span>` : ""}
        </div>
        <button class="btn-carrinho" disabled>Indisponível no momento</button>` : `
        <h3>Quantidade</h3>
        <div class="quantidade">
          <button onclick="diminuirQtd(this)">-</button>
          <span class="qtd">1</span>
          <button onclick="aumentarQtd(this)">+</button>
        </div>
        <button class="btn-carrinho" onclick="adicionarCarrinho(${produto.id}, '${escaparJsString(produto.nome)}', ${Number(produto.preco || 0)}, '${escaparJsString(imagem)}', parseInt(this.closest('.container').querySelector('.qtd').innerText))">
          Adicionar ao carrinho
        </button>`}
      </div>
    </div>
    <footer class="rodape-user">
      <strong>DataPlate</strong>
      <span>Restaurante</span>
    </footer>
  `;
  tela.style.display = "block";
}

// Item esgotado (#74): o atendente pausa o item e o cardapio se atualiza sozinho.
const INTERVALO_DISPONIBILIDADE_MS = 15000;
let assinaturaDisponibilidade = "";
let produtoDinamicoAberto = null;

function produtoEsgotado(produtoId) {
  return produtosCardapio.some((produto) => Number(produto.id) === Number(produtoId) && produto.esgotado);
}

function calcularAssinaturaDisponibilidade(produtos) {
  return produtos.map((produto) => `${produto.id}:${produto.esgotado ? 1 : 0}:${produto.motivoEsgotado || ""}`).join("|");
}

async function buscarProdutosCardapio() {
  const response = await fetch(`${API_BASE_URL}/produtos`);
  if (!response.ok) {
    const body = await readResponseBody(response);
    throw new Error(extractErrorMessage(body, "Nao foi possivel carregar o cardapio."));
  }
  const produtos = await response.json();
  return produtos.filter((produto) => produto.ativo !== false);
}

function renderizarCardapio() {
  const lista = document.getElementById("listaPratos");
  if (!lista) return;
  if (!produtosCardapio.length) {
    lista.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:#94a3b8;padding:32px">Nenhum produto cadastrado no cardápio.</p>';
    return;
  }

  // Esgotados vao para o fim: dentro de cada categoria ficam depois dos disponiveis.
  const ordenados = [...produtosCardapio].sort((a, b) => Number(Boolean(a.esgotado)) - Number(Boolean(b.esgotado)));
  lista.innerHTML = ordenados.map((produto) => {
    const imagem = getImagemProduto(produto);
    const acao = produto.esgotado
      ? `<span class="carimbo-esgotado" aria-label="Esgotado">Esgotado</span>`
      : `<button class="add-rapido" title="Adicionar ao carrinho"
          onclick="event.stopPropagation(); adicionarCarrinho(${produto.id}, '${escaparJsString(produto.nome)}', ${Number(produto.preco || 0)}, '${escaparJsString(imagem)}', 1)">+</button>`;
    return `
      <div class="item${produto.esgotado ? " is-esgotado" : ""}" data-categoria="${getCategoriaProduto(produto)}" onclick="abrirProdutoDinamico(${produto.id})">
        <img src="${escaparHtml(imagem)}" alt="">
        <div class="info">
          <h3>${escaparHtml(produto.nome)}</h3>
          <p>${escaparHtml(produto.descricao || "Sem descrição cadastrada.")}</p>
          ${produto.esgotado ? `<span class="motivo-esgotado">${escaparHtml(produto.motivoEsgotado || "Indisponível no momento")}</span>` : ""}
          <span class="preco">${formatarPreco(produto.preco)}</span>
        </div>
        ${acao}
      </div>`;
  }).join("");
  filtrar();
}

async function carregarCardapio() {
  const lista = document.getElementById("listaPratos");
  if (!lista) return;

  lista.innerHTML = '<p id="cardapioLoading" style="grid-column:1/-1;text-align:center;color:#94a3b8;padding:32px">Carregando cardápio...</p>';

  try {
    produtosCardapio = await buscarProdutosCardapio();
    assinaturaDisponibilidade = calcularAssinaturaDisponibilidade(produtosCardapio);
    renderizarCardapio();
    carregarCarrinho();
  } catch (error) {
    console.error("Erro ao carregar cardapio:", error);
    lista.innerHTML = '<p style="grid-column:1/-1;text-align:center;color:#ef4444;padding:32px">Não foi possível carregar o cardápio. Tente novamente.</p>';
  }
}

// Atualizacao silenciosa: so redesenha quando a disponibilidade mudou.
async function atualizarDisponibilidadeCardapio() {
  if (document.visibilityState === "hidden" || !produtosCardapio.length) return;
  try {
    const produtos = await buscarProdutosCardapio();
    const assinatura = calcularAssinaturaDisponibilidade(produtos);
    if (assinatura === assinaturaDisponibilidade) return;
    assinaturaDisponibilidade = assinatura;
    produtosCardapio = produtos;
    renderizarCardapio();
    carregarCarrinho();
    const tela = document.getElementById("telaProdutoDinamico");
    if (produtoDinamicoAberto && tela && tela.style.display !== "none") {
      const atual = produtosCardapio.find((produto) => Number(produto.id) === produtoDinamicoAberto.id);
      if (!atual) voltarListaDinamica();
      else if (Boolean(atual.esgotado) !== produtoDinamicoAberto.esgotado) abrirProdutoDinamico(atual.id);
    }
  } catch (error) {
    console.error("Erro ao atualizar a disponibilidade do cardapio:", error);
  }
}

window.setInterval(atualizarDisponibilidadeCardapio, INTERVALO_DISPONIBILIDADE_MS);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") atualizarDisponibilidadeCardapio();
});

// pagamento

async function confirmarPedido() {
  const carrinho = JSON.parse(localStorage.getItem(CARRINHO_KEY)) || [];

  if (!carrinho.length) {
    mostrarNotificacao(
     "aviso",
     "Carrinho vazio",
     "Adicione produtos antes de continuar."
  );
    return;
  }

  await mesaQrPronto;
  if (!mesaSelecionadaParaPedido()) {
    avisarMesaSemQr();
    return;
  }
  await atualizarDisponibilidadeCardapio();
  const esgotados = carrinho.filter((item) => produtoEsgotado(item.produtoId));
  if (esgotados.length) {
    mostrarNotificacao(
      "aviso",
      esgotados.length === 1 ? "Item esgotado" : "Itens esgotados",
      `${esgotados.map((item) => item.nome).join(", ")} acabou de ficar indisponível. Remova do carrinho para continuar.`
    );
    carregarCarrinho();
    return;
  }
  atualizarTotalPagamento();

  document.getElementById("telaCarrinho").style.display = "none";
  document.getElementById("telaPagamento").style.display = "block";
  atualizarTotalPagamento();
}

async function pagamentoAprovado() {
  const carrinho = JSON.parse(localStorage.getItem(CARRINHO_KEY)) || [];
  if (!carrinho.length) {
    mostrarNotificacao(
      "aviso",
      "Carrinho vazio",
      "Adicione produtos antes de continuar."
    );
    return false;
  }

  await mesaQrPronto;
  if (!mesaSelecionadaParaPedido()) {
    avisarMesaSemQr();
    return false;
  }

  const obs = document.getElementById('observacaoPedido')?.value.trim()
    || localStorage.getItem(OBSERVACAO_PEDIDO_RASCUNHO_KEY)?.trim()
    || null;
  const pedido = {
    ...(mesaQrValida() ? { mesaToken: mesaQrToken } : { numeroMesa: mesaManualNumero }),
    formaPagamento: pagamentoSelecionado || null,
    observacoes: obs,
    observacoesCozinha: obs,
    itens: carrinho.map(item => ({
      produtoId: item.produtoId,
      quantidade: item.quantidade,
      observacao: item.observacao?.trim() || null
    }))
  };

  try {
    const response = await fetch(`${API_BASE_URL}/pedidos`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify(pedido)
    });

    if (!response.ok) {
      const body = await readResponseBody(response);
      throw new Error(extractErrorMessage(body, "Nao foi possivel salvar o pedido."));
    }
    const pedidoCriado = await response.json();
    localStorage.removeItem(OBSERVACAO_PEDIDO_RASCUNHO_KEY);
    const campoObservacaoPedido = document.getElementById("observacaoPedido");
    if (campoObservacaoPedido) campoObservacaoPedido.value = "";
    pedidoAtivoId = String(pedidoCriado.id || "");
    pedidoAtivoToken = String(pedidoCriado.tokenAcesso || "");
    if (pedidoAtivoId && pedidoAtivoToken) {
      pedidosAcompanhamento = pedidosAcompanhamento.filter((pedidoSalvo) => String(pedidoSalvo.id) !== pedidoAtivoId);
      pedidosAcompanhamento.push({ id: pedidoAtivoId, token: pedidoAtivoToken, status: "RECEBIDO", criadoEm: Date.now() });
      salvarPedidosAcompanhamento();
    }
    if (mesaQrContext) {
      mesaQrContext.status = "ocupada";
      mesaQrContext.aberta = true;
      atualizarAvisoMesaFechada();
    }
    if (pedidoAtivoId) {
      localStorage.setItem(PEDIDO_ATIVO_ID_KEY, pedidoAtivoId);
      localStorage.setItem(PEDIDO_ATIVO_TOKEN_KEY, pedidoAtivoToken);
      const numEl = document.getElementById("pedidoNumero");
      if (numEl) numEl.textContent = `Pedido #${pedidoAtivoId}`;
    }
  } catch (error) {
    console.error("Erro ao salvar pedido:", error);
    mostrarNotificacao(
      "erro",
      "Erro",
      error.message
    );
    if (/esgotad/i.test(error.message || "")) atualizarDisponibilidadeCardapio();
    return false;
  }

  pedidoEmAndamento = pedidosAcompanhamento.length > 0;
  localStorage.setItem(PEDIDO_ATIVO_KEY, String(pedidoEmAndamento));
  localStorage.removeItem(CARRINHO_KEY);
  atualizarBadge();

  ["telaPagamento", "telaPix", "telaDinheiro"].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = "none";
  });
  document.getElementById("telaStatus").style.display = "block";

  iniciarAcompanhamentoPedidoReal();
  atualizarBarraFlutuante();
  return true;
}

function voltarPagamento() {
  document.getElementById("telaPagamento").style.display = "none";
  document.getElementById("telaCarrinho").style.display = "block";

  // limpar seleção
  pagamentoSelecionado = "";
  document.getElementById("formaSelecionada").innerText = "";

  document.querySelectorAll(".opcao").forEach(op => {
    op.classList.remove("ativa");
  });
}
// PAGAMENTO


// ================= PAGAMENTO =================

let pagamentoSelecionado = "";

// telas de pagamento
const telasPagamento = {
  Pix: "telaPix",
  CartaoMesa: "telaCartaoMesa",
  Dinheiro: "telaDinheiro"
};

// selecionar forma
function selecionarPagamento(elemento, tipo) {

  document.querySelectorAll(".opcao").forEach(op => {
    op.classList.remove("ativa");
  });

  elemento.classList.add("ativa");

  pagamentoSelecionado = tipo;
}

// finalizar pagamento
async function finalizarPagamento(){

  if(pagamentoSelecionado === "Pix"){

    document.getElementById("telaPagamento").style.display = "none";

    document.getElementById("telaPix").style.display = "block";

    gerarPixAutomatico();

  }

  else if(pagamentoSelecionado === "CartaoMesa"){

    // So avisa da maquininha se o pedido foi realmente criado
    if (await pagamentoAprovado()) {
      mostrarNotificacao(
        "info",
        "Pagamento no cartão",
        "A maquininha será levada até sua mesa."
      );
    }

  }

  else if(pagamentoSelecionado === "Dinheiro"){

    document.getElementById("telaPagamento").style.display = "none";

    document.getElementById("telaDinheiro").style.display = "block";

  }

}

// voltar pagamento
function fecharTelaPagamento() {

  // FECHA TODAS AS TELAS DE PAGAMENTO
  const telas = [
    "telaPagamento",
    "telaPix",
    "telaDinheiro",
    "telaStatus"
  ];

  telas.forEach(id => {
    const tela = document.getElementById(id);

    if(tela){
      tela.style.display = "none";
    }
  });

  // VOLTA PARA O CARRINHO
  document.getElementById("telaCarrinho").style.display = "block";

  // LIMPA SELEÇÃO
  pagamentoSelecionado = "";

  document.querySelectorAll(".opcao").forEach(op => {
    op.classList.remove("ativa");
  });

}


// botão estatus

function limparStatusEVoltarAoCardapio() {
  document.getElementById("telaStatus").style.display = "none";
  document.getElementById("telaLista").style.display = "block";
  localStorage.removeItem(CARRINHO_KEY);
  const observacao = document.getElementById("observacaoPedido");
  if (observacao) observacao.value = "";
  localStorage.removeItem(OBSERVACAO_PEDIDO_RASCUNHO_KEY);
  notaSelecionadaAvaliacao = 0;
  document.querySelectorAll(".avaliacao-estrela").forEach((estrela) => {
    estrela.classList.remove("selecionada");
    estrela.setAttribute("aria-pressed", "false");
  });
  const comentario = document.getElementById("avaliacaoComentario");
  if (comentario) comentario.value = "";
  const avaliacao = document.getElementById("avaliacaoPedido");
  if (avaliacao) avaliacao.style.display = "none";
  carregarCarrinho();

  document.querySelectorAll(".step").forEach((el) => el.classList.remove("ativo"));
  document.getElementById("statusAtual").innerText = "Pedido Recebido";
  document.getElementById("mensagemStatus").innerText = "Seu pedido foi recebido";
  atualizarBarraFlutuante();
}

function fazerOutroPedido() {
  const pedidoAtual = pedidosAcompanhamento.find((pedido) => String(pedido.id) === String(pedidoAtivoId));
  const statusExibido = document.getElementById("statusAtual")?.textContent?.trim().toUpperCase();
  const pedidoAtualCancelado = String(pedidoAtual?.status || "").toUpperCase() === "CANCELADO"
    || statusExibido === "CANCELADO";
  const haviaCancelados = pedidosAcompanhamento.some(
    (pedido) => String(pedido.status || "").toUpperCase() === "CANCELADO"
  );

  if (haviaCancelados) {
    pedidosAcompanhamento = pedidosAcompanhamento.filter(
      (pedido) => String(pedido.status || "").toUpperCase() !== "CANCELADO"
    );
  }

  if (pedidoAtualCancelado) {
    // Ao iniciar outro pedido, remove os cancelados da lista e encerra o exibido.
    novoPedido();
    return;
  }

  if (haviaCancelados) salvarPedidosAcompanhamento();

  // Mantém os pedidos pendentes para que possam ser escolhidos e avaliados depois.
  limparStatusEVoltarAoCardapio();
}

function novoPedido() {
  // Chamado depois de avaliar ou dispensar a avaliação: encerra somente o pedido exibido.
  pedidosAcompanhamento = pedidosAcompanhamento.filter((pedido) => String(pedido.id) !== String(pedidoAtivoId));
  const proximoPedido = pedidosAcompanhamento.at(-1);
  if (proximoPedido) {
    pedidoAtivoId = String(proximoPedido.id);
    pedidoAtivoToken = proximoPedido.token;
  } else {
    pedidoAtivoId = "";
    pedidoAtivoToken = "";
    pararAcompanhamentoPedido();
  }
  salvarPedidosAcompanhamento();
  limparStatusEVoltarAoCardapio();
  if (proximoPedido) iniciarAcompanhamentoPedidoReal();

  const barra = document.getElementById("barraFlutuante");
  if (barra && !pedidoEmAndamento && !(JSON.parse(localStorage.getItem(CARRINHO_KEY)) || []).length) {
    barra.classList.remove("ativa");
    delete barra.dataset.modo;
    const tituloBarra = document.getElementById("tituloBarra");
    const subtituloBarra = document.getElementById("subtituloBarra");
    const valorBarra = document.getElementById("valorBarra");
    if (tituloBarra) tituloBarra.textContent = "";
    if (subtituloBarra) subtituloBarra.textContent = "";
    if (valorBarra) valorBarra.textContent = "";
  }
}

function abrirPedidoEmAndamento() {
  if (pedidoEmAndamento && pedidoAtivoId) {
    document.getElementById("telaLista").style.display = "none";
    document.getElementById("telaStatus").style.display = "block";
    renderizarSeletorPedidosStatus();
    const atual = pedidosAcompanhamento.find((pedido) => String(pedido.id) === String(pedidoAtivoId));
    if (atual?.status) aplicarStatusPedidoReal(atual.status);
    iniciarAcompanhamentoPedidoReal();
  } else {
    mostrarNotificacao(
     "aviso",
     "Pedido",
     "Nenhum pedido em andamento!"
);
  }
}

function aplicarStatusPedidoReal(statusPedido) {
  const status = String(statusPedido || "RECEBIDO").toUpperCase();
  const pedidoAcompanhado = pedidosAcompanhamento.find((pedido) => String(pedido.id) === String(pedidoAtivoId));
  if (pedidoAcompanhado && pedidoAcompanhado.status !== status) {
    pedidoAcompanhado.status = status;
    localStorage.setItem(PEDIDOS_ACOMPANHAMENTO_KEY, JSON.stringify(pedidosAcompanhamento));
    renderizarSeletorPedidosStatus();
  }
  const etapas = {
    RECEBIDO: 1,
    EM_PREPARO: 2,
    PRONTO: 3,
    ENTREGUE: 4,
    CANCELADO: 4,
    SERVIDO: 4
  };
  const textos = {
    RECEBIDO: ["Pedido Recebido", "Seu pedido foi recebido"],
    EM_PREPARO: ["Em Preparo", "Nosso chef está preparando"],
    PRONTO: ["Pronto", "Seu pedido está pronto"],
    ENTREGUE: ["Entregue", "Pedido entregue. Bom apetite!"],
    CANCELADO: ["Cancelado", "Seu pedido foi cancelado"],
    SERVIDO: ["Servido", "Seu pedido foi entregue à mesa. Bom apetite!"]
  };
  const etapa = etapas[status] || 1;
  const texto = textos[status] || textos.RECEBIDO;

  document.getElementById("statusAtual").innerText = texto[0];
  document.getElementById("mensagemStatus").innerText = texto[1];
  document.querySelectorAll(".step").forEach((el, i) => {
    el.classList.toggle("ativo", i < etapa);
  });

  exibirAvaliacaoSeNecessaria(status);
  definirAtualizacaoPedido("Status atualizado agora", "atualizado");
}

function definirAtualizacaoPedido(mensagem, tipo = "") {
  const el = document.getElementById("pedidoAtualizacao");
  if (!el) return;
  el.textContent = mensagem;
  el.className = `pedido-atualizacao ${tipo}`.trim();
}

function getPedidoAvaliacaoStorageKey() {
  return pedidoAtivoId ? `pedidoAvaliacaoEnviada:${pedidoAtivoId}` : "pedidoAvaliacaoEnviada:sem-pedido";
}

function exibirAvaliacaoSeNecessaria(statusPedido) {
  const form = document.getElementById("avaliacaoPedido");
  const mensagem = document.getElementById("avaliacaoMensagem");
  if (!form) return;

  const status = String(statusPedido || "RECEBIDO").toUpperCase();
  const podeAvaliar = ["SERVIDO", "ENTREGUE"].includes(status);
  const jaAvaliado = localStorage.getItem(getPedidoAvaliacaoStorageKey()) === "true";

  if (!podeAvaliar || jaAvaliado) {
    form.style.display = "none";
    if (mensagem) mensagem.textContent = "";
    return;
  }

  form.style.display = "block";
}

function inicializarAvaliacaoPedido() {
  const estrelas = document.querySelectorAll(".avaliacao-estrela");
  const botao = document.getElementById("btnEnviarAvaliacao");
  const botaoPular = document.getElementById("btnNaoAvaliar");

  if (!botao || !estrelas.length) return;

  estrelas.forEach((estrela) => {
    estrela.addEventListener("click", () => {
      notaSelecionadaAvaliacao = Number(estrela.dataset.nota || 0);
      estrelas.forEach((item) => {
        const selecionada = Number(item.dataset.nota || 0) <= notaSelecionadaAvaliacao;
        item.classList.toggle("selecionada", selecionada);
        item.setAttribute("aria-pressed", String(Number(item.dataset.nota || 0) === notaSelecionadaAvaliacao));
      });
    });
  });

  botaoPular?.addEventListener("click", () => {
    if (pedidoAtivoId) localStorage.setItem(getPedidoAvaliacaoStorageKey(), "true");
    novoPedido();
  });

  botao.addEventListener("click", async () => {
    if (!pedidoAtivoId || !pedidoAtivoToken) {
      mostrarNotificacao("erro", "Avaliação", "Pedido não identificado.");
      return;
    }
    if (!notaSelecionadaAvaliacao) {
      mostrarNotificacao("aviso", "Avaliação", "Selecione uma nota de 1 a 5 estrelas.");
      return;
    }

    const comentario = document.getElementById("avaliacaoComentario")?.value?.trim() || "";
    const mensagem = document.getElementById("avaliacaoMensagem");

    try {
      const response = await fetch(
        `${API_BASE_URL}/pedidos/${encodeURIComponent(pedidoAtivoId)}/avaliacao?token=${encodeURIComponent(pedidoAtivoToken)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ nota: notaSelecionadaAvaliacao, comentario: comentario || null }),
        }
      );
      const body = await readResponseBody(response);
      if (!response.ok) {
        throw new Error(extractErrorMessage(body, "Não foi possível enviar a avaliação."));
      }
      localStorage.setItem(getPedidoAvaliacaoStorageKey(), "true");
      mostrarNotificacao("sucesso", "Avaliação", "Obrigado pelo feedback.");
      novoPedido();
    } catch (error) {
      if (mensagem) mensagem.textContent = error.message || "Não foi possível enviar a avaliação.";
      mostrarNotificacao("erro", "Avaliação", error.message || "Não foi possível enviar a avaliação.");
    }
  });
}

inicializarAvaliacaoPedido();

function pararAcompanhamentoPedido() {
  if (pedidoStatusTimer) window.clearInterval(pedidoStatusTimer);
  pedidoStatusTimer = null;
  if (pedidoStatusSocket) {
    pedidoStatusSocket.onclose = null;
    pedidoStatusSocket.close();
  }
  pedidoStatusSocket = null;
}

function conectarAtualizacoesPedido() {
  if (!pedidoAtivoId || !pedidoAtivoToken || pedidoStatusSocket) return;
  try {
    const wsUrl = new URL(API_BASE_URL, window.location.href);
    wsUrl.protocol = wsUrl.protocol === "https:" ? "wss:" : "ws:";
    wsUrl.pathname = "/ws";
    wsUrl.search = "";
    wsUrl.searchParams.set("pedido", pedidoAtivoId);
    wsUrl.searchParams.set("pedidoToken", pedidoAtivoToken);
    pedidoStatusSocket = new WebSocket(wsUrl.toString());
    pedidoStatusSocket.onmessage = ({ data }) => {
      try {
        const evento = JSON.parse(data);
        if (String(evento?.pedido?.id) === String(pedidoAtivoId)) {
          aplicarStatusPedidoReal(evento.pedido.status);
        }
      } catch (_) { /* ignora mensagens que não são eventos de pedido */ }
    };
    pedidoStatusSocket.onerror = () => definirAtualizacaoPedido("Atualização automática indisponível; tentando novamente.", "erro");
    pedidoStatusSocket.onclose = () => { pedidoStatusSocket = null; };
  } catch (_) {
    definirAtualizacaoPedido("Atualização automática indisponível; tentando novamente.", "erro");
  }
}

function iniciarAcompanhamentoPedidoReal() {
  if (!pedidoAtivoId || !pedidoAtivoToken) {
    definirAtualizacaoPedido("Não foi possível identificar este pedido.", "erro");
    return;
  }

  pararAcompanhamentoPedido();
  definirAtualizacaoPedido("Atualizando status do pedido...");

  const carregarStatus = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/pedidos/${encodeURIComponent(pedidoAtivoId)}?token=${encodeURIComponent(pedidoAtivoToken)}`
      );
      if (response.status === 404) {
        pararAcompanhamentoPedido();
        definirAtualizacaoPedido("Não foi possível acompanhar este pedido.", "erro");
        return "INDISPONIVEL";
      }
      if (!response.ok) throw new Error("Status indisponivel");
      const pedido = await response.json();
      aplicarStatusPedidoReal(pedido.status);
      return pedido.status;
    } catch (error) {
      console.error("Erro ao acompanhar pedido:", error);
      definirAtualizacaoPedido("Não foi possível atualizar agora. Tentaremos novamente.", "erro");
      return null;
    }
  };

  carregarStatus();
  conectarAtualizacoesPedido();
  pedidoStatusTimer = setInterval(async () => {
    const status = await carregarStatus();
    if (["ENTREGUE", "CANCELADO", "SERVIDO", "INDISPONIVEL"].includes(status) || !pedidoAtivoId) {
      if (pedidoStatusTimer) window.clearInterval(pedidoStatusTimer);
      pedidoStatusTimer = null;
    }
  }, 8000);
}

function atualizarBotaoPedido() {
  const btn = document.getElementById("btnPedido");

  if (!btn) return;

  if (pedidoEmAndamento) {
    btn.style.display = "block";
  } else {
    btn.style.display = "none";
  }
}

function mostrarAvisoMesaSemQr() {
  const overlay = document.getElementById("mesaSelectorOverlay");
  if (overlay) overlay.style.display = "flex";
}

window.fecharAvisoMesa = function() {
  const overlay = document.getElementById("mesaSelectorOverlay");
  if (overlay) overlay.style.display = "none";
};

document.getElementById("mesaManualForm")?.addEventListener("submit", (event) => {
  event.preventDefault();
  const campo = document.getElementById("numeroMesaManual");
  const numero = Number(campo?.value);
  if (!Number.isInteger(numero) || numero < 1) {
    mostrarNotificacao("aviso", "Número inválido", "Informe um número de mesa válido.");
    campo?.focus();
    return;
  }
  const url = new URL(window.location.href);
  url.searchParams.delete("mesaToken");
  url.searchParams.set("mesaNumero", String(numero));
  sessionStorage.setItem(MESA_MANUAL_SELECIONADA_SESSION_KEY, String(numero));
  window.location.replace(url.toString());
});

if (mesaManualNumero) {
  const campoMesaManual = document.getElementById("numeroMesaManual");
  if (campoMesaManual) campoMesaManual.value = String(mesaManualNumero);
}

document.getElementById("chamadosMesa")?.addEventListener("click", (event) => {
  const botao = event.target.closest("[data-tipo-chamado]");
  if (botao) enviarChamadoMesa(botao);
});

(async function verificarMesa() {
  await mesaQrPronto;
  const mesaManualConfirmada = mesaManualNumero
    && sessionStorage.getItem(MESA_MANUAL_SELECIONADA_SESSION_KEY) === String(mesaManualNumero);
  if (!mesaQrValida() && !mesaManualConfirmada) mostrarAvisoMesaSemQr();
})();

// roda ao abrir app
carregarCategoriasCardapio();
carregarCardapio();
atualizarBotaoPedido();
if (pedidoEmAndamento && pedidoAtivoId) iniciarAcompanhamentoPedidoReal();


function atualizarBadge() {
  const badge = document.getElementById("badgePedido");
  if (!badge) return;

  const carrinho = JSON.parse(localStorage.getItem(CARRINHO_KEY)) || [];
  const total = carrinho.reduce((soma, item) => soma + (Number(item.quantidade) || 0), 0);

  if (total > 0) {
    badge.style.display = "flex";
    badge.innerText = String(total);
  } else {
    badge.style.display = "none";
  }
}

atualizarBadge();



function gerarPixAutomatico(){

  // PEGA O TOTAL
  let textoTotal =
    document.getElementById("totalPagamento")
    .innerText;

  // REMOVE R$
  textoTotal = textoTotal
    .replace("R$", "")
    .replace(/\s/g, "")
    .replace(",", ".");

  let valor = parseFloat(textoTotal);

  // VALIDAÇÃO
  if(isNaN(valor) || valor <= 0){

    mostrarNotificacao(
     "erro",
     "Erro no PIX",
     "Não foi possível gerar o PIX. Total inválido."
);

    return;
  }

  // MOSTRA VALOR
  document.getElementById("valorPix").innerText =
    "R$ " + valor.toFixed(2).replace(".", ",");

  // SUA CHAVE PIX
  let chavePix = "pix@dataplate.com";

  // CÓDIGO PIX
  let payloadPix =
`Pagamento DataPlate
Valor: R$ ${valor.toFixed(2)}
PIX: ${chavePix}`;

  // GERA QR CODE
  let qrCode =
`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(payloadPix)}`;

  // APLICA QR
  document.getElementById("qrCodePix").src =
    qrCode;

  // MOSTRA CHAVE
  document.getElementById("chavePix").innerText =
    chavePix;

}
function atualizarTotalPagamento(){

  const carrinho =
    JSON.parse(localStorage.getItem(CARRINHO_KEY)) || [];

  let total = 0;

  carrinho.forEach(item => {
    total += item.preco * item.quantidade;
  });

  document.getElementById("totalPagamento").innerText =
    "R$ " + total.toFixed(2).replace(".", ",");

}

function mostrarNotificacao(tipo, titulo, mensagem){

  const area = document.getElementById("notificacoes");

  const notificacao = document.createElement("div");

  notificacao.className = `notificacao ${tipo}`;

  notificacao.innerHTML = `
    <div class="conteudo">
      <div class="titulo">${titulo}</div>
      <div class="mensagem">${mensagem}</div>
    </div>
  `;

  area.appendChild(notificacao);

  setTimeout(() => {

    notificacao.style.animation =
      "sairNotificacao .35s ease forwards";

    setTimeout(() => {
      notificacao.remove();
    }, 350);

  }, 3000);

}

function atualizarBarraFlutuante(){

  const barra =
    document.getElementById("barraFlutuante");

  if(!barra) return;

  const carrinho =
    JSON.parse(localStorage.getItem(CARRINHO_KEY)) || [];

  let total = 0;
  let quantidade = 0;

  carrinho.forEach(item => {

    total += item.preco * item.quantidade;

    quantidade += item.quantidade;
  });

  const valor =
    document.getElementById("valorBarra");

  const titulo =
    document.getElementById("tituloBarra");

  const subtitulo =
    document.getElementById("subtituloBarra");

  /* ========================= */
  /* VERIFICA SE ESTÁ NO CARDÁPIO */
  /* ========================= */

  const telaLista =
    document.getElementById("telaLista");

  const cardapioVisivel =
    telaLista &&
    telaLista.style.display !== "none";

  if(!cardapioVisivel){

    barra.classList.remove("ativa");
    barra.style.setProperty("display", "none", "important");

    return;
  }

  /* ========================= */
  /* PEDIDO EM ANDAMENTO */
  /* ========================= */

  if(pedidoEmAndamento){

    barra.style.removeProperty("display");
    barra.classList.add("ativa");

    barra.dataset.modo = "status";
    titulo.innerText = pedidosAcompanhamento.length > 1
      ? `${pedidosAcompanhamento.length} pedidos para acompanhar`
      : pedidoAtivoId ? `Pedido #${pedidoAtivoId} em andamento` : "Pedido em andamento";

    subtitulo.innerText =
      pedidosAcompanhamento.length > 1 ? "Toque para escolher o pedido" : "Toque para acompanhar";

    valor.innerText = "Acompanhar";

    return;
  }

  /* ========================= */
  /* CARRINHO */
  /* ========================= */

  if(carrinho.length > 0){

    barra.style.removeProperty("display");
    barra.classList.add("ativa");

    barra.dataset.modo = "carrinho";
    titulo.innerText = `${quantidade} ${quantidade === 1 ? "item" : "itens"} no carrinho`;

    subtitulo.innerText =
      "Toque para abrir o carrinho";

    valor.innerText =
      "R$ " + total.toFixed(2).replace(".", ",");

  }else{

    barra.classList.remove("ativa");
    barra.style.setProperty("display", "none", "important");
    delete barra.dataset.modo;
    titulo.textContent = "";
    subtitulo.textContent = "";
    valor.textContent = "";
  }

}

/* ========================= */
/* CLIQUE NA BARRA */
/* ========================= */

function abrirAtalhoInferior(){

  if(pedidoEmAndamento){

    abrirPedidoEmAndamento();

  }else{

    abrirCarrinho();
  }

} 

function controlarBarraFlutuante(){

  const barra = document.getElementById("barraFlutuante");

  const telaLista = document.getElementById("telaLista");

  if(
    telaLista &&
    telaLista.style.display !== "none"
  ){
    barra.classList.add("ativa");
  }else{
    barra.classList.remove("ativa");
  }

}


atualizarBarraFlutuante();

// A barra acompanha as navegacoes entre cardapio, detalhes, carrinho e status.
const telaListaBarra = document.getElementById("telaLista");
if (telaListaBarra) {
  new MutationObserver(atualizarBarraFlutuante).observe(telaListaBarra, {
    attributes: true,
    attributeFilter: ["style", "hidden"]
  });
}
