// Ponto de entrada da aplicacao (Fase 2: MVP Manual - Nucleo de Dados)
import {
  loginComGoogle,
  logout,
  observarSessao,
  traduzirErroAuth
} from "./auth.js";
import {
  atualizarIdioma,
  atualizarItemEstudo,
  atualizarSemestre,
  carregarDadosUsuario,
  criarIdioma,
  criarItemEstudo,
  criarLogEstudo,
  criarSemestre,
  excluirIdioma,
  excluirItemEstudo,
  excluirLogEstudo,
  excluirSemestre,
  salvarPreferencias,
  traduzirErroFirestore
} from "./db.js";
import {
  adicionarMetaNivel,
  adicionarModulo,
  adicionarNivelIdioma,
  adicionarTema,
  alternarMetaNivel,
  alternarModulo,
  alternarNivelIdioma,
  alternarTema,
  aplicarTemasImportados,
  calcularProgressoItem,
  calcularStatusInicioSemestre,
  criarNiveisOpenEnglish,
  editarMetaNivel,
  editarModulo,
  editarNivelIdioma,
  editarTema,
  excluirMetaNivel,
  excluirModulo,
  excluirNivelIdioma,
  excluirTema,
  finalizarItemEmCascata,
  formatarMinutos,
  gerarId,
  hojeISO,
  horasMinutosParaTotalMinutos,
  obterRotulosTipo,
  ordenarAvaliacoes,
  ordenarDatasImportantes,
  ordenarNiveisIdioma
} from "./logic.js";
import { renderizarDashboard } from "./ui-dashboard.js";
import { renderizarDetalhe, renderizarDetalheIdioma } from "./ui-detail.js";
import {
  abrirModalAnotacoesRapidas,
  abrirModalAvaliacao,
  abrirModalConfirmarExclusaoSemestre,
  abrirModalCronograma,
  abrirModalCurso,
  abrirModalDataImportante,
  abrirModalEditarDatasSemestre,
  abrirModalFinalizarCurso,
  abrirModalHistoricoSemestres,
  abrirModalIdioma,
  abrirModalImportarPlanoIA,
  abrirModalItem,
  abrirModalNivelIdioma,
  abrirModalNotebook,
  abrirModalNovoSemestre,
  abrirModalRegistrarHoras,
  abrirModalSugerirCronogramaIA
} from "./ui-modals.js";
import {
  organizarPlanoComIA,
  sugerirCronogramaComIA,
  traduzirErroIA
} from "./ai.js";
import {
  atualizarNomeItemTimer,
  inicializarTimer,
  iniciarTimer,
  limparTimer,
  obterResumoTimer,
  pausarTimer,
  pularPausaPomodoro,
  retomarTimer,
  sincronizarTimer
} from "./timer.js";
import {
  destruirGraficosStats,
  mesAtualChave,
  renderizarEstatisticas
} from "./stats.js";

// --- Referencias de DOM fixas ---
const telaCarregando = document.getElementById("screen-loading");
const telaLogin = document.getElementById("screen-login");
const telaApp = document.getElementById("screen-app");

const btnLoginGoogle = document.getElementById("btn-login-google");
const loginFeedback = document.getElementById("login-feedback");
const btnLogout = document.getElementById("btn-logout");
const btnGlobalLogHours = document.getElementById("btn-global-log-hours");
const btnToggleTheme = document.getElementById("btn-toggle-theme");
const btnInstallPwa = document.getElementById("btn-install-pwa");

const THEME_STORAGE_KEY = "organizador-estudos-theme";

function atualizarBotaoTema(tema) {
  if (!btnToggleTheme) return;
  const label = tema === "dark" ? "Alternar para modo claro" : "Alternar para modo escuro";
  btnToggleTheme.setAttribute("aria-label", label);
  btnToggleTheme.setAttribute("title", label);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", tema === "light" ? "#f5f7fb" : "#0b1120");
  }
}

function inicializarAlternadorTema() {
  const temaAtual = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
  atualizarBotaoTema(temaAtual);

  if (!btnToggleTheme) return;
  btnToggleTheme.addEventListener("click", () => {
    const atual = document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    const proximo = atual === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", proximo);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, proximo);
    } catch {
      // Ignora erro caso armazenamento local esteja bloqueado
    }
    atualizarBotaoTema(proximo);

    // Atualiza cores dos graficos Chart.js imediatamente se a aba Estatisticas estiver aberta
    if (
      state.user &&
      state.currentView === "dashboard" &&
      state.activeTab === "estatisticas"
    ) {
      renderizar();
    }
  });
}

function inicializarPWA() {
  // Registra o Service Worker enxuto (Network-First apenas para assets locais)
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch(() => {
        // Ignora silenciosamente caso o ambiente nao suporte SW (ex.: protocolo file://)
      });
    });
  }

  let deferredInstallPrompt = null;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (btnInstallPwa) {
      btnInstallPwa.hidden = false;
    }
  });

  if (btnInstallPwa) {
    btnInstallPwa.addEventListener("click", async () => {
      if (!deferredInstallPrompt) return;
      btnInstallPwa.disabled = true;
      try {
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
      } catch {
        // Ignora cancelamento do prompt
      } finally {
        deferredInstallPrompt = null;
        btnInstallPwa.disabled = false;
        btnInstallPwa.hidden = true;
      }
    });
  }

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    if (btnInstallPwa) {
      btnInstallPwa.hidden = true;
    }
  });
}

const userAvatar = document.getElementById("user-avatar");
const userName = document.getElementById("user-name");
const userEmail = document.getElementById("user-email");

const tabButtons = document.querySelectorAll("[data-tab]");
const appView = document.getElementById("app-view");
const appBanner = document.getElementById("app-banner");

// Elementos da barra global do cronometro
const timerGlobalBar = document.getElementById("timer-global-bar");
const timerGlobalDot = document.getElementById("timer-global-dot");
const timerGlobalTime = document.getElementById("timer-global-time");
const timerGlobalPhase = document.getElementById("timer-global-phase");
const timerGlobalName = document.getElementById("timer-global-name");
const btnTimerGlobalOpen = document.getElementById("btn-timer-global-open");

// --- Estado central da aplicacao ---
const state = {
  user: null,
  preferences: { activeSemesterId: null },
  semesters: [],
  studyItems: [],
  studyLogs: [],
  languages: [],
  activeTab: "faculdade",
  currentView: "dashboard",
  selectedItemId: null,
  selectedLanguageId: null,
  selectedCourseYear: "todos",
  courseStatusFilter: "todos",
  expandedThemeIds: new Set(),
  expandedLevelIds: new Set(),
  scheduleExpandedFaculdade: false,
  scheduleExpandedCursos: false,
  examsExpandedFaculdade: false,
  importantDatesExpandedFaculdade: false,
  timerDraftMode: "livre",
  timerDraftPreset: "25_5",
  statsPeriodMode: "semanal",
  statsCompletedCoursesYear: "todos",
  statsHistoryMonth: mesAtualChave()
};

inicializarAlternadorTema();
inicializarPWA();

let bannerTimeoutId = null;

// --- Helpers de interface ---

function mostrarTela(telaAtiva) {
  telaCarregando.hidden = telaAtiva !== "loading";
  telaLogin.hidden = telaAtiva !== "login";
  telaApp.hidden = telaAtiva !== "app";
}

function exibirBanner(tipo, mensagem) {
  clearTimeout(bannerTimeoutId);
  appBanner.textContent = mensagem;
  appBanner.className = `alert alert-${tipo}`;
  appBanner.hidden = false;

  if (tipo !== "error") {
    bannerTimeoutId = setTimeout(() => {
      appBanner.hidden = true;
    }, 4500);
  }
}

function limparBanner() {
  clearTimeout(bannerTimeoutId);
  appBanner.hidden = true;
  appBanner.textContent = "";
}

function atualizarAbasUI() {
  tabButtons.forEach((btn) => {
    const ativa = btn.dataset.tab === state.activeTab;
    btn.classList.toggle("active", ativa);
    btn.setAttribute("aria-current", ativa ? "page" : "false");
  });
}

function preencherDadosUsuario(user) {
  userName.textContent = user.displayName || "Usuario";
  userEmail.textContent = user.email || "";

  if (user.photoURL) {
    userAvatar.src = user.photoURL;
    userAvatar.alt = `Foto de ${user.displayName || "usuario"}`;
    userAvatar.hidden = false;
  } else {
    userAvatar.hidden = true;
  }
}

function estaNaTelaDoItemTimer(resumo) {
  if (!resumo) return false;
  if (resumo.tipo === "idioma") {
    return state.currentView === "language-detail" && state.selectedLanguageId === resumo.itemId;
  }
  return state.currentView === "detail" && state.selectedItemId === resumo.itemId;
}

