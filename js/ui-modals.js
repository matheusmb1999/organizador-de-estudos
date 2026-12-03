// Modais da Fase 2: Registrar Horas, Semestre, Data Fim, Historico Arquivado e Novo/Editar Item
import {
  escapeHtml,
  formatarDataBR,
  formatarMinutos,
  hojeISO,
  ordenarSemestres,
  somarMinutosPorSemestre
} from "./logic.js";
import { formatarDataHoraBackup } from "./backup.js";

const modalBackdrop = document.getElementById("modal-backdrop");
const modalTitle = document.getElementById("modal-title");
const modalBody = document.getElementById("modal-body");
const btnCloseModal = document.getElementById("btn-close-modal");

/**
 * Abre o modal generico com titulo e conteudo HTML.
 */
function abrirModal(titulo, conteudoHtml) {
  modalTitle.textContent = titulo;
  modalBody.innerHTML = conteudoHtml;
  modalBackdrop.hidden = false;
  document.body.classList.add("modal-open");

  const primeiroCampo = modalBody.querySelector("input, select, button");
  if (primeiroCampo) {
    primeiroCampo.focus();
  }
}

/**
 * Fecha o modal atual.
 */
export function fecharModal() {
  modalBackdrop.hidden = true;
  modalBody.innerHTML = "";
  document.body.classList.remove("modal-open");
}

// Eventos globais de fechamento do modal (botao X, clique fora e tecla Escape)
btnCloseModal.addEventListener("click", fecharModal);
modalBackdrop.addEventListener("click", (event) => {
  if (event.target === modalBackdrop) {
    fecharModal();
  }
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !modalBackdrop.hidden) {
    fecharModal();
  }
});

/**
 * Modal A — Registrar Horas (acessivel de qualquer tela).
 */
