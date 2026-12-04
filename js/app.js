// Ponto de entrada da aplicacao (Fase 2: MVP Manual - Nucleo de Dados)
import {
  loginComGoogle,
  logout,
  observarSessao,
  traduzirErroAuth
} from "./auth.js";
import {
  atualizarItemEstudo,
  atualizarSemestre,
  carregarDadosUsuario,
  criarItemEstudo,
  criarLogEstudo,
  criarSemestre,
  excluirItemEstudo,
  excluirLogEstudo,
  salvarPreferencias,
  traduzirErroFirestore
} from "./db.js";
import {
  adicionarModulo,
  adicionarTema,
  alternarModulo,
  alternarTema,
  aplicarTemasImportados,
  editarModulo,
  editarTema,
  excluirModulo,
  excluirTema,
  horasMinutosParaTotalMinutos
} from "./logic.js";
import { renderizarDashboard } from "./ui-dashboard.js";
import { renderizarDetalhe } from "./ui-detail.js";
import {
  abrirModalConfirmarRestauracao,
  abrirModalCronograma,
  abrirModalEditarDataFim,
  abrirModalHistoricoSemestres,
  abrirModalImportarPlanoIA,
  abrirModalItem,
  abrirModalNovoSemestre,
  abrirModalRegistrarHoras
} from "./ui-modals.js";
import {
  exportarBackupUsuario,
  lerEValidarArquivoBackup,
  restaurarBackupUsuario
} from "./backup.js";
import { organizarPlanoComIA, traduzirErroIA } from "./ai.js";

// --- Referencias de DOM fixas ---
const telaCarregando = document.getElementById("screen-loading");
const telaLogin = document.getElementById("screen-login");
const telaApp = document.getElementById("screen-app");

const btnLoginGoogle = document.getElementById("btn-login-google");
const loginFeedback = document.getElementById("login-feedback");
const btnLogout = document.getElementById("btn-logout");
const btnGlobalLogHours = document.getElementById("btn-global-log-hours");

const userAvatar = document.getElementById("user-avatar");
const userName = document.getElementById("user-name");
const userEmail = document.getElementById("user-email");

const tabButtons = document.querySelectorAll("[data-tab]");
const appView = document.getElementById("app-view");
const appBanner = document.getElementById("app-banner");

// --- Estado central da aplicacao ---
const state = {
  user: null,
  preferences: { activeSemesterId: null, ultimoBackupEm: null },
  semesters: [],
  studyItems: [],
  studyLogs: [],
  activeTab: "faculdade",
  currentView: "dashboard",
  selectedItemId: null,
  selectedCourseYear: new Date().getFullYear(),
  courseStatusFilter: "todos",
  expandedThemeIds: new Set(),
  scheduleExpanded: false
};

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

function renderizar() {
  atualizarAbasUI();
  if (state.currentView === "detail" && state.selectedItemId) {
    renderizarDetalhe(appView, state);
  } else {
    state.currentView = "dashboard";
    renderizarDashboard(appView, state);
  }
}

function obterSemestreAtivo() {
  return state.semesters.find((s) => s.id === state.preferences.activeSemesterId) || null;
}