function atualizarElementosCronometroNoDOM(resumo) {
  // Atualiza a barra global no topo (mostra apenas quando logado e fora da tela do item ativo)
  if (!timerGlobalBar) return;

  const naTelaDoItem = estaNaTelaDoItemTimer(resumo);
  const mostrarBarraGlobal = Boolean(state.user) && Boolean(resumo) && !naTelaDoItem;

  timerGlobalBar.hidden = !mostrarBarraGlobal;

  if (mostrarBarraGlobal) {
    timerGlobalTime.textContent = resumo.tempoExibido;
    timerGlobalName.textContent = resumo.nomeItem;
    timerGlobalDot.classList.toggle("timer-dot-paused", resumo.status !== "running");

    const textoFase =
      resumo.modo === "pomodoro"
        ? resumo.faseAtual === "pausa"
          ? "Pausa"
          : "Pomodoro · Foco"
        : resumo.status === "running"
          ? "Modo Livre"
          : "Pausado";
    timerGlobalPhase.textContent = textoFase;
    timerGlobalPhase.className = `badge ${resumo.faseAtual === "pausa" ? "badge-warn" : ""}`;
  }

  // Atualiza os textos do cronometro na Tela de Detalhe sem re-renderizar a pagina
  if (!resumo) return;

  const displayEl = appView.querySelector("[data-timer-display]");
  if (displayEl && naTelaDoItem) {
    displayEl.textContent = resumo.tempoExibido;
  }

  const studiedEl = appView.querySelector("[data-timer-studied]");
  if (studiedEl && naTelaDoItem) {
    studiedEl.textContent = `Estudo efetivo: ${formatarMinutos(resumo.minutosEfetivos)}`;
  }

  const otherDisplayEl = appView.querySelector("[data-timer-other-display]");
  if (otherDisplayEl && !naTelaDoItem) {
    otherDisplayEl.textContent = resumo.tempoExibido;
  }
}

function renderizar() {
  atualizarAbasUI();

  // Oculta o botao de registrar horas do topo na aba Estatisticas (somente leitura)
  if (btnGlobalLogHours) {
    btnGlobalLogHours.hidden =
      state.currentView === "dashboard" && state.activeTab === "estatisticas";
  }

  if (state.currentView === "detail" && state.selectedItemId) {
    destruirGraficosStats();
    renderizarDetalhe(appView, state);
  } else if (state.currentView === "language-detail" && state.selectedLanguageId) {
    destruirGraficosStats();
    renderizarDetalheIdioma(appView, state);
  } else {
    state.currentView = "dashboard";
    if (state.activeTab === "estatisticas") {
      renderizarEstatisticas(appView, state);
    } else {
      destruirGraficosStats();
      renderizarDashboard(appView, state);
    }
  }
  atualizarElementosCronometroNoDOM(obterResumoTimer());
}

function obterSemestreAtivo() {
  return state.semesters.find((s) => s.id === state.preferences.activeSemesterId) || null;
}

function obterItemSelecionado() {
  return state.studyItems.find((i) => i.id === state.selectedItemId) || null;
}

function obterIdiomaSelecionado() {
  return state.languages.find((l) => l.id === state.selectedLanguageId) || null;
}

// --- Acoes de negocio com persistencia no Firestore ---

async function carregarEstadoInicial(uid) {
  appView.innerHTML = `
    <section class="card text-center">
      <div class="spinner" aria-hidden="true"></div>
      <p class="text-muted">Carregando seus dados de estudo...</p>
    </section>
  `;

  try {
    const dados = await carregarDadosUsuario(uid);
    state.preferences = dados.preferences;
    state.semesters = dados.semesters;
    state.studyItems = dados.studyItems;
    state.studyLogs = dados.studyLogs;
    state.languages = dados.languages || [];

    // Se houver semestre marcado como ativo mas sem preferences.activeSemesterId, sincroniza
    if (!state.preferences.activeSemesterId) {
      const ativo = state.semesters.find((s) => s.status === "ativo");
      if (ativo) {
        state.preferences.activeSemesterId = ativo.id;
        await salvarPreferencias(uid, { activeSemesterId: ativo.id });
      }
    }

    renderizar();
  } catch (erro) {
    exibirBanner("error", traduzirErroFirestore(erro));
    appView.innerHTML = "";
  }
}

async function handleCriarSemestre({ nome, dataInicio, dataFim }) {
  const uid = state.user.uid;
  const anterior = obterSemestreAtivo();

  // Arquiva o semestre ativo anterior, se existir
  if (anterior) {
    await atualizarSemestre(uid, anterior.id, { status: "arquivado" });
    anterior.status = "arquivado";
  }

  const novoSemestre = await criarSemestre(uid, {
    nome,
    dataInicio,
    dataFim,
    status: "ativo"
  });

  await salvarPreferencias(uid, { activeSemesterId: novoSemestre.id });
  state.semesters.push(novoSemestre);
  state.preferences.activeSemesterId = novoSemestre.id;

  renderizar();
  exibirBanner("success", `Semestre "${novoSemestre.nome}" criado e definido como ativo.`);
}

async function handleEditarDatasSemestre({ dataInicio, dataFim }) {
  const uid = state.user.uid;
  const ativo = obterSemestreAtivo();
  if (!ativo) return;

  const atualizacao = {
    dataInicio: dataInicio || "",
    dataFim: dataFim || ""
  };
  await atualizarSemestre(uid, ativo.id, atualizacao);
  ativo.dataInicio = atualizacao.dataInicio;
  ativo.dataFim = atualizacao.dataFim;

  renderizar();
  exibirBanner("success", "Datas do semestre atualizadas.");
}

async function handleSalvarDataImportante(dateId, { titulo, data }) {
  const uid = state.user.uid;
  const ativo = obterSemestreAtivo();
  if (!ativo) return;

  const atuais = ordenarDatasImportantes(ativo.datasImportantes);
  let atualizadas;
  if (dateId) {
    atualizadas = atuais.map((item) =>
      item.id === dateId ? { ...item, titulo, data } : item
    );
  } else {
    atualizadas = [...atuais, { id: gerarId(), titulo, data }];
  }
  const ordenadas = ordenarDatasImportantes(atualizadas);

  await atualizarSemestre(uid, ativo.id, { datasImportantes: ordenadas });
  ativo.datasImportantes = ordenadas;

  renderizar();
  exibirBanner(
    "success",
    dateId ? "Data importante atualizada." : "Data importante adicionada."
  );
}

async function handleExcluirDataImportante(dateId) {
  const uid = state.user.uid;
  const ativo = obterSemestreAtivo();
  if (!ativo) return;

  const alvo = ordenarDatasImportantes(ativo.datasImportantes).find((d) => d.id === dateId);
  if (!alvo) return;

  if (!window.confirm(`Excluir a data importante "${alvo.titulo}"?`)) return;

  try {
    const restantes = ordenarDatasImportantes(ativo.datasImportantes).filter(
      (d) => d.id !== dateId
    );
    await atualizarSemestre(uid, ativo.id, { datasImportantes: restantes });
    ativo.datasImportantes = restantes;
    renderizar();
    exibirBanner("info", `Data importante "${alvo.titulo}" excluída.`);
  } catch (erro) {
    exibirBanner("error", traduzirErroFirestore(erro));
  }
}

async function handleArquivarSemestreAtual() {
  const uid = state.user.uid;
  const ativo = obterSemestreAtivo();
  if (!ativo) return;

  const confirmou = window.confirm(
    `Arquivar o semestre "${ativo.nome}"? Suas disciplinas e horas continuarão disponíveis no Histórico Arquivado.`
  );
  if (!confirmou) return;

  try {
    await atualizarSemestre(uid, ativo.id, { status: "arquivado" });
    await salvarPreferencias(uid, { activeSemesterId: null });
    ativo.status = "arquivado";
    state.preferences.activeSemesterId = null;

    renderizar();
    exibirBanner("info", `Semestre "${ativo.nome}" movido para o Histórico Arquivado.`);
  } catch (erro) {
    exibirBanner("error", traduzirErroFirestore(erro));
  }
}

async function handleRenomearSemestre(semesterId, novoNome) {
  const uid = state.user.uid;
  const sem = state.semesters.find((s) => s.id === semesterId);
  if (!sem) return;

  const nomeLimpo = novoNome.trim();
  await atualizarSemestre(uid, sem.id, { nome: nomeLimpo });
  sem.nome = nomeLimpo;

  renderizar();
  exibirBanner("success", `Semestre renomeado para "${nomeLimpo}".`);
}