export function abrirModalRegistrarHoras({
  state,
  tipoInicial = "faculdade",
  itemIdInicial = null,
  onSubmit
}) {
  const { studyItems, preferences } = state;

  function obterItensPorTipo(tipo) {
    if (tipo === "faculdade") {
      // Inclui disciplinas do semestre ativo e tambem o item pre-selecionado (caso seja arquivado)
      return studyItems
        .filter(
          (i) =>
            i.tipo === "faculdade" &&
            (i.semesterId === preferences.activeSemesterId || i.id === itemIdInicial)
        )
        .sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
    }
    return studyItems
      .filter((i) => i.tipo === "curso")
      .sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
  }

  abrirModal(
    "Registrar Horas de Estudo",
    `
      <form id="form-log-hours" class="modal-form">
        <div class="form-field">
          <label for="log-tipo">Tipo</label>
          <select id="log-tipo" name="tipo" class="input-select">
            <option value="faculdade" ${tipoInicial === "faculdade" ? "selected" : ""}>Faculdade</option>
            <option value="curso" ${tipoInicial === "curso" ? "selected" : ""}>Curso Complementar</option>
          </select>
        </div>

        <div class="form-field">
          <label for="log-item">Disciplina / Curso</label>
          <select id="log-item" name="itemId" class="input-select" required></select>
          <small id="log-item-hint" class="text-muted" hidden></small>
        </div>

        <div class="form-field">
          <label for="log-data">Data</label>
          <input id="log-data" name="data" type="date" class="input-text" value="${hojeISO()}" required>
        </div>

        <div class="form-row-2">
          <div class="form-field">
            <label for="log-horas">Horas</label>
            <input id="log-horas" name="horas" type="number" min="0" max="24" step="1" class="input-text" value="1" required>
          </div>
          <div class="form-field">
            <label for="log-minutos">Minutos</label>
            <input id="log-minutos" name="minutos" type="number" min="0" max="59" step="1" class="input-text" value="0" required>
          </div>
        </div>

        <div id="modal-form-error" class="alert alert-error" hidden></div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
          <button type="submit" id="btn-submit-log" class="btn btn-primary">Salvar Registro</button>
        </div>
      </form>
    `
  );

  const form = document.getElementById("form-log-hours");
  const selectTipo = document.getElementById("log-tipo");
  const selectItem = document.getElementById("log-item");
  const hintItem = document.getElementById("log-item-hint");
  const erroEl = document.getElementById("modal-form-error");
  const btnSubmit = document.getElementById("btn-submit-log");

  function popularItens(tipo, selecionarId = null) {
    const lista = obterItensPorTipo(tipo);
    if (lista.length === 0) {
      selectItem.innerHTML = `<option value="">Nenhum item disponivel</option>`;
      selectItem.disabled = true;
      btnSubmit.disabled = true;
      hintItem.textContent =
        tipo === "faculdade"
          ? "Crie um semestre ativo e ao menos uma disciplina antes de lancar horas."
          : "Cadastre ao menos um curso complementar antes de lancar horas.";
      hintItem.hidden = false;
      return;
    }

    selectItem.disabled = false;
    btnSubmit.disabled = false;
    hintItem.hidden = true;
    selectItem.innerHTML = lista
      .map(
        (item) =>
          `<option value="${escapeHtml(item.id)}" ${item.id === selecionarId ? "selected" : ""}>${escapeHtml(item.titulo)}</option>`
      )
      .join("");
  }

  popularItens(tipoInicial, itemIdInicial);

  selectTipo.addEventListener("change", () => {
    popularItens(selectTipo.value);
  });

  form.querySelector("[data-close-modal]").addEventListener("click", fecharModal);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    erroEl.hidden = true;

    const tipo = selectTipo.value;
    const itemId = selectItem.value;
    const data = document.getElementById("log-data").value;
    const horas = Number.parseInt(document.getElementById("log-horas").value, 10) || 0;
    const minutos = Number.parseInt(document.getElementById("log-minutos").value, 10) || 0;

    if (!itemId) {
      erroEl.textContent = "Selecione uma disciplina ou curso.";
      erroEl.hidden = false;
      return;
    }

    if (horas < 0 || minutos < 0 || minutos > 59 || horas * 60 + minutos <= 0) {
      erroEl.textContent = "Informe um tempo valido maior que zero (minutos entre 0 e 59).";
      erroEl.hidden = false;
      return;
    }

    btnSubmit.disabled = true;
    try {
      await onSubmit({ tipo, itemId, data, horas, minutos });
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Nao foi possivel salvar o registro.";
      erroEl.hidden = false;
      btnSubmit.disabled = false;
    }
  });
}

/**
 * Modal — Criar Novo Semestre (com opcao de definir como ativo).
 */
export function abrirModalNovoSemestre({ temSemestreAtivo, onSubmit }) {
  const hoje = hojeISO();

  abrirModal(
    "Novo Semestre",
    `
      <form id="form-new-semester" class="modal-form">
        <div class="form-field">
          <label for="sem-nome">Nome do Semestre</label>
          <input id="sem-nome" name="nome" type="text" class="input-text" placeholder="Ex.: 2026.2" required>
        </div>

        <div class="form-row-2">
          <div class="form-field">
            <label for="sem-inicio">Data de Inicio</label>
            <input id="sem-inicio" name="dataInicio" type="date" class="input-text" value="${hoje}" required>
          </div>
          <div class="form-field">
            <label for="sem-fim">Data de Fim</label>
            <input id="sem-fim" name="dataFim" type="date" class="input-text" value="${hoje}" required>
          </div>
        </div>

        ${
          temSemestreAtivo
            ? `<p class="text-muted text-sm">
                 Ao criar este semestre como ativo, o semestre anterior sera movido para o <strong>Historico Arquivado</strong> com todas as suas disciplinas e horas preservadas.
               </p>`
            : ""
        }

        <div id="modal-form-error" class="alert alert-error" hidden></div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
          <button type="submit" id="btn-submit-sem" class="btn btn-primary">Criar Semestre</button>
        </div>
      </form>
    `
  );

  const form = document.getElementById("form-new-semester");
  const erroEl = document.getElementById("modal-form-error");
  const btnSubmit = document.getElementById("btn-submit-sem");

  form.querySelector("[data-close-modal]").addEventListener("click", fecharModal);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    erroEl.hidden = true;

    const nome = document.getElementById("sem-nome").value.trim();
    const dataInicio = document.getElementById("sem-inicio").value;
    const dataFim = document.getElementById("sem-fim").value;

    if (!nome) {
      erroEl.textContent = "Informe o nome do semestre.";
      erroEl.hidden = false;
      return;
    }

    if (dataFim < dataInicio) {
      erroEl.textContent = "A data de fim nao pode ser anterior a data de inicio.";
      erroEl.hidden = false;
      return;
    }

    btnSubmit.disabled = true;
    try {
      await onSubmit({ nome, dataInicio, dataFim });
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Nao foi possivel criar o semestre.";
      erroEl.hidden = false;
      btnSubmit.disabled = false;
    }
  });
}

