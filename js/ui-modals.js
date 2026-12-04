// Modais do sistema: Horas, Semestres, Historico/Backup, Cronograma, Finalizar Curso e IA
import {
  DIAS_SEMANA,
  escapeHtml,
  formatarDataBR,
  formatarMinutos,
  gerarId,
  hojeISO,
  horasMinutosParaTotalMinutos,
  normalizarCronograma,
  normalizarUrl,
  obterRotulosTipo,
  ordenarItensEstudo,
  ordenarSemestres,
  somarMinutosPorSemestre,
  TIPOS_AVALIACAO
} from "./logic.js";
import { formatarDataHoraBackup } from "./backup.js";
import { LIMITE_CARACTERES_PLANO } from "./ai.js";

const modalBackdrop = document.getElementById("modal-backdrop");
const modalDialog = modalBackdrop.querySelector(".modal-dialog");
const modalTitle = document.getElementById("modal-title");
const modalBody = document.getElementById("modal-body");
const btnCloseModal = document.getElementById("btn-close-modal");

/**
 * Abre o modal generico com titulo, conteudo HTML e opcao de largura ampliada.
 */
function abrirModal(titulo, conteudoHtml, { larguraGrande = false } = {}) {
  modalTitle.textContent = titulo;
  modalBody.innerHTML = conteudoHtml;
  modalDialog.classList.toggle("modal-dialog-wide", Boolean(larguraGrande));
  modalBackdrop.hidden = false;
  document.body.classList.add("modal-open");

  const primeiroCampo = modalBody.querySelector("textarea, input, select, button");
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
  modalDialog.classList.remove("modal-dialog-wide");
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
      selectItem.innerHTML = `<option value="">Nenhum item disponível</option>`;
      selectItem.disabled = true;
      btnSubmit.disabled = true;
      hintItem.textContent =
        tipo === "faculdade"
          ? "Crie um semestre ativo e ao menos uma disciplina antes de lançar horas."
          : "Cadastre ao menos um curso complementar antes de lançar horas.";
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
      erroEl.textContent = "Selecione uma disciplina ou um curso.";
      erroEl.hidden = false;
      return;
    }

    if (horas < 0 || minutos < 0 || minutos > 59 || horas * 60 + minutos <= 0) {
      erroEl.textContent = "Informe um tempo válido maior que zero (minutos entre 0 e 59).";
      erroEl.hidden = false;
      return;
    }

    btnSubmit.disabled = true;
    try {
      await onSubmit({ tipo, itemId, data, horas, minutos });
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Não foi possível salvar o registro.";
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
            <label for="sem-inicio">Data de Início</label>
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
                 Ao criar este semestre como ativo, o semestre anterior será movido para o <strong>Histórico Arquivado</strong> com todas as suas disciplinas e horas preservadas.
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
      erroEl.textContent = "A data de fim não pode ser anterior à data de início.";
      erroEl.hidden = false;
      return;
    }

    btnSubmit.disabled = true;
    try {
      await onSubmit({ nome, dataInicio, dataFim });
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Não foi possível criar o semestre.";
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
          Caso o calendário da faculdade seja prorrogado, altere a data final abaixo. O contador regressivo será atualizado automaticamente.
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
      erroEl.textContent = "Selecione uma data válida.";
      erroEl.hidden = false;
      return;
    }

    btnSubmit.disabled = true;
    try {
      await onSubmit(dataFim);
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Não foi possível atualizar a data.";
      erroEl.hidden = false;
      btnSubmit.disabled = false;
    }
  });
}

/**
 * Modal — Criar ou Renomear Item (Disciplina, Curso, Semestre, Tema, Modulo ou Aula).
 */
export function abrirModalItem({
  tituloModal,
  valorInicial = "",
  placeholder = "",
  labelBotao = "Salvar",
  onSubmit
}) {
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
      erroEl.textContent = "Informe um nome válido.";
      erroEl.hidden = false;
      return;
    }

    btnSubmit.disabled = true;
    try {
      await onSubmit(titulo);
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Não foi possível salvar.";
      erroEl.hidden = false;
      btnSubmit.disabled = false;
    }
  });
}

/**
 * Modal — Informar Ano de Conclusao ao marcar um Curso como finalizado.
 */