async function handleExcluirSemestreDefinitivamente(semesterId) {
  const uid = state.user.uid;
  const sem = state.semesters.find((s) => s.id === semesterId);
  if (!sem) return;

  // Coleta disciplinas vinculadas e todos os logs de horas associados
  const disciplinasVinculadas = state.studyItems.filter(
    (item) => item.tipo === "faculdade" && item.semesterId === sem.id
  );
  const idsDisciplinas = new Set(disciplinasVinculadas.map((d) => d.id));
  const logsVinculados = state.studyLogs.filter(
    (log) => log.semesterId === sem.id || idsDisciplinas.has(log.itemId)
  );

  // Remove no Firestore o semestre, todas as disciplinas vinculadas e seus logs
  await Promise.all([
    excluirSemestre(uid, sem.id),
    ...disciplinasVinculadas.map((d) => excluirItemEstudo(uid, d.id)),
    ...logsVinculados.map((l) => excluirLogEstudo(uid, l.id))
  ]);

  // Atualiza estado local imediatamente
  state.semesters = state.semesters.filter((s) => s.id !== sem.id);
  state.studyItems = state.studyItems.filter((item) => !idsDisciplinas.has(item.id));
  state.studyLogs = state.studyLogs.filter(
    (log) => log.semesterId !== sem.id && !idsDisciplinas.has(log.itemId)
  );

  if (state.selectedItemId && idsDisciplinas.has(state.selectedItemId)) {
    state.selectedItemId = null;
    state.currentView = "dashboard";
  }

  renderizar();
  exibirBanner(
    "info",
    `Semestre "${sem.nome}" e suas disciplinas vinculadas foram excluídos definitivamente.`
  );
}

async function handleAtivarSemestre(semesterId) {
  const uid = state.user.uid;
  const alvo = state.semesters.find((s) => s.id === semesterId);
  if (!alvo) return;

  try {
    const anterior = obterSemestreAtivo();
    if (anterior && anterior.id !== alvo.id) {
      await atualizarSemestre(uid, anterior.id, { status: "arquivado" });
      anterior.status = "arquivado";
    }

    await atualizarSemestre(uid, alvo.id, { status: "ativo" });
    await salvarPreferencias(uid, { activeSemesterId: alvo.id });
    alvo.status = "ativo";
    state.preferences.activeSemesterId = alvo.id;
    state.activeTab = "faculdade";
    state.currentView = "dashboard";

    renderizar();
    exibirBanner("success", `Semestre "${alvo.nome}" reativado.`);
  } catch (erro) {
    exibirBanner("error", traduzirErroFirestore(erro));
  }
}

async function handleCriarItem(tipo, dadosOuTitulo) {
  const uid = state.user.uid;
  const rotulos = obterRotulosTipo(tipo);
  const semesterId = tipo === "faculdade" ? state.preferences.activeSemesterId : null;

  if (tipo === "faculdade" && !semesterId) {
    throw new Error("Crie ou ative um semestre antes de adicionar disciplinas.");
  }

  const dados =
    typeof dadosOuTitulo === "string"
      ? { tipo, titulo: dadosOuTitulo, semesterId }
      : { tipo, semesterId, ...dadosOuTitulo };

  const novoItem = await criarItemEstudo(uid, dados);
  state.studyItems.push(novoItem);

  renderizar();
  exibirBanner(
    "success",
    `${rotulos.substantivo} "${novoItem.titulo}" ${rotulos.criadoComSucesso}.`
  );
}

async function handleAtualizarCurso(itemId, { titulo, instituicao, cargaHorariaOficial, linkCertificado }) {
  const uid = state.user.uid;
  const item = state.studyItems.find((i) => i.id === itemId);
  if (!item) return;

  const atualizacao = {
    titulo: titulo.trim(),
    instituicao: instituicao || null,
    cargaHorariaOficial: cargaHorariaOficial || null,
    linkCertificado: linkCertificado || null
  };

  await atualizarItemEstudo(uid, item.id, atualizacao);
  Object.assign(item, atualizacao);
  atualizarNomeItemTimer(item.id, item.titulo);

  renderizar();
  exibirBanner("success", `Informações do curso "${item.titulo}" atualizadas.`);
}

async function handleSalvarNotebook(itemId, notebookUrl) {
  const uid = state.user.uid;
  const item = state.studyItems.find((i) => i.id === itemId);
  if (!item) return;

  await atualizarItemEstudo(uid, item.id, { notebookUrl: notebookUrl || null });
  item.notebookUrl = notebookUrl || null;

  renderizar();
  exibirBanner(
    "success",
    notebookUrl ? "Link do Notebook Gemini salvo." : "Link do Notebook Gemini removido."
  );
}

async function handleSalvarAnotacoesItem(itemId, quickNotes) {
  const uid = state.user.uid;
  const item = state.studyItems.find((i) => i.id === itemId);
  if (!item) return;

  const valor = typeof quickNotes === "string" ? quickNotes.trim() : "";
  await atualizarItemEstudo(uid, item.id, { quickNotes: valor });
  item.quickNotes = valor;

  renderizar();
  exibirBanner(
    "success",
    valor ? "Anotações rápidas salvas." : "Anotações rápidas limpas."
  );
}

async function handleRenomearItem(itemId, novoTitulo) {
  const uid = state.user.uid;
  const item = state.studyItems.find((i) => i.id === itemId);
  if (!item) return;

  await atualizarItemEstudo(uid, item.id, { titulo: novoTitulo });
  item.titulo = novoTitulo;
  atualizarNomeItemTimer(item.id, item.titulo);

  renderizar();
  exibirBanner("success", "Nome atualizado com sucesso.");
}

async function handleFinalizarCursoComAno(itemId, anoConclusao) {
  const uid = state.user.uid;
  const item = state.studyItems.find((i) => i.id === itemId);
  if (!item) return;

  // Finalizacao em cascata: marca todos os temas e aulas como concluidos (100%)
  const cascata = finalizarItemEmCascata(item);

  await atualizarItemEstudo(uid, item.id, {
    status: "finalizado",
    anoConclusao: Number(anoConclusao),
    temas: cascata.temas
  });
  item.status = "finalizado";
  item.anoConclusao = Number(anoConclusao);
  item.temas = cascata.temas;

  renderizar();
  exibirBanner(
    "success",
    `Curso "${item.titulo}" finalizado (100%) com ano de conclusão ${anoConclusao}.`
  );
}

async function handleAlternarStatusItem(itemId) {
  const uid = state.user.uid;
  const item = state.studyItems.find((i) => i.id === itemId);
  if (!item) return;

  const rotulos = obterRotulosTipo(item.tipo);
  const novoStatus = item.status === "finalizado" ? "em_andamento" : "finalizado";

  // Para cursos, ao marcar como finalizado solicita o ano de conclusao no modal
  if (item.tipo === "curso" && novoStatus === "finalizado") {
    abrirModalFinalizarCurso({
      curso: item,
      onSubmit: (anoConclusao) => handleFinalizarCursoComAno(item.id, anoConclusao)
    });
    return;
  }

  try {
    let atualizacao;
    if (novoStatus === "finalizado") {
      // Disciplina finalizada em cascata: marca todos os temas e modulos como concluidos (100%)
      const cascata = finalizarItemEmCascata(item);
      atualizacao = { status: "finalizado", temas: cascata.temas };
      await atualizarItemEstudo(uid, item.id, atualizacao);
      item.status = "finalizado";
      item.temas = cascata.temas;
    } else {
      atualizacao =
        item.tipo === "curso"
          ? { status: "em_andamento", anoConclusao: null }
          : { status: "em_andamento" };
      await atualizarItemEstudo(uid, item.id, atualizacao);
      item.status = "em_andamento";
      if (item.tipo === "curso") {
        item.anoConclusao = null;
      }
    }

    renderizar();
    exibirBanner(
      "success",
      novoStatus === "finalizado"
        ? `${rotulos.substantivo} "${item.titulo}" marcad${rotulos.artigo} como ${rotulos.finalizadoLabel} (100%).`
        : `${rotulos.substantivo} "${item.titulo}" reabert${rotulos.artigo} para Em andamento.`
    );
  } catch (erro) {
    exibirBanner("error", traduzirErroFirestore(erro));
  }
}