/**
 * Modal — Editar dataFim do semestre ativo (atualiza contador regressivo na hora).
 */
export function abrirModalEditarDataFim({ semester, onSubmit }) {
  abrirModal(
    `Editar Data Fim — ${semester.nome}`,
    `
      <form id="form-edit-end-date" class="modal-form">
        <p class="text-muted text-sm">
          Caso o calendario da faculdade seja prorrogado, altere a data final abaixo. O contador regressivo sera atualizado automaticamente.
        </p>

        <div class="form-field">
          <label for="edit-data-fim">Nova Data de Fim</label>
          <input
            id="edit-data-fim"
            name="dataFim"
            type="date"
            class="input-text"
            value="${escapeHtml(semester.dataFim || hojeISO())}"
            required
          >
        </div>

        <div id="modal-form-error" class="alert alert-error" hidden></div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
          <button type="submit" id="btn-save-end-date" class="btn btn-primary">Salvar Data</button>
        </div>
      </form>
    `
  );

  const form = document.getElementById("form-edit-end-date");
  const erroEl = document.getElementById("modal-form-error");
  const btnSubmit = document.getElementById("btn-save-end-date");

  form.querySelector("[data-close-modal]").addEventListener("click", fecharModal);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    erroEl.hidden = true;

    const dataFim = document.getElementById("edit-data-fim").value;
    if (!dataFim) {
      erroEl.textContent = "Selecione uma data valida.";
      erroEl.hidden = false;
      return;
    }

    btnSubmit.disabled = true;
    try {
      await onSubmit(dataFim);
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Nao foi possivel atualizar a data.";
      erroEl.hidden = false;
      btnSubmit.disabled = false;
    }
  });
}

/**
 * Modal — Novo ou Renomear Item de Estudo (Disciplina ou Curso).
 */
export function abrirModalItem({ tituloModal, valorInicial = "", placeholder = "", labelBotao = "Salvar", onSubmit }) {
  abrirModal(
    tituloModal,
    `
      <form id="form-study-item" class="modal-form">
        <div class="form-field">
          <label for="item-titulo">Nome</label>
          <input
            id="item-titulo"
            name="titulo"
            type="text"
            class="input-text"
            value="${escapeHtml(valorInicial)}"
            placeholder="${escapeHtml(placeholder)}"
            required
          >
        </div>

        <div id="modal-form-error" class="alert alert-error" hidden></div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
          <button type="submit" id="btn-submit-item" class="btn btn-primary">${escapeHtml(labelBotao)}</button>
        </div>
      </form>
    `
  );

  const form = document.getElementById("form-study-item");
  const erroEl = document.getElementById("modal-form-error");
  const btnSubmit = document.getElementById("btn-submit-item");

  form.querySelector("[data-close-modal]").addEventListener("click", fecharModal);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    erroEl.hidden = true;

    const titulo = document.getElementById("item-titulo").value.trim();
    if (!titulo) {
      erroEl.textContent = "Informe um nome valido.";
      erroEl.hidden = false;
      return;
    }

    btnSubmit.disabled = true;
    try {
      await onSubmit(titulo);
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Nao foi possivel salvar.";
      erroEl.hidden = false;
      btnSubmit.disabled = false;
    }
  });
}

/**
 * Modal — Historico Arquivado de Semestres e Backup Local (.json).
 */