function obterItemSelecionado() {
  return state.studyItems.find((i) => i.id === state.selectedItemId) || null;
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

async function handleEditarDataFimSemestre(novaDataFim) {
  const uid = state.user.uid;
  const ativo = obterSemestreAtivo();
  if (!ativo) return;

  await atualizarSemestre(uid, ativo.id, { dataFim: novaDataFim });
  ativo.dataFim = novaDataFim;

  renderizar();
  exibirBanner("success", "Data final do semestre atualizada.");
}

async function handleArquivarSemestreAtual() {
  const uid = state.user.uid;
  const ativo = obterSemestreAtivo();
  if (!ativo) return;

  const confirmou = window.confirm(
    `Arquivar o semestre "${ativo.nome}"? Suas disciplinas e horas continuarao disponiveis no Historico Arquivado.`
  );
  if (!confirmou) return;

  try {
    await atualizarSemestre(uid, ativo.id, { status: "arquivado" });
    await salvarPreferencias(uid, { activeSemesterId: null });
    ativo.status = "arquivado";
    state.preferences.activeSemesterId = null;

    renderizar();
    exibirBanner("info", `Semestre "${ativo.nome}" movido para o Historico Arquivado.`);
  } catch (erro) {
    exibirBanner("error", traduzirErroFirestore(erro));
  }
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

async function handleCriarItem(tipo, titulo) {
  const uid = state.user.uid;
  const semesterId = tipo === "faculdade" ? state.preferences.activeSemesterId : null;

  if (tipo === "faculdade" && !semesterId) {
    throw new Error("Crie ou ative um semestre antes de adicionar disciplinas.");
  }

  const novoItem = await criarItemEstudo(uid, { tipo, titulo, semesterId });
  state.studyItems.push(novoItem);

  renderizar();
  exibirBanner(
    "success",
    `${tipo === "curso" ? "Curso" : "Disciplina"} "${novoItem.titulo}" criado(a) com sucesso.`
  );
}

async function handleRenomearItem(itemId, novoTitulo) {
  const uid = state.user.uid;
  const item = state.studyItems.find((i) => i.id === itemId);
  if (!item) return;

  await atualizarItemEstudo(uid, item.id, { titulo: novoTitulo });
  item.titulo = novoTitulo;

  renderizar();
  exibirBanner("success", "Nome atualizado com sucesso.");
}

async function handleAlternarStatusItem(itemId) {
  const uid = state.user.uid;
  const item = state.studyItems.find((i) => i.id === itemId);
  if (!item) return;

  const novoStatus = item.status === "finalizado" ? "em_andamento" : "finalizado";
  try {
    await atualizarItemEstudo(uid, item.id, { status: novoStatus });
    item.status = novoStatus;
    renderizar();
    exibirBanner(
      "success",
      novoStatus === "finalizado"
        ? `"${item.titulo}" marcado como Finalizado.`
        : `"${item.titulo}" reaberto para Em andamento.`
    );
  } catch (erro) {
    exibirBanner("error", traduzirErroFirestore(erro));
  }
}

async function handleExcluirItem(itemId) {
  const uid = state.user.uid;
  const item = state.studyItems.find((i) => i.id === itemId);
  if (!item) return;

  const confirmou = window.confirm(
    `Excluir "${item.titulo}" e todos os seus temas/modulos? Os registros de horas vinculados tambem serao removidos.`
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

    renderizar();
    exibirBanner("info", `"${item.titulo}" foi excluido.`);
  } catch (erro) {
    exibirBanner("error", traduzirErroFirestore(erro));
  }
}

async function persistirAlteracaoTemas(item, resultado) {
  const uid = state.user.uid;
  const statusAnterior = item.status;

  await atualizarItemEstudo(uid, item.id, {
    temas: resultado.temas,
    status: resultado.status
  });

  item.temas = resultado.temas;
  item.status = resultado.status;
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
  const item = state.studyItems.find((i) => i.id === itemId);
  if (!item) {
    throw new Error("Item de estudo nao encontrado.");
  }

  const duracaoMinutos = horasMinutosParaTotalMinutos(horas, minutos);
  const ano = Number(data.slice(0, 4));
  const semesterId = tipo === "faculdade" ? item.semesterId : null;

  const novoLog = await criarLogEstudo(uid, {
    tipo,
    itemId,
    semesterId,
    ano,
    data,
    duracaoMinutos
  });

  state.studyLogs.push(novoLog);

  // Se registrou horas em curso de outro ano, mantem o ano visivel ou atualiza se for o mesmo
  renderizar();
  exibirBanner(
    "success",
    `Bloco de ${horas}h ${minutos}m registrado em "${item.titulo}".`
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

function abrirFluxoRegistrarHoras(tipoPreferido, itemIdPreferido = null) {
  const tipo = tipoPreferido || (state.activeTab === "cursos" ? "curso" : "faculdade");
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
    limparBanner();
    renderizar();
  });
});

// --- Delegacao de eventos na area dinamica (#app-view) ---

appView.addEventListener("click", async (event) => {
  const actionEl = event.target.closest("[data-action]");
  if (!actionEl) return;

  const action = actionEl.dataset.action;

  // Evita conflito quando clica em botoes/checkboxes dentro do <summary> do acordeao
  if (
    action === "toggle-theme" ||
    action === "edit-theme" ||
    action === "delete-theme"
  ) {
    event.stopPropagation();
  }

  switch (action) {
    case "open-item": {
      state.selectedItemId = actionEl.dataset.itemId;
      state.currentView = "detail";
      state.expandedThemeIds = new Set();
      renderizar();
      break;
    }

    case "back-to-dashboard": {
      state.currentView = "dashboard";
      state.selectedItemId = null;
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

    case "open-edit-semester-end": {
      const ativo = obterSemestreAtivo();
      if (ativo) {
        abrirModalEditarDataFim({
          semester: ativo,
          onSubmit: handleEditarDataFimSemestre
        });
      }
      break;
    }

    case "archive-semester": {
      await handleArquivarSemestreAtual();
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
        onExportBackup: async () => {
          const resultado = await exportarBackupUsuario(state.user.uid);
          state.preferences.ultimoBackupEm = resultado.ultimoBackupEm;
          renderizar();
          return resultado;
        },
        onSelectBackupFile: async (arquivo) => {
          const backupValidado = await lerEValidarArquivoBackup(arquivo);
          abrirModalConfirmarRestauracao({
            backupValidado,
            onConfirm: async () => {
              await restaurarBackupUsuario(state.user.uid, backupValidado);
              state.selectedItemId = null;
              state.currentView = "dashboard";
              state.expandedThemeIds = new Set();
              await carregarEstadoInicial(state.user.uid);
              exibirBanner(
                "success",
                `Backup "${backupValidado.nomeArquivo}" restaurado com sucesso.`
              );
            }
          });
        }
      });
      break;
    }

    case "open-new-item": {
      const tipo = actionEl.dataset.tipo;
      abrirModalItem({
        tituloModal: tipo === "curso" ? "Novo Curso Complementar" : "Nova Disciplina",
        placeholder:
          tipo === "curso"
            ? "Ex.: JavaScript Moderno"
            : "Ex.: Estruturas de Dados",
        labelBotao: tipo === "curso" ? "Criar Curso" : "Criar Disciplina",
        onSubmit: (titulo) => handleCriarItem(tipo, titulo)
      });
      break;
    }

    case "filter-courses": {
      state.courseStatusFilter = actionEl.dataset.status;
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

      if (!window.confirm(`Excluir o tema "${tema.titulo}" e todos os seus modulos/aulas?`)) {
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

      abrirModalItem({
        tituloModal: item.tipo === "curso" ? "Editar Aula" : "Editar Modulo",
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

// Suporte a teclado (Enter / Espaco) para abrir cartoes de disciplina/curso
appView.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" && event.key !== " ") return;
  const card = event.target.closest('[data-action="open-item"]');
  if (!card) return;
  event.preventDefault();
  card.click();
});

// Eventos de mudanca (select de ano e checkboxes de modulo/tema)
appView.addEventListener("change", async (event) => {
  const target = event.target;
  const action = target.dataset.action;

  if (action === "change-course-year") {
    state.selectedCourseYear = Number(target.value);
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
  }
});

// Preserva o estado aberto/fechado de cada acordeao (<details>) e do Cronograma da Semana
appView.addEventListener(
  "toggle",
  (event) => {
    const details = event.target;
    if (!(details instanceof HTMLDetailsElement)) return;

    if (details.hasAttribute("data-schedule-panel")) {
      state.scheduleExpanded = details.open;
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

// Formularios inline da Tela de Detalhe (adicionar tema e adicionar modulo)
appView.addEventListener("submit", async (event) => {
  const form = event.target.closest("form[data-action]");
  if (!form) return;
  event.preventDefault();

  const item = obterItemSelecionado();
  if (!item) return;

  const action = form.dataset.action;
  const input = form.querySelector('input[name="titulo"]');
  const titulo = input?.value.trim();
  if (!titulo) return;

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

// --- Inicializacao da sessao ---
observarSessao(async (user) => {
  state.user = user;

  if (user) {
    preencherDadosUsuario(user);
    limparBanner();
    mostrarTela("app");
    await carregarEstadoInicial(user.uid);
  } else {
    state.semesters = [];
    state.studyItems = [];
    state.studyLogs = [];
    state.selectedItemId = null;
    state.currentView = "dashboard";
    mostrarTela("login");
  }
});