async function handleExcluirItem(itemId) {
  const uid = state.user.uid;
  const item = state.studyItems.find((i) => i.id === itemId);
  if (!item) return;

  const rotulos = obterRotulosTipo(item.tipo);
  const confirmou = window.confirm(
    `Excluir "${item.titulo}" e todos os seus temas e ${rotulos.unidadePlural}? Os registros de horas vinculados também serão removidos.`
  );
  if (!confirmou) return;

  try {
    await excluirItemEstudo(uid, item.id);

    // Remove tambem logs vinculados para manter totais consistentes
    const logsVinculados = state.studyLogs.filter((l) => l.itemId === item.id);
    await Promise.all(logsVinculados.map((l) => excluirLogEstudo(uid, l.id)));

    state.studyItems = state.studyItems.filter((i) => i.id !== item.id);
    state.studyLogs = state.studyLogs.filter((l) => l.itemId !== item.id);
    state.selectedItemId = null;
    state.currentView = "dashboard";

    // Se o cronometro ativo era deste item excluido, limpa o cronometro
    const timerAtual = obterResumoTimer();
    if (timerAtual && timerAtual.itemId === item.id) {
      limparTimer();
    }

    renderizar();
    exibirBanner("info", `"${item.titulo}" ${rotulos.excluidoComSucesso}.`);
  } catch (erro) {
    exibirBanner("error", traduzirErroFirestore(erro));
  }
}

async function persistirAlteracaoTemas(item, resultado) {
  const uid = state.user.uid;
  const statusAnterior = item.status;
  const reabriuCurso =
    item.tipo === "curso" &&
    statusAnterior === "finalizado" &&
    resultado.status === "em_andamento";

  const payload = {
    temas: resultado.temas,
    status: resultado.status
  };
  if (reabriuCurso) {
    payload.anoConclusao = null;
  }

  await atualizarItemEstudo(uid, item.id, payload);

  item.temas = resultado.temas;
  item.status = resultado.status;
  if (reabriuCurso) {
    item.anoConclusao = null;
  }
  renderizar();

  if (statusAnterior === "finalizado" && resultado.status === "em_andamento") {
    exibirBanner(
      "info",
      `"${item.titulo}" voltou automaticamente para Em andamento.`
    );
  }
}

async function handleRegistrarHoras({ tipo, itemId, data, horas, minutos }) {
  const uid = state.user.uid;
  let nomeItem = "";
  let semesterId = null;

  if (tipo === "idioma") {
    const idioma = state.languages.find((l) => l.id === itemId);
    if (!idioma) {
      throw new Error("Idioma não encontrado.");
    }
    nomeItem = idioma.nome;
  } else {
    const item = state.studyItems.find((i) => i.id === itemId);
    if (!item) {
      throw new Error("Item de estudo não encontrado.");
    }
    nomeItem = item.titulo;
    semesterId = tipo === "faculdade" ? item.semesterId : null;
  }

  const duracaoMinutos = horasMinutosParaTotalMinutos(horas, minutos);
  const ano = Number(data.slice(0, 4));

  const novoLog = await criarLogEstudo(uid, {
    tipo,
    itemId,
    semesterId,
    ano,
    data,
    duracaoMinutos
  });

  state.studyLogs.push(novoLog);

  renderizar();
  exibirBanner(
    "success",
    `Bloco de ${horas}h ${minutos}m registrado em "${nomeItem}".`
  );
}

async function handleExcluirLog(logId) {
  const uid = state.user.uid;
  const confirmou = window.confirm("Deseja excluir este registro de horas?");
  if (!confirmou) return;

  try {
    await excluirLogEstudo(uid, logId);
    state.studyLogs = state.studyLogs.filter((l) => l.id !== logId);
    renderizar();
    exibirBanner("info", "Registro de horas excluido.");
  } catch (erro) {
    exibirBanner("error", traduzirErroFirestore(erro));
  }
}

async function handleSalvarCronograma(itemId, cronograma) {
  const uid = state.user.uid;
  const item = state.studyItems.find((i) => i.id === itemId);
  if (!item) return;

  await atualizarItemEstudo(uid, item.id, { cronograma });
  item.cronograma = cronograma;
  renderizar();

  const temMeta = cronograma.minutosPorDia > 0 && cronograma.diasSemana.length > 0;
  exibirBanner(
    "success",
    temMeta
      ? `Cronograma de "${item.titulo}" atualizado.`
      : `Cronograma de "${item.titulo}" removido.`
  );
}

async function handleSalvarTemasImportados(itemId, temasRevisados, modo) {
  const item = state.studyItems.find((i) => i.id === itemId);
  if (!item) return;

  const resultado = aplicarTemasImportados(item, temasRevisados, modo);
  temasRevisados.forEach((t) => {
    if (t.id) state.expandedThemeIds.add(t.id);
  });

  await persistirAlteracaoTemas(item, resultado);
  exibirBanner(
    "success",
    `${temasRevisados.length} tema(s) salvo(s) em "${item.titulo}".`
  );
}

async function handleSalvarAvaliacao(itemId, examId, { tipo, data }) {
  const uid = state.user.uid;
  const item = state.studyItems.find((i) => i.id === itemId && i.tipo === "faculdade");
  if (!item) return;

  const atuais = ordenarAvaliacoes(item.avaliacoes);
  let atualizadas;
  if (examId) {
    atualizadas = atuais.map((av) => (av.id === examId ? { ...av, tipo, data } : av));
  } else {
    atualizadas = [...atuais, { id: gerarId(), tipo, data }];
  }
  const ordenadas = ordenarAvaliacoes(atualizadas);

  await atualizarItemEstudo(uid, item.id, { avaliacoes: ordenadas });
  item.avaliacoes = ordenadas;

  renderizar();
  exibirBanner(
    "success",
    examId ? `Avaliação ${tipo} atualizada.` : `Avaliação ${tipo} cadastrada.`
  );
}

async function handleExcluirAvaliacao(itemId, examId) {
  const uid = state.user.uid;
  const item = state.studyItems.find((i) => i.id === itemId && i.tipo === "faculdade");
  if (!item) return;

  const alvo = ordenarAvaliacoes(item.avaliacoes).find((av) => av.id === examId);
  if (!alvo) return;

  if (!window.confirm(`Excluir a avaliação ${alvo.tipo}?`)) return;

  try {
    const restantes = ordenarAvaliacoes(item.avaliacoes).filter((av) => av.id !== examId);
    await atualizarItemEstudo(uid, item.id, { avaliacoes: restantes });
    item.avaliacoes = restantes;
    renderizar();
    exibirBanner("info", `Avaliação ${alvo.tipo} excluída.`);
  } catch (erro) {
    exibirBanner("error", traduzirErroFirestore(erro));
  }
}

async function handleFinalizarESalvarCronometro() {
  const resumo = sincronizarTimer();
  if (!resumo) return;

  if (resumo.minutosEfetivos < 1) {
    exibirBanner(
      "info",
      "É necessário pelo menos 1 minuto efetivo de estudo para salvar. Continue estudando ou clique em Descartar."
    );
    return;
  }

  let nomeAlvo = "";
  let tipoAlvo = resumo.tipo;
  let semesterIdAlvo = null;

  if (resumo.tipo === "idioma") {
    const idioma = state.languages.find((l) => l.id === resumo.itemId);
    if (!idioma) {
      limparTimer();
      renderizar();
      exibirBanner("error", "O idioma vinculado ao cronômetro não foi encontrado.");
      return;
    }
    nomeAlvo = idioma.nome;
    tipoAlvo = "idioma";
  } else {
    const item = state.studyItems.find((i) => i.id === resumo.itemId);
    if (!item) {
      limparTimer();
      renderizar();
      exibirBanner("error", "O item vinculado ao cronômetro não foi encontrado.");
      return;
    }
    nomeAlvo = item.titulo;
    tipoAlvo = item.tipo;
    semesterIdAlvo = item.tipo === "faculdade" ? item.semesterId : null;
  }

  try {
    const dataHoje = hojeISO();
    const ano = Number(dataHoje.slice(0, 4));
    const duracaoMinutos = resumo.minutosEfetivos;

    const novoLog = await criarLogEstudo(state.user.uid, {
      tipo: tipoAlvo,
      itemId: resumo.itemId,
      semesterId: semesterIdAlvo,
      ano,
      data: dataHoje,
      duracaoMinutos
    });

    state.studyLogs.push(novoLog);
    limparTimer();
    renderizar();
    exibirBanner(
      "success",
      `Sessão de ${formatarMinutos(duracaoMinutos)} salva automaticamente em "${nomeAlvo}".`
    );
  } catch (erro) {
    exibirBanner("error", traduzirErroFirestore(erro));
  }
}

// --- Handlers de Idiomas (users/{uid}/languages) ---

async function handleCriarIdioma({ nome, plataforma, estrutura }) {
  const uid = state.user.uid;
  const niveis = estrutura === "open_english" ? criarNiveisOpenEnglish() : [];
  const novoIdioma = await criarIdioma(uid, {
    nome,
    plataforma,
    estrutura,
    niveis
  });
  state.languages.push(novoIdioma);

  renderizar();
  exibirBanner("success", `Idioma "${novoIdioma.nome}" criado com sucesso.`);
}