export function abrirModalFinalizarCurso({ curso, onSubmit }) {
  const anoPadrao = curso.anoConclusao || new Date().getFullYear();

  abrirModal(
    `Finalizar Curso — ${curso.titulo}`,
    `
      <form id="form-finish-course" class="modal-form">
        <p class="text-muted text-sm">
          Informe o ano em que você concluiu este curso. Você pode informar o ano atual ou um ano anterior para manter seu histórico organizado.
        </p>

        <div class="form-field">
          <label for="course-finish-year">Ano de conclusão</label>
          <input
            id="course-finish-year"
            name="anoConclusao"
            type="number"
            min="1950"
            max="2100"
            step="1"
            class="input-text"
            value="${escapeHtml(anoPadrao)}"
            required
          >
        </div>

        <div id="modal-form-error" class="alert alert-error" hidden></div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
          <button type="submit" id="btn-confirm-finish-course" class="btn btn-primary">
            Confirmar Conclusão
          </button>
        </div>
      </form>
    `
  );

  const form = document.getElementById("form-finish-course");
  const erroEl = document.getElementById("modal-form-error");
  const btnSubmit = document.getElementById("btn-confirm-finish-course");

  form.querySelector("[data-close-modal]").addEventListener("click", fecharModal);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    erroEl.hidden = true;

    const valorBruto = document.getElementById("course-finish-year").value.trim();
    const ano = Number.parseInt(valorBruto, 10);

    if (!/^\d{4}$/.test(valorBruto) || Number.isNaN(ano) || ano < 1950 || ano > 2100) {
      erroEl.textContent = "Informe um ano de conclusão válido com 4 dígitos (entre 1950 e 2100).";
      erroEl.hidden = false;
      return;
    }

    btnSubmit.disabled = true;
    try {
      await onSubmit(ano);
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Não foi possível finalizar o curso.";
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
  onRenameSemester,
  onDeleteSemester,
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
      ? `<p class="text-muted text-sm">Ainda não há semestres arquivados.</p>`
      : arquivados
          .map((sem) => {
            const disciplinas = ordenarItensEstudo(
              studyItems.filter((i) => i.tipo === "faculdade" && i.semesterId === sem.id)
            );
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
                                ${d.status === "finalizado" ? "Finalizada" : "Em andamento"}
                              </span>
                            </button>
                          </li>
                        `
                      )
                      .join("")}
                  </ul>`
                : `<p class="text-muted text-sm">Nenhuma disciplina cadastrada neste semestre.</p>`;

            return `
              <div class="history-card">
                <div class="history-card-header">
                  <div>
                    <strong>${escapeHtml(sem.nome)}</strong>
                    <div class="text-muted text-sm">
                      ${formatarDataBR(sem.dataInicio)} até ${formatarDataBR(sem.dataFim)}
                      &middot; ${formatarMinutos(minutosSem)}
                    </div>
                  </div>
                  <div class="actions-inline history-card-actions">
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      data-activate-semester="${escapeHtml(sem.id)}"
                    >
                      Tornar Ativo
                    </button>
                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      data-rename-semester="${escapeHtml(sem.id)}"
                    >
                      Renomear
                    </button>
                    <button
                      type="button"
                      class="btn btn-danger-outline btn-sm"
                      data-delete-semester="${escapeHtml(sem.id)}"
                    >
                      Excluir definitivamente
                    </button>
                  </div>
                </div>
                ${itensHtml}
              </div>
            `;
          })
          .join("");

  abrirModal(
    "Histórico e Backup",
    `
      <section class="backup-panel">
        <div class="backup-panel-header">
          <h3 class="modal-subtitle">Backup Local (.json)</h3>
          <p class="text-muted text-sm">
            Último backup: <strong id="modal-last-backup">${escapeHtml(textoUltimoBackup)}</strong>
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
    `,
    { larguraGrande: true }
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
        `Backup "${resultado.nomeArquivo}" baixado (${resultado.totais.semesters} semestres, ${resultado.totais.studyItems} itens de estudo, ${resultado.totais.studyLogs} registros de horas).`
      );
    } catch (erro) {
      mostrarFeedbackBackup("error", erro.message || "Não foi possível exportar o backup.");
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
      mostrarFeedbackBackup("error", erro.message || "Arquivo de backup inválido.");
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

  modalBody.querySelectorAll("[data-rename-semester]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const semesterId = btn.dataset.renameSemester;
      onRenameSemester(semesterId);
    });
  });

  modalBody.querySelectorAll("[data-delete-semester]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const semesterId = btn.dataset.deleteSemester;
      onDeleteSemester(semesterId);
    });
  });
}

/**
 * Modal de confirmacao explicita antes de excluir definitivamente um semestre arquivado.
 */
export function abrirModalConfirmarExclusaoSemestre({ semester, qtdDisciplinas, onConfirm }) {
  const textoDisciplinas =
    qtdDisciplinas === 0
      ? "Nenhuma disciplina vinculada."
      : qtdDisciplinas === 1
        ? "1 disciplina vinculada (e seus temas, módulos e registros de horas)."
        : `${qtdDisciplinas} disciplinas vinculadas (e todos os seus temas, módulos e registros de horas).`;

  abrirModal(
    "Excluir Semestre Definitivamente",
    `
      <div class="modal-form">
        <div class="alert alert-error">
          <strong>Atenção:</strong> esta ação é permanente e não pode ser desfeita.
          O semestre <strong>${escapeHtml(semester.nome)}</strong> e todas as disciplinas vinculadas a ele serão apagados definitivamente.
        </div>

        <div class="restore-summary">
          <div><strong>Semestre:</strong> ${escapeHtml(semester.nome)}</div>
          <div><strong>Período:</strong> ${formatarDataBR(semester.dataInicio)} até ${formatarDataBR(semester.dataFim)}</div>
          <div><strong>Itens que serão removidos:</strong> ${escapeHtml(textoDisciplinas)}</div>
        </div>

        <div id="delete-semester-error" class="alert alert-error" hidden></div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
          <button type="button" id="btn-confirm-delete-semester" class="btn btn-danger">
            Excluir definitivamente
          </button>
        </div>
      </div>
    `
  );

  const btnCancel = modalBody.querySelector("[data-close-modal]");
  const btnConfirm = document.getElementById("btn-confirm-delete-semester");
  const erroEl = document.getElementById("delete-semester-error");

  btnCancel.addEventListener("click", fecharModal);

  btnConfirm.addEventListener("click", async () => {
    erroEl.hidden = true;
    btnConfirm.disabled = true;
    btnCancel.disabled = true;
    btnConfirm.textContent = "Excluindo...";

    try {
      await onConfirm();
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Não foi possível excluir o semestre.";
      erroEl.hidden = false;
      btnConfirm.disabled = false;
      btnCancel.disabled = false;
      btnConfirm.textContent = "Excluir definitivamente";
    }
  });
}

/**
 * Modal de confirmacao explicita antes de sobrescrever dados com um backup .json.
 */
