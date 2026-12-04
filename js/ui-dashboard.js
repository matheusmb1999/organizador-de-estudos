// Renderizacao das abas principais: Faculdade e Cursos Complementares
import {
  calcularContadorSemestre,
  calcularProgressoItem,
  construirCronogramaSemanal,
  cronogramaEstaDefinido,
  escapeHtml,
  formatarDataBR,
  formatarMinutos,
  formatarResumoCronograma,
  listarAnosDisponiveisCursos,
  somarMinutosPorAnoCursos,
  somarMinutosPorItem,
  somarMinutosPorSemestre
} from "./logic.js";
import { formatarDataHoraBackup } from "./backup.js";

/**
 * Renderiza um cartao de disciplina ou curso para a grade do painel.
 */
function renderizarCartaoItem(item, studyLogs) {
  const progresso = calcularProgressoItem(item);
  const minutosItem = somarMinutosPorItem(studyLogs, item.id);
  const finalizado = item.status === "finalizado";
  const labelUnidade = item.tipo === "curso" ? "aulas" : "modulos";
  const resumoCronograma = formatarResumoCronograma(item.cronograma);

  const resumoUnidades =
    progresso.totalModulos > 0
      ? `${progresso.modulosConcluidos}/${progresso.totalModulos} ${labelUnidade}`
      : progresso.totalTemas > 0
        ? `${progresso.temasConcluidos}/${progresso.totalTemas} temas`
        : "Sem conteudo cadastrado";

  return `
    <article
      class="study-card ${finalizado ? "study-card-done" : ""}"
      data-action="open-item"
      data-item-id="${escapeHtml(item.id)}"
      tabindex="0"
      role="button"
      aria-label="Abrir ${escapeHtml(item.titulo)}"
    >
      <div class="study-card-header">
        <h3 class="study-card-title">${escapeHtml(item.titulo)}</h3>
        <span class="status-pill ${finalizado ? "status-done" : "status-active"}">
          ${finalizado ? "Finalizado" : "Em andamento"}
        </span>
      </div>

      <div class="progress-block">
        <div class="progress-meta">
          <span>Progresso</span>
          <strong>${progresso.percentual}%</strong>
        </div>
        <div class="progress-track" aria-hidden="true">
          <div class="progress-fill" style="width: ${progresso.percentual}%"></div>
        </div>
      </div>

      ${
        resumoCronograma
          ? `<div class="card-schedule-meta">
               <span class="schedule-badge">Meta: ${escapeHtml(resumoCronograma)}</span>
             </div>`
          : ""
      }

      <div class="study-card-footer">
        <span class="text-muted">${resumoUnidades}</span>
        <span class="hours-pill">${formatarMinutos(minutosItem)}</span>
      </div>
    </article>
  `;
}

/**
 * Renderiza o bloco recolhivel do Cronograma da Semana na aba Faculdade.
 */
function renderizarBlocoCronogramaSemanal(disciplinas, aberto) {
  const gradeSemanal = construirCronogramaSemanal(disciplinas);
  const disciplinasComMeta = disciplinas.filter((d) => cronogramaEstaDefinido(d.cronograma)).length;
  const totalMinutosSemana = gradeSemanal.reduce((soma, dia) => soma + dia.totalMinutos, 0);

  const resumoTopo =
    disciplinasComMeta > 0
      ? `${disciplinasComMeta} disciplina(s) com meta · ${formatarMinutos(totalMinutosSemana)}/semana`
      : "Nenhuma meta diaria configurada ainda";

  const corpoHtml =
    disciplinasComMeta === 0
      ? `<p class="text-muted text-sm empty-inline">
           Abra qualquer disciplina abaixo e clique em <strong>Editar Cronograma</strong> para definir sua meta diaria e os dias de estudo.
         </p>`
      : `<div class="weekly-schedule-grid">
          ${gradeSemanal
            .map(({ dia, itens, totalMinutos }) => {
              const itensHtml =
                itens.length > 0
                  ? `<ul class="schedule-day-list">
                      ${itens
                        .map(
                          (disc) => `
                            <li>
                              <button
                                type="button"
                                class="schedule-day-item ${disc.finalizado ? "schedule-day-item-done" : ""}"
                                data-action="open-item"
                                data-item-id="${escapeHtml(disc.id)}"
                              >
                                <span class="schedule-day-item-title">${escapeHtml(disc.titulo)}</span>
                                <span class="hours-pill">${formatarMinutos(disc.minutosPorDia)}</span>
                              </button>
                            </li>
                          `
                        )
                        .join("")}
                    </ul>`
                  : `<p class="text-muted text-sm empty-inline">Livre</p>`;

              return `
                <div class="schedule-day-card ${itens.length === 0 ? "schedule-day-empty" : ""}">
                  <div class="schedule-day-header">
                    <strong>${escapeHtml(dia.nome)}</strong>
                    <span class="badge ${totalMinutos > 0 ? "" : "badge-neutral"}">
                      ${formatarMinutos(totalMinutos)}
                    </span>
                  </div>
                  ${itensHtml}
                </div>
              `;
            })
            .join("")}
        </div>`;

  return `
    <details class="card schedule-collapsible" data-schedule-panel ${aberto ? "open" : ""}>
      <summary class="schedule-summary">
        <div class="schedule-summary-title">
          <span class="schedule-chevron" aria-hidden="true"></span>
          <strong>Cronograma da Semana</strong>
        </div>
        <span class="text-muted text-sm">${escapeHtml(resumoTopo)}</span>
      </summary>
      <div class="schedule-collapsible-body">
        ${corpoHtml}
      </div>
    </details>
  `;
}