export function abrirModalHistoricoSemestres({
  state,
  onSelectItem,
  onActivateSemester,
  onExportBackup,
  onSelectBackupFile
}) {
  const { semesters, studyItems, studyLogs, preferences } = state;
  const arquivados = ordenarSemestres(
    semesters.filter((s) => s.id !== preferences.activeSemesterId)
  );
  const textoUltimoBackup = formatarDataHoraBackup(preferences.ultimoBackupEm);

  const listaHtml =
    arquivados.length === 0
      ? `<p class="text-muted text-sm">Ainda nao ha semestres arquivados.</p>`
      : arquivados
          .map((sem) => {
            const disciplinas = studyItems
              .filter((i) => i.tipo === "faculdade" && i.semesterId === sem.id)
              .sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));
            const minutosSem = somarMinutosPorSemestre(studyLogs, sem.id);

            const itensHtml =
              disciplinas.length > 0
                ? `<ul class="history-items-list">
                    ${disciplinas
                      .map(
                        (d) => `
                          <li>
                            <button
                              type="button"
                              class="history-item-btn"
                              data-open-archived-item="${escapeHtml(d.id)}"
                            >
                              <span>${escapeHtml(d.titulo)}</span>
                              <span class="status-pill ${d.status === "finalizado" ? "status-done" : "status-active"}">
                                ${d.status === "finalizado" ? "Finalizado" : "Em andamento"}
                              </span>
                            </button>
                          </li>
                        `
                      )
                      .join("")}
                  </ul>`
                : `<p class="text-muted text-sm">Sem disciplinas cadastradas neste semestre.</p>`;

            return `
              <div class="history-card">
                <div class="history-card-header">
                  <div>
                    <strong>${escapeHtml(sem.nome)}</strong>
                    <div class="text-muted text-sm">
                      ${formatarDataBR(sem.dataInicio)} ate ${formatarDataBR(sem.dataFim)}
                      &middot; ${formatarMinutos(minutosSem)}
                    </div>
                  </div>
                  <button
                    type="button"
                    class="btn btn-secondary btn-sm"
                    data-activate-semester="${escapeHtml(sem.id)}"
                  >
                    Tornar Ativo
                  </button>
                </div>
                ${itensHtml}
              </div>
            `;
          })
          .join("");

  abrirModal(
    "Historico e Backup",
    `
      <section class="backup-panel">
        <div class="backup-panel-header">
          <h3 class="modal-subtitle">Backup Local (.json)</h3>
          <p class="text-muted text-sm">
            Ultimo backup: <strong id="modal-last-backup">${escapeHtml(textoUltimoBackup)}</strong>
          </p>
        </div>

        <div class="backup-actions">
          <button type="button" id="btn-export-backup" class="btn btn-primary btn-sm">
            Exportar Backup (.json)
          </button>
          <button type="button" id="btn-import-backup" class="btn btn-secondary btn-sm">
            Importar / Restaurar Backup (.json)
          </button>
          <input
            type="file"
            id="input-import-backup"
            accept=".json,application/json"
            hidden
          >
        </div>

        <div id="backup-modal-feedback" class="alert" hidden></div>
      </section>

      <hr class="modal-divider">

      <section>
        <h3 class="modal-subtitle">Semestres Arquivados</h3>
        <div class="history-list">${listaHtml}</div>
      </section>

      <div class="modal-actions">
        <button type="button" class="btn btn-secondary" data-close-modal>Fechar</button>
      </div>
    `
  );

  modalBody.querySelector("[data-close-modal]").addEventListener("click", fecharModal);

  const btnExport = document.getElementById("btn-export-backup");
  const btnImport = document.getElementById("btn-import-backup");
  const inputImport = document.getElementById("input-import-backup");
  const feedbackEl = document.getElementById("backup-modal-feedback");
  const lastBackupEl = document.getElementById("modal-last-backup");

  function mostrarFeedbackBackup(tipo, mensagem) {
    feedbackEl.textContent = mensagem;
    feedbackEl.className = `alert alert-${tipo}`;
    feedbackEl.hidden = false;
  }

  btnExport.addEventListener("click", async () => {
    feedbackEl.hidden = true;
    btnExport.disabled = true;
    btnExport.textContent = "Exportando...";

    try {
      const resultado = await onExportBackup();
      lastBackupEl.textContent = formatarDataHoraBackup(resultado.ultimoBackupEm);
      mostrarFeedbackBackup(
        "success",
        `Backup "${resultado.nomeArquivo}" baixado (${resultado.totais.semesters} semestre(s), ${resultado.totais.studyItems} disciplina(s)/curso(s), ${resultado.totais.studyLogs} registro(s) de horas).`
      );
    } catch (erro) {
      mostrarFeedbackBackup("error", erro.message || "Nao foi possivel exportar o backup.");
    } finally {
      btnExport.disabled = false;
      btnExport.textContent = "Exportar Backup (.json)";
    }
  });

  btnImport.addEventListener("click", () => {
    feedbackEl.hidden = true;
    inputImport.value = "";
    inputImport.click();
  });

  inputImport.addEventListener("change", async () => {
    const arquivo = inputImport.files?.[0];
    if (!arquivo) return;

    btnImport.disabled = true;
    try {
      await onSelectBackupFile(arquivo);
    } catch (erro) {
      mostrarFeedbackBackup("error", erro.message || "Arquivo de backup invalido.");
      btnImport.disabled = false;
    }
  });

  modalBody.querySelectorAll("[data-open-archived-item]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const itemId = btn.dataset.openArchivedItem;
      fecharModal();
      onSelectItem(itemId);
    });
  });

  modalBody.querySelectorAll("[data-activate-semester]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const semesterId = btn.dataset.activateSemester;
      btn.disabled = true;
      await onActivateSemester(semesterId);
      fecharModal();
    });
  });
}