async function handleEditarIdioma(languageId, { nome, plataforma }) {
  const uid = state.user.uid;
  const idioma = state.languages.find((l) => l.id === languageId);
  if (!idioma) return;

  const atualizacao = {
    nome: nome.trim(),
    plataforma: plataforma || null
  };
  await atualizarIdioma(uid, idioma.id, atualizacao);
  Object.assign(idioma, atualizacao);
  atualizarNomeItemTimer(idioma.id, idioma.nome);

  renderizar();
  exibirBanner("success", `Idioma "${idioma.nome}" atualizado.`);
}

async function handleExcluirIdioma(languageId) {
  const uid = state.user.uid;
  const idioma = state.languages.find((l) => l.id === languageId);
  if (!idioma) return;

  const confirmou = window.confirm(
    `Excluir o idioma "${idioma.nome}" e todos os seus níveis e metas? Os registros de horas vinculados também serão removidos.`
  );
  if (!confirmou) return;

  try {
    await excluirIdioma(uid, idioma.id);
    const logsVinculados = state.studyLogs.filter((l) => l.itemId === idioma.id);
    await Promise.all(logsVinculados.map((l) => excluirLogEstudo(uid, l.id)));

    state.languages = state.languages.filter((l) => l.id !== idioma.id);
    state.studyLogs = state.studyLogs.filter((l) => l.itemId !== idioma.id);
    state.selectedLanguageId = null;
    state.currentView = "dashboard";

    const timerAtual = obterResumoTimer();
    if (timerAtual && timerAtual.itemId === idioma.id) {
      limparTimer();
    }

    renderizar();
    exibirBanner("info", `Idioma "${idioma.nome}" excluído.`);
  } catch (erro) {
    exibirBanner("error", traduzirErroFirestore(erro));
  }
}

async function handleSalvarNotebookIdioma(languageId, notebookUrl) {
  const uid = state.user.uid;
  const idioma = state.languages.find((l) => l.id === languageId);
  if (!idioma) return;

  await atualizarIdioma(uid, idioma.id, { notebookUrl: notebookUrl || null });
  idioma.notebookUrl = notebookUrl || null;
  renderizar();
  exibirBanner(
    "success",
    notebookUrl ? "Link do Notebook Gemini salvo." : "Link do Notebook Gemini removido."
  );
}

async function handleSalvarAnotacoesIdioma(languageId, quickNotes) {
  const uid = state.user.uid;
  const idioma = state.languages.find((l) => l.id === languageId);
  if (!idioma) return;

  const valor = typeof quickNotes === "string" ? quickNotes.trim() : "";
  await atualizarIdioma(uid, idioma.id, { quickNotes: valor });
  idioma.quickNotes = valor;
  renderizar();
  exibirBanner(
    "success",
    valor ? "Anotações rápidas salvas." : "Anotações rápidas limpas."
  );
}

async function persistirNiveisIdioma(idioma, novosNiveis) {
  const uid = state.user.uid;
  const ordenados = ordenarNiveisIdioma(novosNiveis);
  await atualizarIdioma(uid, idioma.id, { niveis: ordenados });
  idioma.niveis = ordenados;
  renderizar();
}

function abrirFluxoRegistrarHoras(tipoPreferido, itemIdPreferido = null) {
  const tipo =
    tipoPreferido ||
    (state.activeTab === "cursos"
      ? "curso"
      : state.activeTab === "idiomas"
        ? "idioma"
        : "faculdade");
  abrirModalRegistrarHoras({
    state,
    tipoInicial: tipo,
    itemIdInicial: itemIdPreferido,
    onSubmit: handleRegistrarHoras
  });
}

// --- Eventos de Autenticacao e Navegacao Principal ---

btnLoginGoogle.addEventListener("click", async () => {
  loginFeedback.hidden = true;
  btnLoginGoogle.disabled = true;

  try {
    await loginComGoogle();
  } catch (erro) {
    loginFeedback.textContent = traduzirErroAuth(erro);
    loginFeedback.className = "alert alert-error";
    loginFeedback.hidden = false;
  } finally {
    btnLoginGoogle.disabled = false;
  }
});

btnLogout.addEventListener("click", async () => {
  btnLogout.disabled = true;
  try {
    await logout();
  } catch (erro) {
    exibirBanner("error", `Erro ao sair: ${erro.message}`);
  } finally {
    btnLogout.disabled = false;
  }
});

btnGlobalLogHours.addEventListener("click", () => {
  if (state.currentView === "language-detail") {
    const idiomaAtual = obterIdiomaSelecionado();
    abrirFluxoRegistrarHoras("idioma", idiomaAtual ? idiomaAtual.id : null);
    return;
  }
  const itemAtual = state.currentView === "detail" ? obterItemSelecionado() : null;
  abrirFluxoRegistrarHoras(
    itemAtual ? itemAtual.tipo : undefined,
    itemAtual ? itemAtual.id : null
  );
});

tabButtons.forEach((btn) => {
  btn.addEventListener("click", () => {
    state.activeTab = btn.dataset.tab;
    state.currentView = "dashboard";
    state.selectedItemId = null;
    state.selectedLanguageId = null;
    limparBanner();
    renderizar();
  });
});

function fecharMenuDetalhe() {
  const menu = appView.querySelector("[data-detail-menu]");
  const trigger = appView.querySelector('[data-action="toggle-detail-menu"]');
  if (menu) menu.hidden = true;
  if (trigger) trigger.setAttribute("aria-expanded", "false");
}

// Fecha o menu suspenso de opcoes ao clicar fora ou pressionar Escape
document.addEventListener("click", (event) => {
  if (!event.target.closest(".dropdown-wrap")) {
    fecharMenuDetalhe();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    fecharMenuDetalhe();
  }
});

// --- Delegacao de eventos na area dinamica (#app-view) ---