/**
 * Renderiza o painel da aba Faculdade.
 */
function renderizarAbaFaculdade(state) {
  const { semesters, studyItems, studyLogs, preferences } = state;
  const activeSemester = semesters.find((s) => s.id === preferences.activeSemesterId) || null;
  const archivedCount = semesters.filter((s) => s.id !== activeSemester?.id).length;
  const textoUltimoBackup = formatarDataHoraBackup(preferences.ultimoBackupEm);

  // Caso ainda nao haja semestre ativo configurado
  if (!activeSemester) {
    return `
      <section class="panel-header card">
        <div class="panel-header-top">
          <div>
            <h1 class="page-title">Faculdade</h1>
            <p class="text-muted">Crie seu primeiro semestre para comecar a organizar suas disciplinas e horas.</p>
            <p class="text-muted text-sm backup-status-line">
              Ultimo backup: <strong>${escapeHtml(textoUltimoBackup)}</strong>
            </p>
          </div>
          <div class="actions-inline">
            <button type="button" class="btn btn-secondary" data-action="open-history">
              Historico / Backup${archivedCount > 0 ? ` (${archivedCount})` : ""}
            </button>
            <button type="button" class="btn btn-primary" data-action="open-new-semester">
              + Novo Semestre
            </button>
          </div>
        </div>
      </section>

      <section class="card empty-state">
        <h2>Nenhum semestre ativo</h2>
        <p class="text-muted">
          Defina o nome do semestre (ex.: 2026.2) e as datas de inicio e fim para ativar o contador regressivo e cadastrar disciplinas.
        </p>
        <button type="button" class="btn btn-primary" data-action="open-new-semester">
          Criar Primeiro Semestre
        </button>
      </section>
    `;
  }

  const contador = calcularContadorSemestre(activeSemester.dataFim);
  const totalMinutosSemestre = somarMinutosPorSemestre(studyLogs, activeSemester.id);

  const disciplinas = studyItems
    .filter((item) => item.tipo === "faculdade" && item.semesterId === activeSemester.id)
    .sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));

  const gradeHtml =
    disciplinas.length > 0
      ? `<div class="cards-grid">${disciplinas
          .map((d) => renderizarCartaoItem(d, studyLogs))
          .join("")}</div>`
      : `
        <section class="card empty-state">
          <h2>Nenhuma disciplina neste semestre</h2>
          <p class="text-muted">Adicione as disciplinas de ${escapeHtml(activeSemester.nome)} para acompanhar temas, modulos e horas.</p>
          <button type="button" class="btn btn-primary" data-action="open-new-item" data-tipo="faculdade">
            + Nova Disciplina
          </button>
        </section>
      `;

  return `
    <section class="panel-header card">
      <div class="panel-header-top">
        <div>
          <div class="eyebrow-row">
            <span class="badge">Semestre Ativo</span>
            <span class="text-muted text-sm">
              ${formatarDataBR(activeSemester.dataInicio)} ate ${formatarDataBR(activeSemester.dataFim)}
            </span>
          </div>
          <h1 class="page-title">${escapeHtml(activeSemester.nome)}</h1>
        </div>

        <div class="actions-inline">
          <button type="button" class="btn btn-primary" data-action="open-log-hours" data-tipo="faculdade">
            + Registrar Horas
          </button>
          <button type="button" class="btn btn-secondary" data-action="open-new-item" data-tipo="faculdade">
            + Nova Disciplina
          </button>
        </div>
      </div>

      <div class="stats-strip">
        <div class="stat-box ${contador.encerrado ? "stat-box-ended" : "stat-box-highlight"}">
          <span class="stat-label">Contador Regressivo</span>
          <strong class="stat-value">${escapeHtml(contador.texto)}</strong>
          <button type="button" class="btn-link" data-action="open-edit-semester-end">
            Editar data fim
          </button>
        </div>

        <div class="stat-box">
          <span class="stat-label">Horas no Semestre</span>
          <strong class="stat-value">${formatarMinutos(totalMinutosSemestre)}</strong>
          <span class="text-muted text-sm">${disciplinas.length} disciplina(s)</span>
        </div>

        <div class="stat-box stat-box-actions">
          <span class="stat-label">Gestao e Backup</span>
          <div class="actions-inline">
            <button type="button" class="btn btn-secondary btn-sm" data-action="open-new-semester">
              Novo / Trocar
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="archive-semester">
              Arquivar Atual
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="open-history">
              Historico / Backup${archivedCount > 0 ? ` (${archivedCount})` : ""}
            </button>
          </div>
          <span class="text-muted text-sm">
            Ultimo backup: <strong>${escapeHtml(textoUltimoBackup)}</strong>
          </span>
        </div>
      </div>
    </section>

    ${renderizarBlocoCronogramaSemanal(disciplinas, Boolean(state.scheduleExpanded))}

    ${gradeHtml}
  `;
}