/**
 * Modal de confirmacao explicita antes de sobrescrever dados com um backup .json.
 */
export function abrirModalConfirmarRestauracao({ backupValidado, onConfirm }) {
  const dataExportacao = backupValidado.exportadoEm
    ? formatarDataHoraBackup(backupValidado.exportadoEm)
    : "Nao informada";

  abrirModal(
    "Confirmar Restauracao de Backup",
    `
      <div class="modal-form">
        <div class="alert alert-error">
          <strong>Atencao:</strong> esta acao vai apagar e substituir todos os seus dados atuais
          (semestres, disciplinas, cursos, progresso e registros de horas) pelos dados do arquivo selecionado.
        </div>

        <div class="restore-summary">
          <div><strong>Arquivo:</strong> ${escapeHtml(backupValidado.nomeArquivo)}</div>
          <div><strong>Exportado em:</strong> ${escapeHtml(dataExportacao)}</div>
          <div><strong>Conteudo encontrado:</strong></div>
          <ul class="restore-summary-list">
            <li>${backupValidado.resumo.semesters} semestre(s)</li>
            <li>${backupValidado.resumo.studyItems} disciplina(s) e curso(s)</li>
            <li>${backupValidado.resumo.studyLogs} registro(s) de horas</li>
          </ul>
        </div>

        <div id="restore-error" class="alert alert-error" hidden></div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
          <button type="button" id="btn-confirm-restore" class="btn btn-danger">
            Sim, substituir dados atuais
          </button>
        </div>
      </div>
    `
  );

  const btnCancel = modalBody.querySelector("[data-close-modal]");
  const btnConfirm = document.getElementById("btn-confirm-restore");
  const erroEl = document.getElementById("restore-error");

  btnCancel.addEventListener("click", fecharModal);

  btnConfirm.addEventListener("click", async () => {
    erroEl.hidden = true;
    btnConfirm.disabled = true;
    btnCancel.disabled = true;
    btnConfirm.textContent = "Restaurando...";

    try {
      await onConfirm();
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Falha ao restaurar o backup.";
      erroEl.hidden = false;
      btnConfirm.disabled = false;
      btnCancel.disabled = false;
      btnConfirm.textContent = "Sim, substituir dados atuais";
    }
  });
}