export function abrirModalConfirmarRestauracao({ backupValidado, onConfirm }) {
  const dataExportacao = backupValidado.exportadoEm
    ? formatarDataHoraBackup(backupValidado.exportadoEm)
    : "Não informada";

  abrirModal(
    "Confirmar Restauração de Backup",
    `
      <div class="modal-form">
        <div class="alert alert-error">
          <strong>Atenção:</strong> esta ação vai apagar e substituir todos os seus dados atuais
          (semestres, disciplinas, cursos, progresso e registros de horas) pelos dados do arquivo selecionado.
        </div>

        <div class="restore-summary">
          <div><strong>Arquivo:</strong> ${escapeHtml(backupValidado.nomeArquivo)}</div>
          <div><strong>Exportado em:</strong> ${escapeHtml(dataExportacao)}</div>
          <div><strong>Conteúdo encontrado:</strong></div>
          <ul class="restore-summary-list">
            <li>${backupValidado.resumo.semesters} semestres</li>
            <li>${backupValidado.resumo.studyItems} disciplinas e cursos</li>
            <li>${backupValidado.resumo.studyLogs} registros de horas</li>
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

/**
 * Modal — Editar Cronograma de Estudos de uma Disciplina ou Curso.
 * Salva meta diaria em minutos inteiros e dias da semana (0..6).
 */
export function abrirModalCronograma({ item, onSubmit }) {
  const rotulos = obterRotulosTipo(item.tipo);
  const atual = normalizarCronograma(item.cronograma);
  const horasAtuais = Math.floor(atual.minutosPorDia / 60);
  const minutosAtuais = atual.minutosPorDia % 60;

  const diasHtml = DIAS_SEMANA.map((dia) => {
    const marcado = atual.diasSemana.includes(dia.valor);
    return `
      <label class="weekday-pill">
        <input
          type="checkbox"
          name="diasSemana"
          value="${dia.valor}"
          ${marcado ? "checked" : ""}
        >
        <span>${escapeHtml(dia.sigla)}</span>
      </label>
    `;
  }).join("");

  abrirModal(
    `Cronograma — ${item.titulo}`,
    `
      <form id="form-schedule" class="modal-form">
        <p class="text-muted text-sm">
          Defina sua meta diária de tempo e os dias da semana em que pretende estudar ${escapeHtml(rotulos.esteItem)}.
        </p>

        <div class="form-row-2">
          <div class="form-field">
            <label for="schedule-horas">Meta diária (Horas)</label>
            <input
              id="schedule-horas"
              name="horas"
              type="number"
              min="0"
              max="24"
              step="1"
              class="input-text"
              value="${horasAtuais}"
              required
            >
          </div>
          <div class="form-field">
            <label for="schedule-minutos">Meta diária (Minutos)</label>
            <input
              id="schedule-minutos"
              name="minutos"
              type="number"
              min="0"
              max="59"
              step="1"
              class="input-text"
              value="${minutosAtuais}"
              required
            >
          </div>
        </div>

        <div class="form-field">
          <label>Dias da Semana</label>
          <div class="weekday-grid">${diasHtml}</div>
        </div>

        <div id="modal-form-error" class="alert alert-error" hidden></div>

        <div class="modal-actions modal-actions-spread">
          <button type="button" id="btn-clear-schedule" class="btn btn-danger-outline btn-sm">
            Limpar Cronograma
          </button>
          <div class="actions-inline">
            <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
            <button type="submit" id="btn-save-schedule" class="btn btn-primary">Salvar Cronograma</button>
          </div>
        </div>
      </form>
    `
  );

  const form = document.getElementById("form-schedule");
  const erroEl = document.getElementById("modal-form-error");
  const btnSave = document.getElementById("btn-save-schedule");
  const btnClear = document.getElementById("btn-clear-schedule");

  form.querySelector("[data-close-modal]").addEventListener("click", fecharModal);

  btnClear.addEventListener("click", async () => {
    erroEl.hidden = true;
    btnClear.disabled = true;
    btnSave.disabled = true;
    try {
      await onSubmit({ minutosPorDia: 0, diasSemana: [] });
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Não foi possível limpar o cronograma.";
      erroEl.hidden = false;
      btnClear.disabled = false;
      btnSave.disabled = false;
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    erroEl.hidden = true;

    const horas = Number.parseInt(document.getElementById("schedule-horas").value, 10) || 0;
    const minutos = Number.parseInt(document.getElementById("schedule-minutos").value, 10) || 0;
    const diasSelecionados = Array.from(
      form.querySelectorAll('input[name="diasSemana"]:checked')
    ).map((el) => Number(el.value));

    if (horas < 0 || minutos < 0 || minutos > 59) {
      erroEl.textContent = "Informe horas válidas e minutos entre 0 e 59.";
      erroEl.hidden = false;
      return;
    }

    const totalMinutos = horasMinutosParaTotalMinutos(horas, minutos);

    if (totalMinutos === 0 && diasSelecionados.length === 0) {
      // Permite salvar vazio (sem cronograma)
    } else if (totalMinutos === 0 || diasSelecionados.length === 0) {
      erroEl.textContent =
        "Informe uma meta diária maior que zero e selecione ao menos um dia da semana (ou clique em Limpar Cronograma).";
      erroEl.hidden = false;
      return;
    }

    btnSave.disabled = true;
    btnClear.disabled = true;
    try {
      await onSubmit(
        normalizarCronograma({
          minutosPorDia: totalMinutos,
          diasSemana: diasSelecionados
        })
      );
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Não foi possível salvar o cronograma.";
      erroEl.hidden = false;
      btnSave.disabled = false;
      btnClear.disabled = false;
    }
  });
}

/**
 * Modal B — Importacao de Plano de Ensino com IA (Gemini) + Previa Editavel antes de salvar.
 */
export function abrirModalImportarPlanoIA({ item, onOrganizarComIA, onSalvarTemas }) {
  const rotulos = obterRotulosTipo(item.tipo);
  const temTemasExistentes = Array.isArray(item.temas) && item.temas.length > 0;

  // Estado local do modal: preserva o texto colado mesmo em caso de erro ou navegacao entre etapas
  let textoColado = "";
  let temasPrevia = [];
  let modoSalvamento = "adicionar";
  let mensagemErroEntrada = "";

  function renderizarEtapaEntrada() {
    const tamanhoAtual = textoColado.length;
    const excedeuLimite = tamanhoAtual > LIMITE_CARACTERES_PLANO;

    abrirModal(
      `Importar Plano com IA — ${item.titulo}`,
      `
        <div class="modal-form">
          <p class="text-muted text-sm">
            Cole a ementa, o plano de ensino ou a lista de conteúdos abaixo. A IA vai organizar em
            <strong>Temas</strong> e <strong>${escapeHtml(rotulos.unidadePluralMaiuscula)}</strong> para você revisar antes de salvar.
          </p>

          <div class="form-field">
            <div class="field-label-row">
              <label for="ai-plan-text">Plano de Ensino / Conteúdo</label>
              <span id="ai-char-counter" class="char-counter ${excedeuLimite ? "char-counter-over" : ""}">
                ${tamanhoAtual.toLocaleString("pt-BR")} / ${LIMITE_CARACTERES_PLANO.toLocaleString("pt-BR")} caracteres
              </span>
            </div>
            <textarea
              id="ai-plan-text"
              class="input-textarea"
              rows="9"
              placeholder="Cole aqui o plano de ensino ${escapeHtml(rotulos.preposicaoDe)}..."
            >${escapeHtml(textoColado)}</textarea>
          </div>

          <div id="ai-step1-error" class="alert alert-error" ${mensagemErroEntrada ? "" : "hidden"}>
            ${escapeHtml(mensagemErroEntrada)}
          </div>

          <div class="modal-actions modal-actions-spread">
            <button type="button" class="btn btn-secondary" data-close-modal>
              Cancelar / Cadastrar Manualmente
            </button>
            <button
              type="button"
              id="btn-run-ai"
              class="btn btn-ai"
              ${excedeuLimite ? "disabled" : ""}
            >
              Organizar com IA
            </button>
          </div>
        </div>
      `,
      { larguraGrande: true }
    );

    const textarea = document.getElementById("ai-plan-text");
    const counterEl = document.getElementById("ai-char-counter");
    const errorEl = document.getElementById("ai-step1-error");
    const btnRun = document.getElementById("btn-run-ai");
    const btnCancel = modalBody.querySelector("[data-close-modal]");

    btnCancel.addEventListener("click", fecharModal);

    textarea.addEventListener("input", () => {
      textoColado = textarea.value;
      const len = textoColado.length;
      const over = len > LIMITE_CARACTERES_PLANO;
      counterEl.textContent = `${len.toLocaleString("pt-BR")} / ${LIMITE_CARACTERES_PLANO.toLocaleString("pt-BR")} caracteres`;
      counterEl.classList.toggle("char-counter-over", over);
      btnRun.disabled = over;

      if (over) {
        errorEl.textContent = `O texto ultrapassou o limite de ${LIMITE_CARACTERES_PLANO.toLocaleString("pt-BR")} caracteres.`;
        errorEl.hidden = false;
      } else {
        mensagemErroEntrada = "";
        errorEl.hidden = true;
      }
    });

    btnRun.addEventListener("click", async () => {
      textoColado = textarea.value;
      const textoLimpo = textoColado.trim();

      if (!textoLimpo) {
        errorEl.textContent = "Cole o texto do plano de ensino antes de continuar.";
        errorEl.hidden = false;
        textarea.focus();
        return;
      }

      if (textoLimpo.length > LIMITE_CARACTERES_PLANO) {
        errorEl.textContent = `Reduza o texto para até ${LIMITE_CARACTERES_PLANO.toLocaleString("pt-BR")} caracteres.`;
        errorEl.hidden = false;
        return;
      }

      errorEl.hidden = true;
      mensagemErroEntrada = "";
      btnRun.disabled = true;
      textarea.readOnly = true;
      btnRun.textContent = "Organizando com IA...";

      try {
        const temasGerados = await onOrganizarComIA({
          tipo: item.tipo,
          titulo: item.titulo,
          planoTexto: textoLimpo
        });
        temasPrevia = temasGerados;
        renderizarEtapaPrevia();
      } catch (erro) {
        // Fallback seguro: texto permanece intacto no textarea
        mensagemErroEntrada = erro.message || "Não foi possível organizar com IA.";
        errorEl.textContent = mensagemErroEntrada;
        errorEl.hidden = false;
        btnRun.disabled = false;
        textarea.readOnly = false;
        btnRun.textContent = "Organizar com IA";
      }
    });
  }

  /**
   * Sincroniza os valores digitados nos inputs da previa com o array temasPrevia
   * antes de re-renderizar ou salvar.
   */
  function coletarEdicoesDaPrevia() {
    const blocos = modalBody.querySelectorAll("[data-preview-theme-index]");
    const atualizados = [];

    blocos.forEach((bloco) => {
      const idx = Number(bloco.dataset.previewThemeIndex);
      const temaOriginal = temasPrevia[idx];
      if (!temaOriginal) return;

      const inputTituloTema = bloco.querySelector('[data-field="theme-title"]');
      const inputsModulos = bloco.querySelectorAll('[data-field="module-title"]');

      const modulos = Array.from(inputsModulos).map((inputMod, modIdx) => ({
        id: temaOriginal.modulos[modIdx]?.id || gerarId(),
        titulo: inputMod.value,
        concluido: false
      }));

      atualizados.push({
        id: temaOriginal.id || gerarId(),
        titulo: inputTituloTema ? inputTituloTema.value : temaOriginal.titulo,
        concluido: false,
        modulos
      });
    });

    temasPrevia = atualizados;

    const radioModo = modalBody.querySelector('input[name="ai-save-mode"]:checked');
    if (radioModo) {
      modoSalvamento = radioModo.value;
    }
  }

  function renderizarEtapaPrevia() {
    const temasHtml =
      temasPrevia.length > 0
        ? temasPrevia
            .map(
              (tema, tIdx) => `
                <div class="ai-preview-theme" data-preview-theme-index="${tIdx}">
                  <div class="ai-preview-theme-header">
                    <span class="badge">Tema ${tIdx + 1}</span>
                    <input
                      type="text"
                      class="input-text"
                      data-field="theme-title"
                      value="${escapeHtml(tema.titulo)}"
                      placeholder="Título do tema..."
                    >
                    <button
                      type="button"
                      class="btn-icon btn-icon-danger"
                      data-preview-action="remove-theme"
                      data-theme-index="${tIdx}"
                    >
                      Remover tema
                    </button>
                  </div>

                  <div class="ai-preview-modules">
                    ${tema.modulos
                      .map(
                        (mod, mIdx) => `
                          <div class="ai-preview-module-row">
                            <input
                              type="text"
                              class="input-text"
                              data-field="module-title"
                              value="${escapeHtml(mod.titulo)}"
                              placeholder="${escapeHtml(rotulos.tituloUnidadePlaceholder)}"
                            >
                            <button
                              type="button"
                              class="btn-icon btn-icon-danger"
                              data-preview-action="remove-module"
                              data-theme-index="${tIdx}"
                              data-module-index="${mIdx}"
                            >
                              Remover
                            </button>
                          </div>
                        `
                      )
                      .join("")}

                    <button
                      type="button"
                      class="btn btn-secondary btn-sm"
                      data-preview-action="add-module"
                      data-theme-index="${tIdx}"
                    >
                      ${escapeHtml(rotulos.adicionarUnidade)}
                    </button>
                  </div>
                </div>
              `
            )
            .join("")
        : `<p class="text-muted text-sm">Nenhum tema na prévia. Clique em "+ Adicionar Tema" abaixo.</p>`;

    const seletorModoHtml = temTemasExistentes
      ? `
        <div class="ai-save-mode-box">
          <strong class="text-sm">${escapeHtml(rotulos.artigoMaiusculo)} ${escapeHtml(rotulos.substantivoMinusculo)} já possui temas cadastrados:</strong>
          <div class="ai-save-mode-options">
            <label class="radio-option">
              <input
                type="radio"
                name="ai-save-mode"
                value="adicionar"
                ${modoSalvamento === "adicionar" ? "checked" : ""}
              >
              <span>Adicionar aos temas existentes</span>
            </label>
            <label class="radio-option">
              <input
                type="radio"
                name="ai-save-mode"
                value="substituir"
                ${modoSalvamento === "substituir" ? "checked" : ""}
              >
              <span>Substituir os temas atuais</span>
            </label>
          </div>
        </div>
      `
      : "";

    abrirModal(
      `Prévia Editável — ${item.titulo}`,
      `
        <div class="modal-form">
          <div class="alert alert-info">
            Revise os temas e ${escapeHtml(rotulos.artigoUnidadePlural)} gerados pela IA. Você pode renomear, remover ou adicionar itens antes de salvar.
          </div>

          <div class="ai-preview-list">${temasHtml}</div>

          <div>
            <button type="button" class="btn btn-secondary btn-sm" data-preview-action="add-theme">
              + Adicionar Tema
            </button>
          </div>

          ${seletorModoHtml}

          <div id="ai-step2-error" class="alert alert-error" hidden></div>

          <div class="modal-actions modal-actions-spread">
            <button type="button" id="btn-ai-back" class="btn btn-secondary">
              &larr; Voltar ao texto
            </button>
            <div class="actions-inline">
              <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
              <button type="button" id="btn-ai-save" class="btn btn-primary">
                ${escapeHtml(rotulos.salvarEm)}
              </button>
            </div>
          </div>
        </div>
      `,
      { larguraGrande: true }
    );

    const errorEl = document.getElementById("ai-step2-error");
    const btnBack = document.getElementById("btn-ai-back");
    const btnSave = document.getElementById("btn-ai-save");
    const btnCancel = modalBody.querySelector("[data-close-modal]");

    btnCancel.addEventListener("click", fecharModal);

    btnBack.addEventListener("click", () => {
      coletarEdicoesDaPrevia();
      renderizarEtapaEntrada();
    });

    modalBody.querySelectorAll("[data-preview-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        coletarEdicoesDaPrevia();
        const acao = btn.dataset.previewAction;
        const tIdx = Number(btn.dataset.themeIndex);
        const mIdx = Number(btn.dataset.moduleIndex);

        if (acao === "add-theme") {
          temasPrevia.push({
            id: gerarId(),
            titulo: "",
            concluido: false,
            modulos: []
          });
        } else if (acao === "remove-theme") {
          temasPrevia.splice(tIdx, 1);
        } else if (acao === "add-module" && temasPrevia[tIdx]) {
          temasPrevia[tIdx].modulos.push({
            id: gerarId(),
            titulo: "",
            concluido: false
          });
        } else if (acao === "remove-module" && temasPrevia[tIdx]) {
          temasPrevia[tIdx].modulos.splice(mIdx, 1);
        }

        renderizarEtapaPrevia();
      });
    });

    btnSave.addEventListener("click", async () => {
      coletarEdicoesDaPrevia();
      errorEl.hidden = true;

      // Remove temas e modulos deixados em branco pelo usuario
      const temasLimpos = temasPrevia
        .map((t) => ({
          id: t.id || gerarId(),
          titulo: t.titulo.trim(),
          concluido: false,
          modulos: t.modulos
            .map((m) => ({
              id: m.id || gerarId(),
              titulo: m.titulo.trim(),
              concluido: false
            }))
            .filter((m) => m.titulo.length > 0)
        }))
        .filter((t) => t.titulo.length > 0);

      if (temasLimpos.length === 0) {
        errorEl.textContent = "Adicione ao menos um tema com título válido antes de salvar.";
        errorEl.hidden = false;
        return;
      }

      btnSave.disabled = true;
      btnBack.disabled = true;
      btnSave.textContent = "Salvando...";

      try {
        await onSalvarTemas(temasLimpos, temTemasExistentes ? modoSalvamento : "adicionar");
        fecharModal();
      } catch (erro) {
        errorEl.textContent = erro.message || "Não foi possível salvar os temas no Firestore.";
        errorEl.hidden = false;
        btnSave.disabled = false;
        btnBack.disabled = false;
        btnSave.textContent = rotulos.salvarEm;
      }
    });
  }

  renderizarEtapaEntrada();
}

/**
 * Modal — Adicionar ou Editar o link unico do Notebook Gemini (disciplina ou curso).
 */
export function abrirModalNotebook({ item, onSubmit }) {
  const urlAtual =
    typeof item.notebookUrl === "string" && item.notebookUrl.trim()
      ? item.notebookUrl.trim()
      : "";

  abrirModal(
    `Notebook Gemini — ${item.titulo}`,
    `
      <form id="form-notebook-url" class="modal-form">
        <div class="form-field">
          <label for="notebook-url-input">Link do Notebook Gemini</label>
          <input
            id="notebook-url-input"
            name="notebookUrl"
            type="text"
            class="input-text"
            value="${escapeHtml(urlAtual)}"
            placeholder="https://notebooklm.google.com/notebook/..."
          >
          <small class="text-muted">
            Se colar sem protocolo, adicionaremos <code>https://</code> automaticamente.
          </small>
        </div>

        <div id="modal-form-error" class="alert alert-error" hidden></div>

        <div class="modal-actions modal-actions-spread">
          ${
            urlAtual
              ? `<button type="button" id="btn-remove-notebook-modal" class="btn btn-danger-outline btn-sm">
                   Remover link
                 </button>`
              : `<span></span>`
          }
          <div class="actions-inline">
            <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
            <button type="submit" id="btn-save-notebook" class="btn btn-primary">Salvar Link</button>
          </div>
        </div>
      </form>
    `
  );

  const form = document.getElementById("form-notebook-url");
  const erroEl = document.getElementById("modal-form-error");
  const btnSave = document.getElementById("btn-save-notebook");
  const btnRemove = document.getElementById("btn-remove-notebook-modal");

  form.querySelector("[data-close-modal]").addEventListener("click", fecharModal);

  if (btnRemove) {
    btnRemove.addEventListener("click", async () => {
      erroEl.hidden = true;
      btnRemove.disabled = true;
      btnSave.disabled = true;
      try {
        await onSubmit(null);
        fecharModal();
      } catch (erro) {
        erroEl.textContent = erro.message || "Não foi possível remover o link.";
        erroEl.hidden = false;
        btnRemove.disabled = false;
        btnSave.disabled = false;
      }
    });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    erroEl.hidden = true;

    const valorBruto = document.getElementById("notebook-url-input").value;
    let urlNormalizada;
    try {
      urlNormalizada = normalizarUrl(valorBruto);
    } catch (erro) {
      erroEl.textContent = erro.message;
      erroEl.hidden = false;
      return;
    }

    if (!urlNormalizada) {
      erroEl.textContent = "Informe o link do Notebook Gemini ou clique em Remover link.";
      erroEl.hidden = false;
      return;
    }

    btnSave.disabled = true;
    if (btnRemove) btnRemove.disabled = true;

    try {
      await onSubmit(urlNormalizada);
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Não foi possível salvar o link.";
      erroEl.hidden = false;
      btnSave.disabled = false;
      if (btnRemove) btnRemove.disabled = false;
    }
  });
}

/**
 * Modal — Criar ou Editar Curso Complementar (incluindo campos extras opcionais).
 */
export function abrirModalCurso({ curso = null, onSubmit }) {
  const editando = Boolean(curso);

  abrirModal(
    editando ? "Editar Curso Complementar" : "Novo Curso Complementar",
    `
      <form id="form-course-details" class="modal-form">
        <div class="form-field">
          <label for="course-title">Nome do Curso</label>
          <input
            id="course-title"
            name="titulo"
            type="text"
            class="input-text"
            value="${escapeHtml(curso?.titulo || "")}"
            placeholder="Ex.: JavaScript Moderno"
            required
          >
        </div>

        <div class="form-field">
          <label for="course-institution">Instituição / Plataforma (opcional)</label>
          <input
            id="course-institution"
            name="instituicao"
            type="text"
            class="input-text"
            value="${escapeHtml(curso?.instituicao || "")}"
            placeholder="Ex.: Alura, Udemy, Coursera"
          >
        </div>

        <div class="form-field">
          <label for="course-official-hours">Carga horária oficial (opcional)</label>
          <input
            id="course-official-hours"
            name="cargaHorariaOficial"
            type="text"
            class="input-text"
            value="${escapeHtml(curso?.cargaHorariaOficial || "")}"
            placeholder="Ex.: 40h"
          >
        </div>

        <div class="form-field">
          <label for="course-cert-link">Link do certificado (opcional)</label>
          <input
            id="course-cert-link"
            name="linkCertificado"
            type="text"
            class="input-text"
            value="${escapeHtml(curso?.linkCertificado || "")}"
            placeholder="https://..."
          >
        </div>

        <div id="modal-form-error" class="alert alert-error" hidden></div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
          <button type="submit" id="btn-submit-course" class="btn btn-primary">
            ${editando ? "Salvar Alterações" : "Criar Curso"}
          </button>
        </div>
      </form>
    `
  );

  const form = document.getElementById("form-course-details");
  const erroEl = document.getElementById("modal-form-error");
  const btnSubmit = document.getElementById("btn-submit-course");

  form.querySelector("[data-close-modal]").addEventListener("click", fecharModal);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    erroEl.hidden = true;

    const titulo = document.getElementById("course-title").value.trim();
    const instituicao = document.getElementById("course-institution").value.trim() || null;
    const cargaHorariaOficial =
      document.getElementById("course-official-hours").value.trim() || null;
    const certBruto = document.getElementById("course-cert-link").value;

    if (!titulo) {
      erroEl.textContent = "Informe o nome do curso.";
      erroEl.hidden = false;
      return;
    }

    let linkCertificado = null;
    try {
      linkCertificado = normalizarUrl(certBruto);
    } catch (erro) {
      erroEl.textContent = `Link do certificado inválido: ${erro.message}`;
      erroEl.hidden = false;
      return;
    }

    btnSubmit.disabled = true;
    try {
      await onSubmit({
        titulo,
        instituicao,
        cargaHorariaOficial,
        linkCertificado
      });
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Não foi possível salvar o curso.";
      erroEl.hidden = false;
      btnSubmit.disabled = false;
    }
  });
}

/**
 * Modal — Cadastrar ou Editar Avaliacao (EXCLUSIVO de disciplinas da Faculdade).
 * Tipos permitidos: AV, AVS, Simulado. Data armazenada como YYYY-MM-DD.
 */
export function abrirModalAvaliacao({ item, avaliacao = null, onSubmit }) {
  const editando = Boolean(avaliacao);
  const tipoAtual = avaliacao?.tipo && TIPOS_AVALIACAO.includes(avaliacao.tipo) ? avaliacao.tipo : "AV";
  const dataAtual = avaliacao?.data || hojeISO();

  const opcoesTipo = TIPOS_AVALIACAO.map(
    (tipo) =>
      `<option value="${tipo}" ${tipo === tipoAtual ? "selected" : ""}>${tipo}</option>`
  ).join("");

  abrirModal(
    editando ? `Editar Avaliação — ${item.titulo}` : `Nova Avaliação — ${item.titulo}`,
    `
      <form id="form-exam" class="modal-form">
        <div class="form-row-2">
          <div class="form-field">
            <label for="exam-type">Tipo de Avaliação</label>
            <select id="exam-type" name="tipo" class="input-select" required>
              ${opcoesTipo}
            </select>
          </div>
          <div class="form-field">
            <label for="exam-date">Data</label>
            <input
              id="exam-date"
              name="data"
              type="date"
              class="input-text"
              value="${escapeHtml(dataAtual)}"
              required
            >
          </div>
        </div>

        <div id="modal-form-error" class="alert alert-error" hidden></div>

        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
          <button type="submit" id="btn-submit-exam" class="btn btn-primary">
            ${editando ? "Salvar Avaliação" : "Adicionar Avaliação"}
          </button>
        </div>
      </form>
    `
  );

  const form = document.getElementById("form-exam");
  const erroEl = document.getElementById("modal-form-error");
  const btnSubmit = document.getElementById("btn-submit-exam");

  form.querySelector("[data-close-modal]").addEventListener("click", fecharModal);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    erroEl.hidden = true;

    const tipo = document.getElementById("exam-type").value;
    const data = document.getElementById("exam-date").value;

    if (!TIPOS_AVALIACAO.includes(tipo)) {
      erroEl.textContent = "Selecione um tipo de avaliação válido (AV, AVS ou Simulado).";
      erroEl.hidden = false;
      return;
    }

    if (!data) {
      erroEl.textContent = "Informe a data da avaliação.";
      erroEl.hidden = false;
      return;
    }

    btnSubmit.disabled = true;
    try {
      await onSubmit({ tipo, data });
      fecharModal();
    } catch (erro) {
      erroEl.textContent = erro.message || "Não foi possível salvar a avaliação.";
      erroEl.hidden = false;
      btnSubmit.disabled = false;
    }
  });
}

/**
 * Modal — Sugerir Cronograma Semanal com IA (EXCLUSIVO de disciplinas da Faculdade).
 */
export function abrirModalSugerirCronogramaIA({
  item,
  onGerarSugestao,
  onAplicarSugestao
}) {
  let horasSemana = 3;
  let minutosSemana = 0;
  let diasPreferenciais = [];
  let sugestaoAtual = null;
  let erroAtual = "";

  function renderizarEtapaConfiguracao() {
    const diasHtml = DIAS_SEMANA.map((dia) => {
      const marcado = diasPreferenciais.includes(dia.valor);
      return `
        <label class="weekday-pill">
          <input
            type="checkbox"
            name="aiPrefDays"
            value="${dia.valor}"
            ${marcado ? "checked" : ""}
          >
          <span>${escapeHtml(dia.sigla)}</span>
        </label>
      `;
    }).join("");

    abrirModal(
      `Sugerir Cronograma com IA — ${item.titulo}`,
      `
        <form id="form-ai-schedule" class="modal-form">
          <p class="text-muted text-sm">
            Informe quantas horas por semana você deseja dedicar a esta disciplina. A IA vai considerar os módulos pendentes e as avaliações cadastradas para sugerir a distribuição ideal.
          </p>

          <div class="form-row-2">
            <div class="form-field">
              <label for="ai-sched-hours">Horas por semana</label>
              <input
                id="ai-sched-hours"
                name="horas"
                type="number"
                min="0"
                max="80"
                step="1"
                class="input-text"
                value="${horasSemana}"
                required
              >
            </div>
            <div class="form-field">
              <label for="ai-sched-minutes">Minutos adicionais</label>
              <input
                id="ai-sched-minutes"
                name="minutos"
                type="number"
                min="0"
                max="59"
                step="1"
                class="input-text"
                value="${minutosSemana}"
                required
              >
            </div>
          </div>

          <div class="form-field">
            <label>Dias preferenciais (opcional)</label>
            <div class="weekday-grid">${diasHtml}</div>
            <small class="text-muted">
              Se nenhum dia for marcado, a IA escolherá os melhores dias da semana.
            </small>
          </div>

          <div id="ai-sched-error" class="alert alert-error" ${erroAtual ? "" : "hidden"}>
            ${escapeHtml(erroAtual)}
          </div>

          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
            <button type="submit" id="btn-generate-ai-schedule" class="btn btn-ai">
              Gerar Sugestão com IA
            </button>
          </div>
        </form>
      `
    );

    const form = document.getElementById("form-ai-schedule");
    const erroEl = document.getElementById("ai-sched-error");
    const btnGen = document.getElementById("btn-generate-ai-schedule");

    form.querySelector("[data-close-modal]").addEventListener("click", fecharModal);

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      erroEl.hidden = true;
      erroAtual = "";

      horasSemana = Number.parseInt(document.getElementById("ai-sched-hours").value, 10) || 0;
      minutosSemana = Number.parseInt(document.getElementById("ai-sched-minutes").value, 10) || 0;
      diasPreferenciais = Array.from(
        form.querySelectorAll('input[name="aiPrefDays"]:checked')
      ).map((el) => Number(el.value));

      const totalMinSemana = horasMinutosParaTotalMinutos(horasSemana, minutosSemana);
      if (horasSemana < 0 || minutosSemana < 0 || minutosSemana > 59 || totalMinSemana <= 0) {
        erroEl.textContent = "Informe um tempo semanal válido maior que zero (minutos entre 0 e 59).";
        erroEl.hidden = false;
        return;
      }

      btnGen.disabled = true;
      btnGen.textContent = "Gerando sugestão...";

      try {
        sugestaoAtual = await onGerarSugestao({
          minutosSemanais: totalMinSemana,
          diasPreferenciais
        });
        renderizarEtapaResultado();
      } catch (erro) {
        erroAtual = erro.message || "Não foi possível gerar a sugestão com IA.";
        erroEl.textContent = erroAtual;
        erroEl.hidden = false;
        btnGen.disabled = false;
        btnGen.textContent = "Gerar Sugestão com IA";
      }
    });
  }

  function renderizarEtapaResultado() {
    const mapaNomes = new Map(DIAS_SEMANA.map((d) => [d.valor, d.nome]));
    const nomesDias = sugestaoAtual.diasSemana
      .map((d) => mapaNomes.get(d) || String(d))
      .join(", ");
    const totalSemanalCalculado =
      sugestaoAtual.diasSemana.length * sugestaoAtual.minutosPorDia;

    abrirModal(
      `Sugestão de Cronograma — ${item.titulo}`,
      `
        <div class="modal-form">
          <div class="restore-summary">
            <div><strong>Dias sugeridos:</strong> ${escapeHtml(nomesDias)}</div>
            <div><strong>Meta diária:</strong> ${formatarMinutos(sugestaoAtual.minutosPorDia)} por dia</div>
            <div><strong>Total semanal:</strong> ${formatarMinutos(totalSemanalCalculado)}</div>
          </div>

          <div class="alert alert-info">
            <strong>Por que essa distribuição:</strong> ${escapeHtml(sugestaoAtual.justificativa)}
          </div>

          <div id="ai-sched-apply-error" class="alert alert-error" hidden></div>

          <div class="modal-actions modal-actions-spread">
            <button type="button" id="btn-ai-sched-back" class="btn btn-secondary">
              &larr; Ajustar opções
            </button>
            <div class="actions-inline">
              <button type="button" class="btn btn-secondary" data-close-modal>Cancelar</button>
              <button type="button" id="btn-apply-ai-schedule" class="btn btn-primary">
                Aplicar nesta disciplina
              </button>
            </div>
          </div>
        </div>
      `
    );

    const erroEl = document.getElementById("ai-sched-apply-error");
    const btnBack = document.getElementById("btn-ai-sched-back");
    const btnApply = document.getElementById("btn-apply-ai-schedule");

    modalBody.querySelector("[data-close-modal]").addEventListener("click", fecharModal);
    btnBack.addEventListener("click", renderizarEtapaConfiguracao);

    btnApply.addEventListener("click", async () => {
      erroEl.hidden = true;
      btnApply.disabled = true;
      btnBack.disabled = true;
      btnApply.textContent = "Aplicando...";

      try {
        await onAplicarSugestao({
          diasSemana: sugestaoAtual.diasSemana,
          minutosPorDia: sugestaoAtual.minutosPorDia
        });
        fecharModal();
      } catch (erro) {
        erroEl.textContent = erro.message || "Não foi possível aplicar o cronograma.";
        erroEl.hidden = false;
        btnApply.disabled = false;
        btnBack.disabled = false;
        btnApply.textContent = "Aplicar nesta disciplina";
      }
    });
  }

  renderizarEtapaConfiguracao();
}