appView.addEventListener("click", async (event) => {
  const actionEl = event.target.closest("[data-action]");
  if (!actionEl) return;

  const action = actionEl.dataset.action;

  if (action === "toggle-detail-menu") {
    event.stopPropagation();
    const wrap = actionEl.closest(".dropdown-wrap");
    const menu = wrap?.querySelector("[data-detail-menu]");
    if (!menu) return;
    const abrir = menu.hidden;
    menu.hidden = !abrir;
    actionEl.setAttribute("aria-expanded", abrir ? "true" : "false");
    return;
  }

  // Fecha o menu suspenso caso outra acao tenha sido acionada
  fecharMenuDetalhe();

  // Evita conflito ao clicar em checkbox/botoes dentro do <summary> do acordeao ou em acoes rapidas de cartoes
  if (
    action === "edit-theme" ||
    action === "delete-theme" ||
    action === "open-edit-level" ||
    action === "delete-level"
  ) {
    event.preventDefault();
    event.stopPropagation();
  } else if (
    action === "toggle-theme" ||
    action === "toggle-level" ||
    action === "toggle-item-status"
  ) {
    event.stopPropagation();
  }

  switch (action) {
    case "open-item": {
      state.selectedItemId = actionEl.dataset.itemId;
      state.selectedLanguageId = null;
      state.currentView = "detail";
      state.expandedThemeIds = new Set();
      renderizar();
      break;
    }

    case "open-language": {
      state.selectedLanguageId = actionEl.dataset.languageId;
      state.selectedItemId = null;
      state.activeTab = "idiomas";
      state.currentView = "language-detail";
      state.expandedLevelIds = new Set();
      renderizar();
      break;
    }

    case "back-to-dashboard": {
      state.currentView = "dashboard";
      state.selectedItemId = null;
      state.selectedLanguageId = null;
      renderizar();
      break;
    }

    case "open-log-hours": {
      abrirFluxoRegistrarHoras(actionEl.dataset.tipo, actionEl.dataset.itemId || null);
      break;
    }

    case "open-new-semester": {
      abrirModalNovoSemestre({
        temSemestreAtivo: Boolean(obterSemestreAtivo()),
        onSubmit: handleCriarSemestre
      });
      break;
    }

    case "open-edit-semester-dates": {
      const ativo = obterSemestreAtivo();
      if (ativo) {
        abrirModalEditarDatasSemestre({
          semester: ativo,
          onSubmit: handleEditarDatasSemestre
        });
      }
      break;
    }

    case "open-add-important-date": {
      const ativo = obterSemestreAtivo();
      if (!ativo) break;
      abrirModalDataImportante({
        onSubmit: (dados) => handleSalvarDataImportante(null, dados)
      });
      break;
    }

    case "open-edit-important-date": {
      const ativo = obterSemestreAtivo();
      if (!ativo) break;
      const dateId = actionEl.dataset.dateId;
      const alvo = ordenarDatasImportantes(ativo.datasImportantes).find((d) => d.id === dateId);
      if (!alvo) break;
      abrirModalDataImportante({
        dataImportante: alvo,
        onSubmit: (dados) => handleSalvarDataImportante(alvo.id, dados)
      });
      break;
    }

    case "delete-important-date": {
      await handleExcluirDataImportante(actionEl.dataset.dateId);
      break;
    }

    case "archive-semester": {
      await handleArquivarSemestreAtual();
      break;
    }

    case "rename-semester": {
      const sem = state.semesters.find((s) => s.id === actionEl.dataset.semesterId);
      if (!sem) break;
      abrirModalItem({
        tituloModal: "Renomear Semestre",
        valorInicial: sem.nome,
        placeholder: "Ex.: 2026.2",
        labelBotao: "Salvar Nome",
        onSubmit: (novoNome) => handleRenomearSemestre(sem.id, novoNome)
      });
      break;
    }

    case "open-history": {
      abrirModalHistoricoSemestres({
        state,
        onSelectItem: (itemId) => {
          state.selectedItemId = itemId;
          state.currentView = "detail";
          state.expandedThemeIds = new Set();
          renderizar();
        },
        onActivateSemester: handleAtivarSemestre,
        onRenameSemester: (semesterId) => {
          const sem = state.semesters.find((s) => s.id === semesterId);
          if (!sem) return;
          abrirModalItem({
            tituloModal: "Renomear Semestre",
            valorInicial: sem.nome,
            placeholder: "Ex.: 2026.1",
            labelBotao: "Salvar Nome",
            onSubmit: async (novoNome) => {
              await handleRenomearSemestre(sem.id, novoNome);
            }
          });
        },
        onDeleteSemester: (semesterId) => {
          const sem = state.semesters.find((s) => s.id === semesterId);
          if (!sem) return;
          const qtdDisciplinas = state.studyItems.filter(
            (item) => item.tipo === "faculdade" && item.semesterId === sem.id
          ).length;
          abrirModalConfirmarExclusaoSemestre({
            semester: sem,
            qtdDisciplinas,
            onConfirm: () => handleExcluirSemestreDefinitivamente(sem.id)
          });
        }
      });
      break;
    }

    case "open-new-language": {
      abrirModalIdioma({
        onSubmit: handleCriarIdioma
      });
      break;
    }

    case "edit-language": {
      const idioma = state.languages.find((l) => l.id === actionEl.dataset.languageId);
      if (!idioma) break;
      abrirModalIdioma({
        idioma,
        onSubmit: (dados) => handleEditarIdioma(idioma.id, dados)
      });
      break;
    }

    case "delete-language": {
      await handleExcluirIdioma(actionEl.dataset.languageId);
      break;
    }

    case "edit-language-notebook": {
      const idioma = state.languages.find((l) => l.id === actionEl.dataset.languageId);
      if (!idioma) break;
      abrirModalNotebook({
        item: { titulo: idioma.nome, notebookUrl: idioma.notebookUrl },
        onSubmit: (notebookUrl) => handleSalvarNotebookIdioma(idioma.id, notebookUrl)
      });
      break;
    }

    case "remove-language-notebook": {
      const idioma = state.languages.find((l) => l.id === actionEl.dataset.languageId);
      if (!idioma) break;
      if (!window.confirm("Remover o link do Notebook Gemini deste idioma?")) break;
      try {
        await handleSalvarNotebookIdioma(idioma.id, null);
      } catch (erro) {
        exibirBanner("error", traduzirErroFirestore(erro));
      }
      break;
    }

    case "edit-language-quick-notes": {
      const idioma = state.languages.find((l) => l.id === actionEl.dataset.languageId);
      if (!idioma) break;
      abrirModalAnotacoesRapidas({
        titulo: idioma.nome,
        quickNotes: idioma.quickNotes || "",
        onSubmit: (texto) => handleSalvarAnotacoesIdioma(idioma.id, texto)
      });
      break;
    }

    case "open-add-level": {
      const idioma = obterIdiomaSelecionado();
      if (!idioma) break;
      abrirModalNivelIdioma({
        onSubmit: async ({ titulo, tipoCertificado, dataConclusao, linkCertificado }) => {
          let atualizados = adicionarNivelIdioma(idioma, { titulo, tipoCertificado });
          const novoNivel = atualizados[atualizados.length - 1];
          if (novoNivel && (dataConclusao || linkCertificado)) {
            atualizados = editarNivelIdioma(
              { ...idioma, niveis: atualizados },
              novoNivel.id,
              { dataConclusao, linkCertificado }
            );
          }
          if (novoNivel) {
            state.expandedLevelIds.add(novoNivel.id);
          }
          await persistirNiveisIdioma(idioma, atualizados);
          exibirBanner("success", `Nível "${titulo}" adicionado.`);
        }
      });
      break;
    }

    case "open-edit-level": {
      const idioma = obterIdiomaSelecionado();
      const levelId = actionEl.dataset.levelId;
      const nivel = ordenarNiveisIdioma(idioma?.niveis).find((n) => n.id === levelId);
      if (!idioma || !nivel) break;
      abrirModalNivelIdioma({
        nivel,
        onSubmit: async (dados) => {
          const atualizados = editarNivelIdioma(idioma, nivel.id, dados);
          await persistirNiveisIdioma(idioma, atualizados);
          exibirBanner("success", `Nível "${dados.titulo}" atualizado.`);
        }
      });
      break;
    }

    case "delete-level": {
      const idioma = obterIdiomaSelecionado();
      const levelId = actionEl.dataset.levelId;
      const nivel = ordenarNiveisIdioma(idioma?.niveis).find((n) => n.id === levelId);
      if (!idioma || !nivel) break;
      if (!window.confirm(`Excluir o nível "${nivel.titulo}" e todas as suas metas internas?`)) {
        break;
      }
      try {
        state.expandedLevelIds.delete(levelId);
        const atualizados = excluirNivelIdioma(idioma, levelId);
        await persistirNiveisIdioma(idioma, atualizados);
        exibirBanner("info", `Nível "${nivel.titulo}" excluído.`);
      } catch (erro) {
        exibirBanner("error", traduzirErroFirestore(erro));
      }
      break;
    }

    case "edit-level-goal": {
      const idioma = obterIdiomaSelecionado();
      const { levelId, goalId } = actionEl.dataset;
      const nivel = ordenarNiveisIdioma(idioma?.niveis).find((n) => n.id === levelId);
      const meta = nivel?.metas.find((m) => m.id === goalId);
      if (!idioma || !meta) break;
      abrirModalItem({
        tituloModal: "Editar Meta",
        valorInicial: meta.titulo,
        labelBotao: "Salvar",
        onSubmit: async (novoTitulo) => {
          const atualizados = editarMetaNivel(idioma, levelId, goalId, novoTitulo);
          await persistirNiveisIdioma(idioma, atualizados);
        }
      });
      break;
    }

    case "delete-level-goal": {
      const idioma = obterIdiomaSelecionado();
      const { levelId, goalId } = actionEl.dataset;
      const nivel = ordenarNiveisIdioma(idioma?.niveis).find((n) => n.id === levelId);
      const meta = nivel?.metas.find((m) => m.id === goalId);
      if (!idioma || !meta) break;
      if (!window.confirm(`Excluir a meta "${meta.titulo}"?`)) break;
      try {
        const atualizados = excluirMetaNivel(idioma, levelId, goalId);
        await persistirNiveisIdioma(idioma, atualizados);
      } catch (erro) {
        exibirBanner("error", traduzirErroFirestore(erro));
      }
      break;
    }

    case "open-new-item": {
      const tipo = actionEl.dataset.tipo;
      if (tipo === "curso") {
        abrirModalCurso({
          onSubmit: (dadosCurso) => handleCriarItem("curso", dadosCurso)
        });
      } else {
        abrirModalItem({
          tituloModal: "Nova Disciplina",
          placeholder: "Ex.: Estruturas de Dados",
          labelBotao: "Criar Disciplina",
          onSubmit: (titulo) => handleCriarItem("faculdade", titulo)
        });
      }
      break;
    }

    case "filter-courses": {
      state.courseStatusFilter = actionEl.dataset.status;
      renderizar();
      break;
    }

    case "stats-change-period": {
      state.statsPeriodMode = actionEl.dataset.period === "mensal" ? "mensal" : "semanal";
      renderizar();
      break;
    }

    case "toggle-item-status": {
      await handleAlternarStatusItem(actionEl.dataset.itemId);
      break;
    }

    case "open-import-ai": {
      const item = state.studyItems.find((i) => i.id === actionEl.dataset.itemId);
      if (!item) break;
      abrirModalImportarPlanoIA({
        item,
        onOrganizarComIA: async (dados) => {
          try {
            return await organizarPlanoComIA(dados);
          } catch (erro) {
            throw new Error(traduzirErroIA(erro));
          }
        },
        onSalvarTemas: (temasRevisados, modo) =>
          handleSalvarTemasImportados(item.id, temasRevisados, modo)
      });
      break;
    }

    case "open-edit-schedule": {
      const item = state.studyItems.find((i) => i.id === actionEl.dataset.itemId);
      if (!item) break;
      abrirModalCronograma({
        item,
        onSubmit: (cronograma) => handleSalvarCronograma(item.id, cronograma)
      });
      break;
    }

    case "edit-notebook": {
      const item = state.studyItems.find((i) => i.id === actionEl.dataset.itemId);
      if (!item) break;
      abrirModalNotebook({
        item,
        onSubmit: (notebookUrl) => handleSalvarNotebook(item.id, notebookUrl)
      });
      break;
    }

    case "remove-notebook": {
      const item = state.studyItems.find((i) => i.id === actionEl.dataset.itemId);
      if (!item) break;
      if (!window.confirm("Remover o link do Notebook Gemini deste item?")) break;
      try {
        await handleSalvarNotebook(item.id, null);
      } catch (erro) {
        exibirBanner("error", traduzirErroFirestore(erro));
      }
      break;
    }

    case "edit-quick-notes": {
      const item = state.studyItems.find((i) => i.id === actionEl.dataset.itemId);
      if (!item) break;
      abrirModalAnotacoesRapidas({
        titulo: item.titulo,
        quickNotes: item.quickNotes || "",
        onSubmit: (texto) => handleSalvarAnotacoesItem(item.id, texto)
      });
      break;
    }

    case "edit-course": {
      const item = state.studyItems.find((i) => i.id === actionEl.dataset.itemId);
      if (!item || item.tipo !== "curso") break;
      abrirModalCurso({
        curso: item,
        onSubmit: (dadosCurso) => handleAtualizarCurso(item.id, dadosCurso)
      });
      break;
    }

    case "open-ai-schedule": {
      const item = state.studyItems.find(
        (i) => i.id === actionEl.dataset.itemId && i.tipo === "faculdade"
      );
      if (!item) break;
      const progresso = calcularProgressoItem(item);
      const modulosPendentes = Math.max(0, progresso.totalModulos - progresso.modulosConcluidos);
      const hoje = hojeISO();
      const avaliacoesFuturas = ordenarAvaliacoes(item.avaliacoes).filter(
        (av) => av.data >= hoje
      );
      const semestreDisciplina = state.semesters.find((s) => s.id === item.semesterId) || null;
      const statusInicioSemestre = calcularStatusInicioSemestre(semestreDisciplina?.dataInicio);

      abrirModalSugerirCronogramaIA({
        item,
        onGerarSugestao: async ({ diasCorridos, dataAlvo, diasPreferenciais }) => {
          const semanasEstimadas = Math.max(1, Math.ceil(diasCorridos / 7));
          try {
            return await sugerirCronogramaComIA({
              titulo: item.titulo,
              modulosPendentes,
              totalModulos: progresso.totalModulos,
              diasCorridos,
              dataAlvo,
              semanasEstimadas,
              avaliacoesFuturas,
              diasPreferenciais,
              dataInicioSemestre: statusInicioSemestre.futuro
                ? semestreDisciplina.dataInicio
                : null,
              diasParaInicioSemestre: statusInicioSemestre.futuro
                ? statusInicioSemestre.diasRestantes
                : 0
            });
          } catch (erro) {
            throw new Error(traduzirErroIA(erro, { manterTexto: false }));
          }
        },
        onAplicarSugestao: (cronograma) => handleSalvarCronograma(item.id, cronograma)
      });
      break;
    }

    case "open-add-exam": {
      const item = state.studyItems.find(
        (i) => i.id === actionEl.dataset.itemId && i.tipo === "faculdade"
      );
      if (!item) break;
      abrirModalAvaliacao({
        item,
        onSubmit: (dados) => handleSalvarAvaliacao(item.id, null, dados)
      });
      break;
    }

    case "open-edit-exam": {
      const item = state.studyItems.find(
        (i) => i.id === actionEl.dataset.itemId && i.tipo === "faculdade"
      );
      if (!item) break;
      const examId = actionEl.dataset.examId;
      const avaliacao = ordenarAvaliacoes(item.avaliacoes).find((av) => av.id === examId);
      if (!avaliacao) break;
      abrirModalAvaliacao({
        item,
        avaliacao,
        onSubmit: (dados) => handleSalvarAvaliacao(item.id, avaliacao.id, dados)
      });
      break;
    }

    case "delete-exam": {
      await handleExcluirAvaliacao(actionEl.dataset.itemId, actionEl.dataset.examId);
      break;
    }

    case "timer-select-mode": {
      state.timerDraftMode = actionEl.dataset.mode === "pomodoro" ? "pomodoro" : "livre";
      renderizar();
      break;
    }

    case "timer-select-preset": {
      state.timerDraftPreset = actionEl.dataset.preset === "50_10" ? "50_10" : "25_5";
      renderizar();
      break;
    }

    case "timer-start": {
      const tipoTimer = actionEl.dataset.tipo;
      let alvoId = actionEl.dataset.itemId;
      let nomeAlvo = "";
      let tipoFinal = "faculdade";

      if (tipoTimer === "idioma") {
        const idioma = state.languages.find((l) => l.id === alvoId);
        if (!idioma) break;
        nomeAlvo = idioma.nome;
        tipoFinal = "idioma";
      } else {
        const item = state.studyItems.find((i) => i.id === alvoId);
        if (!item) break;
        nomeAlvo = item.titulo;
        tipoFinal = item.tipo;
      }

      try {
        iniciarTimer({
          itemId: alvoId,
          tipo: tipoFinal,
          nomeItem: nomeAlvo,
          modo: state.timerDraftMode,
          presetPomodoro: state.timerDraftPreset
        });
        renderizar();
      } catch (erro) {
        exibirBanner("error", erro.message);
      }
      break;
    }

    case "timer-pause": {
      pausarTimer();
      renderizar();
      break;
    }

    case "timer-resume": {
      retomarTimer();
      renderizar();
      break;
    }

    case "timer-skip-break": {
      pularPausaPomodoro();
      renderizar();
      exibirBanner("info", "Pausa pulada. Novo ciclo de foco iniciado.");
      break;
    }

    case "timer-finish": {
      await handleFinalizarESalvarCronometro();
      break;
    }

    case "timer-discard": {
      if (!window.confirm("Descartar o tempo deste cronômetro sem salvar?")) break;
      limparTimer();
      renderizar();
      exibirBanner("info", "Cronômetro descartado.");
      break;
    }

    case "rename-item": {
      const item = state.studyItems.find((i) => i.id === actionEl.dataset.itemId);
      if (!item) break;
      abrirModalItem({
        tituloModal: item.tipo === "curso" ? "Renomear Curso" : "Renomear Disciplina",
        valorInicial: item.titulo,
        labelBotao: "Salvar Nome",
        onSubmit: (novoTitulo) => handleRenomearItem(item.id, novoTitulo)
      });
      break;
    }

    case "delete-item": {
      await handleExcluirItem(actionEl.dataset.itemId);
      break;
    }

    case "edit-theme": {
      const item = obterItemSelecionado();
      const temaId = actionEl.dataset.temaId;
      const tema = item?.temas?.find((t) => t.id === temaId);
      if (!item || !tema) break;

      abrirModalItem({
        tituloModal: "Editar Tema",
        valorInicial: tema.titulo,
        labelBotao: "Salvar Tema",
        onSubmit: async (novoTitulo) => {
          const resultado = editarTema(item, temaId, novoTitulo);
          await persistirAlteracaoTemas(item, resultado);
        }
      });
      break;
    }

    case "delete-theme": {
      const item = obterItemSelecionado();
      const temaId = actionEl.dataset.temaId;
      const tema = item?.temas?.find((t) => t.id === temaId);
      if (!item || !tema) break;

      const textoVinculados =
        item.tipo === "curso"
          ? "todas as aulas vinculadas"
          : "todos os módulos vinculados";
      if (!window.confirm(`Excluir o tema "${tema.titulo}" e ${textoVinculados}?`)) {
        break;
      }

      try {
        const resultado = excluirTema(item, temaId);
        state.expandedThemeIds.delete(temaId);
        await persistirAlteracaoTemas(item, resultado);
      } catch (erro) {
        exibirBanner("error", traduzirErroFirestore(erro));
      }
      break;
    }

    case "edit-module": {
      const item = obterItemSelecionado();
      const { temaId, moduloId } = actionEl.dataset;
      const tema = item?.temas?.find((t) => t.id === temaId);
      const modulo = tema?.modulos?.find((m) => m.id === moduloId);
      if (!item || !modulo) break;

      const rotulos = obterRotulosTipo(item.tipo);
      abrirModalItem({
        tituloModal: rotulos.editarUnidade,
        valorInicial: modulo.titulo,
        labelBotao: "Salvar",
        onSubmit: async (novoTitulo) => {
          const resultado = editarModulo(item, temaId, moduloId, novoTitulo);
          await persistirAlteracaoTemas(item, resultado);
        }
      });
      break;
    }

    case "delete-module": {
      const item = obterItemSelecionado();
      const { temaId, moduloId } = actionEl.dataset;
      const tema = item?.temas?.find((t) => t.id === temaId);
      const modulo = tema?.modulos?.find((m) => m.id === moduloId);
      if (!item || !modulo) break;

      if (!window.confirm(`Excluir "${modulo.titulo}"?`)) break;

      try {
        const resultado = excluirModulo(item, temaId, moduloId);
        await persistirAlteracaoTemas(item, resultado);
      } catch (erro) {
        exibirBanner("error", traduzirErroFirestore(erro));
      }
      break;
    }

    case "delete-log": {
      await handleExcluirLog(actionEl.dataset.logId);
      break;
    }

    default:
      break;
  }
});