/**
 * Renderiza o painel da aba Cursos Complementares.
 */
function renderizarAbaCursos(state) {
  const { studyItems, studyLogs, selectedCourseYear, courseStatusFilter } = state;
  const anosDisponiveis = listarAnosDisponiveisCursos(studyLogs);
  const totalMinutosAno = somarMinutosPorAnoCursos(studyLogs, selectedCourseYear);

  const todosCursos = studyItems
    .filter((item) => item.tipo === "curso")
    .sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));

  const cursosFiltrados = todosCursos.filter((curso) => {
    if (courseStatusFilter === "em_andamento") return curso.status !== "finalizado";
    if (courseStatusFilter === "finalizado") return curso.status === "finalizado";
    return true;
  });

  const opcoesAnos = anosDisponiveis
    .map(
      (ano) =>
        `<option value="${ano}" ${Number(ano) === Number(selectedCourseYear) ? "selected" : ""}>${ano}</option>`
    )
    .join("");

  const gradeHtml =
    cursosFiltrados.length > 0
      ? `<div class="cards-grid">${cursosFiltrados
          .map((c) => renderizarCartaoItem(c, studyLogs))
          .join("")}</div>`
      : `
        <section class="card empty-state">
          <h2>${todosCursos.length === 0 ? "Nenhum curso cadastrado" : "Nenhum curso neste filtro"}</h2>
          <p class="text-muted">
            ${
              todosCursos.length === 0
                ? "Cadastre seus cursos complementares para acompanhar aulas, progresso e horas anuais."
                : "Altere o filtro de status acima ou adicione um novo curso."
            }
          </p>
          <button type="button" class="btn btn-primary" data-action="open-new-item" data-tipo="curso">
            + Novo Curso
          </button>
        </section>
      `;

  return `
    <section class="panel-header card">
      <div class="panel-header-top">
        <div>
          <span class="badge">Cursos Complementares</span>
          <h1 class="page-title">Meus Cursos</h1>
        </div>

        <div class="actions-inline">
          <button type="button" class="btn btn-primary" data-action="open-log-hours" data-tipo="curso">
            + Registrar Horas
          </button>
          <button type="button" class="btn btn-secondary" data-action="open-new-item" data-tipo="curso">
            + Novo Curso
          </button>
        </div>
      </div>

      <div class="stats-strip courses-controls">
        <div class="stat-box">
          <label class="stat-label" for="select-course-year">Ano de Referencia</label>
          <select id="select-course-year" class="input-select" data-action="change-course-year">
            ${opcoesAnos}
          </select>
        </div>

        <div class="stat-box stat-box-highlight">
          <span class="stat-label">Horas Estudadas em ${selectedCourseYear}</span>
          <strong class="stat-value">${formatarMinutos(totalMinutosAno)}</strong>
          <span class="text-muted text-sm">${todosCursos.length} curso(s) no total</span>
        </div>

        <div class="stat-box">
          <span class="stat-label">Filtrar por Status</span>
          <div class="filter-group" role="group" aria-label="Filtro de status dos cursos">
            <button
              type="button"
              class="filter-btn ${courseStatusFilter === "todos" ? "active" : ""}"
              data-action="filter-courses"
              data-status="todos"
            >
              Todos
            </button>
            <button
              type="button"
              class="filter-btn ${courseStatusFilter === "em_andamento" ? "active" : ""}"
              data-action="filter-courses"
              data-status="em_andamento"
            >
              Em andamento
            </button>
            <button
              type="button"
              class="filter-btn ${courseStatusFilter === "finalizado" ? "active" : ""}"
              data-action="filter-courses"
              data-status="finalizado"
            >
              Concluidos
            </button>
          </div>
        </div>
      </div>
    </section>

    ${gradeHtml}
  `;
}

/**
 * Renderiza o painel principal conforme a aba ativa.
 */
export function renderizarDashboard(container, state) {
  if (state.activeTab === "cursos") {
    container.innerHTML = renderizarAbaCursos(state);
  } else {
    container.innerHTML = renderizarAbaFaculdade(state);
  }
}