// Suporte a teclado (Enter / Espaco) para abrir cartoes de disciplina/curso/idioma
appView.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  const card = event.target.closest('[data-action="open-item"], [data-action="open-language"]');
  if (!card) return;
  event.preventDefault();
  card.click();
});

// Eventos de mudanca (select de ano e checkboxes de modulo/tema)
appView.addEventListener("change", async (event) => {
  const target = event.target;
  const action = target.dataset.action;

  if (action === "change-course-year") {
    state.selectedCourseYear = target.value === "todos" ? "todos" : String(target.value);
    renderizar();
    return;
  }

  if (action === "stats-change-courses-year") {
    state.statsCompletedCoursesYear = target.value === "todos" ? "todos" : String(target.value);
    renderizar();
    return;
  }

  if (action === "stats-change-month") {
    state.statsHistoryMonth = String(target.value || mesAtualChave());
    renderizar();
    return;
  }

  if (action === "toggle-module") {
    const item = obterItemSelecionado();
    if (!item) return;

    const { temaId, moduloId } = target.dataset;
    state.expandedThemeIds.add(temaId);

    try {
      const resultado = alternarModulo(item, temaId, moduloId, target.checked);
      await persistirAlteracaoTemas(item, resultado);
    } catch (erro) {
      exibirBanner("error", traduzirErroFirestore(erro));
      renderizar();
    }
    return;
  }

  if (action === "toggle-theme") {
    const item = obterItemSelecionado();
    if (!item) return;

    const { temaId } = target.dataset;
    try {
      const resultado = alternarTema(item, temaId, target.checked);
      await persistirAlteracaoTemas(item, resultado);
    } catch (erro) {
      exibirBanner("error", traduzirErroFirestore(erro));
      renderizar();
    }
    return;
  }

  if (action === "toggle-level") {
    const idioma = obterIdiomaSelecionado();
    if (!idioma) return;
    const { levelId } = target.dataset;
    try {
      const atualizados = alternarNivelIdioma(idioma, levelId, target.checked);
      await persistirNiveisIdioma(idioma, atualizados);
    } catch (erro) {
      exibirBanner("error", traduzirErroFirestore(erro));
      renderizar();
    }
    return;
  }

  if (action === "toggle-level-goal") {
    const idioma = obterIdiomaSelecionado();
    if (!idioma) return;
    const { levelId, goalId } = target.dataset;
    state.expandedLevelIds.add(levelId);
    try {
      const atualizados = alternarMetaNivel(idioma, levelId, goalId, target.checked);
      await persistirNiveisIdioma(idioma, atualizados);
    } catch (erro) {
      exibirBanner("error", traduzirErroFirestore(erro));
      renderizar();
    }
  }
});

// Preserva o estado aberto/fechado de cada acordeao (<details>) e dos paineis de Cronograma da Semana
appView.addEventListener(
  "toggle",
  (event) => {
    const details = event.target;
    if (!(details instanceof HTMLDetailsElement)) return;

    if (details.hasAttribute("data-exams-panel")) {
      state.examsExpandedFaculdade = details.open;
      return;
    }

    if (details.hasAttribute("data-important-dates-panel")) {
      state.importantDatesExpandedFaculdade = details.open;
      return;
    }

    if (details.hasAttribute("data-schedule-panel")) {
      const painelTipo = details.dataset.schedulePanel;
      if (painelTipo === "curso") {
        state.scheduleExpandedCursos = details.open;
      } else {
        state.scheduleExpandedFaculdade = details.open;
      }
      return;
    }

    const levelId = details.dataset.levelId;
    if (levelId) {
      if (details.open) {
        state.expandedLevelIds.add(levelId);
      } else {
        state.expandedLevelIds.delete(levelId);
      }
      return;
    }

    const temaId = details.dataset.temaId;
    if (!temaId) return;

    if (details.open) {
      state.expandedThemeIds.add(temaId);
    } else {
      state.expandedThemeIds.delete(temaId);
    }
  },
  true
);

// Formularios inline da Tela de Detalhe (adicionar tema, modulo ou meta de nivel de idioma)
appView.addEventListener("submit", async (event) => {
  const form = event.target.closest("form[data-action]");
  if (!form) return;
  event.preventDefault();

  const action = form.dataset.action;
  const input = form.querySelector('input[name="titulo"]');
  const titulo = input?.value.trim();
  if (!titulo) return;

  if (action === "add-level-goal") {
    const idioma = obterIdiomaSelecionado();
    if (!idioma) return;
    const levelId = form.dataset.levelId;
    state.expandedLevelIds.add(levelId);
    try {
      const atualizados = adicionarMetaNivel(idioma, levelId, titulo);
      await persistirNiveisIdioma(idioma, atualizados);
    } catch (erro) {
      exibirBanner("error", traduzirErroFirestore(erro));
    }
    return;
  }

  const item = obterItemSelecionado();
  if (!item) return;

  try {
    if (action === "add-theme") {
      const resultado = adicionarTema(item, titulo);
      const novoTema = resultado.temas[resultado.temas.length - 1];
      if (novoTema) {
        state.expandedThemeIds.add(novoTema.id);
      }
      await persistirAlteracaoTemas(item, resultado);
    } else if (action === "add-module") {
      const temaId = form.dataset.temaId;
      state.expandedThemeIds.add(temaId);
      const resultado = adicionarModulo(item, temaId, titulo);
      await persistirAlteracaoTemas(item, resultado);
    }
  } catch (erro) {
    exibirBanner("error", traduzirErroFirestore(erro));
  }
});

// Clique na barra global do cronometro leva de volta ao item em estudo
if (btnTimerGlobalOpen) {
  btnTimerGlobalOpen.addEventListener("click", () => {
    const resumo = obterResumoTimer();
    if (!resumo) return;
    if (resumo.tipo === "idioma") {
      state.activeTab = "idiomas";
      state.selectedLanguageId = resumo.itemId;
      state.selectedItemId = null;
      state.currentView = "language-detail";
    } else {
      state.activeTab = resumo.tipo === "curso" ? "cursos" : "faculdade";
      state.selectedItemId = resumo.itemId;
      state.selectedLanguageId = null;
      state.currentView = "detail";
    }
    renderizar();
  });
}

// Inicializa o motor do cronometro (restaura estado salvo no localStorage e sincroniza segundo plano)
inicializarTimer({
  onTick: (resumo) => {
    atualizarElementosCronometroNoDOM(resumo);
  },
  onPhaseChange: (transicao, resumo) => {
    if (state.user) {
      exibirBanner("info", transicao.mensagem);
      if (estaNaTelaDoItemTimer(resumo)) {
        renderizar();
      }
    }
  }
});

// --- Inicializacao da sessao ---
observarSessao(async (user) => {
  state.user = user;

  if (user) {
    preencherDadosUsuario(user);
    limparBanner();
    mostrarTela("app");
    await carregarEstadoInicial(user.uid);
    atualizarElementosCronometroNoDOM(obterResumoTimer());
  } else {
    destruirGraficosStats();
    state.semesters = [];
    state.studyItems = [];
    state.studyLogs = [];
    state.languages = [];
    state.selectedItemId = null;
    state.selectedLanguageId = null;
    state.currentView = "dashboard";
    if (timerGlobalBar) timerGlobalBar.hidden = true;
    mostrarTela("login");
  }
});
