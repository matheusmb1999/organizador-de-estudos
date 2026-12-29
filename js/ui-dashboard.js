// Renderizacao das abas principais: Faculdade e Cursos Complementares
import {
  calcularContadorSemestre,
  calcularProgressoIdioma,
  calcularProgressoItem,
  calcularStatusDataImportante,
  calcularStatusInicioSemestre,
  construirCronogramaSemanal,
  cronogramaEstaDefinido,
  cursoPertenceAoAno,
  escapeHtml,
  formatarDataBR,
  formatarMinutos,
  formatarResumoCronograma,
  listarAnosDisponiveisCursos,
  listarProximasAvaliacoes,
  obterRotulosTipo,
  ordenarDatasImportantes,
  ordenarItensEstudo,
  ordenarNiveisIdioma,
  somarMinutosPorAnoCursos,
  somarMinutosPorItem,
  somarMinutosPorSemestre,
  somarMinutosTodosCursos,
  somarMinutosTodosIdiomas
} from "./logic.js";

/**
 * Renderiza um cartao de disciplina ou curso para a grade do painel.
 */
function renderizarCartaoItem(item, studyLogs) {
  const rotulos = obterRotulosTipo(item.tipo);
  const progresso = calcularProgressoItem(item);
  const minutosItem = somarMinutosPorItem(studyLogs, item.id);
  const finalizado = item.status === "finalizado";
  const resumoCronograma = formatarResumoCronograma(item.cronograma);
  const anoConclusao =
    item.tipo === "curso" && finalizado && item.anoConclusao
      ? Number(item.anoConclusao)
      : null;
  const instituicaoCurso =
    item.tipo === "curso" && typeof item.instituicao === "string" && item.instituicao.trim()
      ? item.instituicao.trim()
      : null;

  const resumoUnidades =
    progresso.totalModulos > 0
      ? `${progresso.modulosConcluidos}/${progresso.totalModulos} ${rotulos.unidadePlural}`
      : progresso.totalTemas > 0
        ? `${progresso.temasConcluidos}/${progresso.totalTemas} temas`
        : "Sem conteúdo cadastrado";

  const statusTexto = finalizado
    ? anoConclusao
      ? `${rotulos.finalizadoLabel} · ${anoConclusao}`
      : rotulos.finalizadoLabel
    : "Em andamento";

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
          ${escapeHtml(statusTexto)}
        </span>
      </div>

      ${
        instituicaoCurso
          ? `<div class="study-card-institution">${escapeHtml(instituicaoCurso)}</div>`
          : ""
      }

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
        <span class="text-muted">${escapeHtml(resumoUnidades)}</span>
        <span class="hours-pill">${formatarMinutos(minutosItem)}</span>
      </div>

      ${
        item.tipo === "curso" && !finalizado
          ? `<div class="study-card-quick-actions">
               <button
                 type="button"
                 class="btn-link"
                 data-action="toggle-item-status"
                 data-item-id="${escapeHtml(item.id)}"
               >
                 Marcar como finalizado
               </button>
             </div>`
          : ""
      }
    </article>
  `;
}

/**
 * Renderiza o cartao recolhivel "Proximas Avaliacoes" na aba Faculdade.
 * Exibe apenas avaliacoes futuras (data >= hoje) das disciplinas de semestres ativos,
 * mostrando exclusivamente: data em dd/mm, tipo (AV/AVS/Simulado) e nome da disciplina.
 * Oculta o bloco quando nao houver avaliacoes futuras cadastradas.
 */
function renderizarBlocoProximasAvaliacoes(disciplinasAtivas, aberto) {
  const proximas = listarProximasAvaliacoes(disciplinasAtivas);
  if (proximas.length === 0) {
    return "";
  }

  const resumoTopo =
    proximas.length === 1
      ? "1 avaliação agendada"
      : `${proximas.length} avaliações agendadas`;

  const listaHtml = proximas
    .map(
      (av) => `
        <li>
          <button
            type="button"
            class="upcoming-exam-row"
            data-action="open-item"
            data-item-id="${escapeHtml(av.itemId)}"
          >
            <span class="exam-date-pill">${escapeHtml(av.dataFormatada)}</span>
            <span class="exam-type-badge exam-type-${escapeHtml(av.tipo.toLowerCase())}">
              ${escapeHtml(av.tipo)}
            </span>
            <span class="upcoming-exam-subject">${escapeHtml(av.disciplinaTitulo)}</span>
          </button>
        </li>
      `
    )
    .join("");

  return `
    <details
      class="card schedule-collapsible"
      data-exams-panel
      ${aberto ? "open" : ""}
    >
      <summary class="schedule-summary">
        <div class="schedule-summary-title">
          <span class="schedule-chevron" aria-hidden="true"></span>
          <strong>Próximas Avaliações</strong>
        </div>
        <span class="text-muted text-sm">${escapeHtml(resumoTopo)}</span>
      </summary>
      <div class="schedule-collapsible-body">
        <ul class="upcoming-exams-list">${listaHtml}</ul>
      </div>
    </details>
  `;
}

/**
 * Renderiza o bloco recolhivel "Datas Importantes" vinculado ao semestre ativo na aba Faculdade.
 */
function renderizarBlocoDatasImportantes(activeSemester, aberto) {
  const datas = ordenarDatasImportantes(activeSemester?.datasImportantes);
  const resumoTopo =
    datas.length === 0
      ? "Nenhuma data cadastrada"
      : datas.length === 1
        ? "1 data cadastrada"
        : `${datas.length} datas cadastradas`;

  const listaHtml =
    datas.length > 0
      ? `<ul class="important-dates-list">
          ${datas
            .map((item) => {
              const status = calcularStatusDataImportante(item.data);
              let classeBadge = "date-badge-future";
              if (status.estado === "hoje") {
                classeBadge = "date-badge-today";
              } else if (status.estado === "passado") {
                classeBadge = "date-badge-past";
              } else if (status.urgente) {
                classeBadge = "date-badge-soon";
              }

              return `
                <li class="important-date-row ${status.estado === "passado" ? "important-date-past" : ""}">
                  <div class="important-date-main">
                    <span class="exam-date-pill">${escapeHtml(formatarDataBR(item.data))}</span>
                    <span class="important-date-title">${escapeHtml(item.titulo)}</span>
                    <span class="date-countdown-badge ${classeBadge}">
                      ${escapeHtml(status.texto)}
                    </span>
                  </div>
                  <div class="row-actions">
                    <button
                      type="button"
                      class="btn-icon"
                      data-action="open-edit-important-date"
                      data-date-id="${escapeHtml(item.id)}"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      class="btn-icon btn-icon-danger"
                      data-action="delete-important-date"
                      data-date-id="${escapeHtml(item.id)}"
                    >
                      Excluir
                    </button>
                  </div>
                </li>
              `;
            })
            .join("")}
        </ul>`
      : `<p class="text-muted text-sm empty-inline">Nenhuma data importante cadastrada neste semestre ainda.</p>`;

  return `
    <details
      class="card schedule-collapsible"
      data-important-dates-panel
      ${aberto ? "open" : ""}
    >
      <summary class="schedule-summary">
        <div class="schedule-summary-title">
          <span class="schedule-chevron" aria-hidden="true"></span>
          <strong>Datas Importantes</strong>
        </div>
        <span class="text-muted text-sm">${escapeHtml(resumoTopo)}</span>
      </summary>
      <div class="schedule-collapsible-body">
        <div class="important-dates-toolbar">
          <span class="text-muted text-sm">
            Prazos, feriados, entregas e marcos de ${escapeHtml(activeSemester.nome)}.
          </span>
          <button type="button" class="btn btn-secondary btn-sm" data-action="open-add-important-date">
            + Nova Data
          </button>
        </div>
        ${listaHtml}
      </div>
    </details>
  `;
}

/**
 * Renderiza o bloco recolhivel "Cronograma da Semana" para a aba Faculdade ou Cursos.
 */
function renderizarBlocoCronogramaSemanal(itens, aberto, tipo = "faculdade") {
  const rotulos = obterRotulosTipo(tipo);
  const gradeSemanal = construirCronogramaSemanal(itens);
  const itensComMeta = itens.filter((item) => cronogramaEstaDefinido(item.cronograma)).length;
  const totalMinutosSemana = gradeSemanal.reduce((soma, dia) => soma + dia.totalMinutos, 0);

  const resumoTopo =
    itensComMeta > 0
      ? `${rotulos.itemComContagem(itensComMeta)} com meta · ${formatarMinutos(totalMinutosSemana)}/semana`
      : "Nenhuma meta diária configurada ainda";

  const corpoHtml =
    itensComMeta === 0
      ? `<p class="text-muted text-sm empty-inline">
           Abra qualquer ${rotulos.substantivoMinusculo} abaixo e clique em <strong>Editar Cronograma</strong> para definir sua meta diária e os dias de estudo.
         </p>`
      : `<div class="weekly-schedule-grid">
          ${gradeSemanal
            .map(({ dia, itens: itensDoDia, totalMinutos }) => {
              const itensHtml =
                itensDoDia.length > 0
                  ? `<ul class="schedule-day-list">
                      ${itensDoDia
                        .map(
                          (item) => `
                            <li>
                              <button
                                type="button"
                                class="schedule-day-item ${item.finalizado ? "schedule-day-item-done" : ""}"
                                data-action="open-item"
                                data-item-id="${escapeHtml(item.id)}"
                              >
                                <span class="schedule-day-item-title">${escapeHtml(item.titulo)}</span>
                                <span class="hours-pill">${formatarMinutos(item.minutosPorDia)}</span>
                              </button>
                            </li>
                          `
                        )
                        .join("")}
                    </ul>`
                  : `<p class="text-muted text-sm empty-inline">Livre</p>`;

              return `
                <div class="schedule-day-card ${itensDoDia.length === 0 ? "schedule-day-empty" : ""}">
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
    <details
      class="card schedule-collapsible"
      data-schedule-panel="${escapeHtml(tipo)}"
      ${aberto ? "open" : ""}
    >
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
  const rotulosFaculdade = obterRotulosTipo("faculdade");

  // Caso ainda nao haja semestre ativo configurado
  if (!activeSemester) {
    return `
      <section class="panel-header card">
        <div class="panel-header-top">
          <div>
            <h1 class="page-title">Faculdade</h1>
            <p class="text-muted">Crie seu primeiro semestre para começar a organizar suas disciplinas e horas.</p>
          </div>
          <div class="actions-inline">
            ${
              archivedCount > 0
                ? `<button type="button" class="btn btn-secondary" data-action="open-history">
                     Histórico (${archivedCount})
                   </button>`
                : ""
            }
            <button type="button" class="btn btn-primary" data-action="open-new-semester">
              + Novo Semestre
            </button>
          </div>
        </div>
      </section>

      <section class="card empty-state">
        <h2>Nenhum semestre ativo</h2>
        <p class="text-muted">
          Defina o nome do semestre (ex.: 2026.2) e as datas de início e fim para ativar o contador regressivo e cadastrar disciplinas.
        </p>
        <button type="button" class="btn btn-primary" data-action="open-new-semester">
          Criar Primeiro Semestre
        </button>
      </section>
    `;
  }

  const contador = calcularContadorSemestre(activeSemester.dataFim);
  const statusInicio = calcularStatusInicioSemestre(activeSemester.dataInicio);
  const totalMinutosSemestre = somarMinutosPorSemestre(studyLogs, activeSemester.id);

  const textoPeriodo = activeSemester.dataFim
    ? `${formatarDataBR(activeSemester.dataInicio)} até ${formatarDataBR(activeSemester.dataFim)}`
    : activeSemester.dataInicio
      ? `Início em ${formatarDataBR(activeSemester.dataInicio)}`
      : "Datas não definidas";

  const disciplinas = ordenarItensEstudo(
    studyItems.filter((item) => item.tipo === "faculdade" && item.semesterId === activeSemester.id)
  );

  const gradeHtml =
    disciplinas.length > 0
      ? `<div class="cards-grid">${disciplinas
          .map((d) => renderizarCartaoItem(d, studyLogs))
          .join("")}</div>`
      : `
        <section class="card empty-state">
          <h2>Nenhuma disciplina neste semestre</h2>
          <p class="text-muted">Adicione as disciplinas de ${escapeHtml(activeSemester.nome)} para acompanhar temas, módulos e horas.</p>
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
              ${escapeHtml(textoPeriodo)}
            </span>
            ${
              statusInicio.futuro
                ? `<span class="badge-semester-future">${escapeHtml(statusInicio.texto)}</span>`
                : ""
            }
          </div>
          <div class="title-inline-row">
            <h1 class="page-title">${escapeHtml(activeSemester.nome)}</h1>
            <button
              type="button"
              class="btn-icon"
              data-action="rename-semester"
              data-semester-id="${escapeHtml(activeSemester.id)}"
              title="Renomear semestre ativo"
            >
              Renomear
            </button>
          </div>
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
          <button type="button" class="btn-link" data-action="open-edit-semester-dates">
            Editar datas do semestre
          </button>
        </div>

        <div class="stat-box">
          <span class="stat-label">Horas no Semestre</span>
          <strong class="stat-value">${formatarMinutos(totalMinutosSemestre)}</strong>
          <span class="text-muted text-sm">${rotulosFaculdade.itemComContagem(disciplinas.length)}</span>
        </div>

        <div class="stat-box stat-box-actions">
          <span class="stat-label">Gestão do Semestre</span>
          <div class="actions-inline">
            <button type="button" class="btn btn-secondary btn-sm" data-action="open-new-semester">
              Novo / Trocar
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="archive-semester">
              Arquivar Atual
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-action="open-history">
              Histórico${archivedCount > 0 ? ` (${archivedCount})` : ""}
            </button>
          </div>
        </div>
      </div>
    </section>

    ${renderizarBlocoProximasAvaliacoes(
      studyItems.filter(
        (item) =>
          item.tipo === "faculdade" &&
          (item.semesterId === activeSemester.id ||
            semesters.some((s) => s.id === item.semesterId && s.status === "ativo"))
      ),
      Boolean(state.examsExpandedFaculdade)
    )}

    ${renderizarBlocoDatasImportantes(activeSemester, Boolean(state.importantDatesExpandedFaculdade))}

    ${renderizarBlocoCronogramaSemanal(disciplinas, Boolean(state.scheduleExpandedFaculdade), "faculdade")}

    ${gradeHtml}
  `;
}

/**
 * Renderiza o painel da aba Cursos Complementares.
 */
function renderizarAbaCursos(state) {
  const { studyItems, studyLogs, selectedCourseYear, courseStatusFilter } = state;
  const rotulosCursos = obterRotulosTipo("curso");

  const todosCursos = ordenarItensEstudo(
    studyItems.filter((item) => item.tipo === "curso")
  );

  const anosDisponiveis = listarAnosDisponiveisCursos(todosCursos, studyLogs);

  // Garante que se o ano selecionado deixar de existir na lista, volte para "todos"
  const anoAtivo =
    selectedCourseYear !== "todos" &&
    anosDisponiveis.includes(Number(selectedCourseYear))
      ? String(selectedCourseYear)
      : "todos";

  const totalMinutosExibidos =
    anoAtivo === "todos"
      ? somarMinutosTodosCursos(studyLogs)
      : somarMinutosPorAnoCursos(studyLogs, Number(anoAtivo));

  const cursosFiltrados = todosCursos.filter((curso) => {
    const passaStatus =
      courseStatusFilter === "em_andamento"
        ? curso.status !== "finalizado"
        : courseStatusFilter === "finalizado"
          ? curso.status === "finalizado"
          : true;

    const passaAno = cursoPertenceAoAno(curso, anoAtivo, studyLogs);
    return passaStatus && passaAno;
  });

  const opcoesAnos = [
    `<option value="todos" ${anoAtivo === "todos" ? "selected" : ""}>Todos</option>`,
    ...anosDisponiveis.map(
      (ano) =>
        `<option value="${ano}" ${String(ano) === anoAtivo ? "selected" : ""}>${ano}</option>`
    )
  ].join("");

  const labelHoras =
    anoAtivo === "todos"
      ? "Horas Estudadas (Todos os anos)"
      : `Horas Estudadas em ${anoAtivo}`;

  const gradeHtml =
    cursosFiltrados.length > 0
      ? `<div class="cards-grid">${cursosFiltrados
          .map((c) => renderizarCartaoItem(c, studyLogs))
          .join("")}</div>`
      : `
        <section class="card empty-state">
          <h2>${todosCursos.length === 0 ? "Nenhum curso cadastrado" : "Nenhum curso encontrado neste filtro"}</h2>
          <p class="text-muted">
            ${
              todosCursos.length === 0
                ? "Cadastre seus cursos complementares para acompanhar aulas, progresso e horas estudadas."
                : "Altere os filtros de ano ou status acima, ou adicione um novo curso."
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
          <label class="stat-label" for="select-course-year">Ano</label>
          <select id="select-course-year" class="input-select" data-action="change-course-year">
            ${opcoesAnos}
          </select>
        </div>

        <div class="stat-box stat-box-highlight">
          <span class="stat-label">${escapeHtml(labelHoras)}</span>
          <strong class="stat-value">${formatarMinutos(totalMinutosExibidos)}</strong>
          <span class="text-muted text-sm">${
            cursosFiltrados.length === 1
              ? "1 curso exibido"
              : `${cursosFiltrados.length} cursos exibidos`
          }</span>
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
              Concluídos
            </button>
          </div>
        </div>
      </div>
    </section>

    ${renderizarBlocoCronogramaSemanal(todosCursos, Boolean(state.scheduleExpandedCursos), "curso")}

    ${gradeHtml}
  `;
}

/**
 * Renderiza o cartao de um idioma na aba Idiomas.
 */
function renderizarCartaoIdioma(idioma, studyLogs) {
  const progresso = calcularProgressoIdioma(idioma);
  const niveis = ordenarNiveisIdioma(idioma.niveis);
  const minutosIdioma = somarMinutosPorItem(studyLogs, idioma.id);
  const concluido = progresso.totalNiveis > 0 && progresso.percentual >= 100;
  const proximoNivel = niveis.find((n) => !n.concluido) || null;

  const badgeStatus = concluido
    ? "Concluído"
    : proximoNivel
      ? proximoNivel.cefr
        ? `Atual · ${proximoNivel.cefr}`
        : "Em andamento"
      : "Em andamento";

  const resumoNiveis =
    progresso.totalNiveis > 0
      ? `${progresso.niveisConcluidos}/${progresso.totalNiveis} níveis concluídos`
      : "Sem níveis cadastrados";

  return `
    <article
      class="study-card ${concluido ? "study-card-done" : ""}"
      data-action="open-language"
      data-language-id="${escapeHtml(idioma.id)}"
      tabindex="0"
      role="button"
      aria-label="Abrir idioma ${escapeHtml(idioma.nome)}"
    >
      <div class="study-card-header">
        <h3 class="study-card-title">${escapeHtml(idioma.nome)}</h3>
        <span class="status-pill ${concluido ? "status-done" : "status-active"}">
          ${escapeHtml(badgeStatus)}
        </span>
      </div>

      ${
        idioma.plataforma
          ? `<div class="study-card-institution">${escapeHtml(idioma.plataforma)}</div>`
          : ""
      }

      <div class="progress-block">
        <div class="progress-meta">
          <span>Progresso</span>
          <strong>${progresso.percentual}%</strong>
        </div>
        <div class="progress-track" aria-hidden="true">
          <div class="progress-fill" style="width: ${progresso.percentual}%"></div>
        </div>
      </div>

      <div class="study-card-footer">
        <span class="text-muted">${escapeHtml(resumoNiveis)}</span>
        <span class="hours-pill">${formatarMinutos(minutosIdioma)}</span>
      </div>
    </article>
  `;
}

/**
 * Renderiza o painel da aba Idiomas.
 */
function renderizarAbaIdiomas(state) {
  const { languages = [], studyLogs } = state;
  const idiomasOrdenados = [...languages].sort((a, b) =>
    String(a.nome || "").localeCompare(String(b.nome || ""), "pt-BR", { sensitivity: "base" })
  );
  const totalMinutosIdiomas = somarMinutosTodosIdiomas(studyLogs);

  const gradeHtml =
    idiomasOrdenados.length > 0
      ? `<div class="cards-grid">${idiomasOrdenados
          .map((lang) => renderizarCartaoIdioma(lang, studyLogs))
          .join("")}</div>`
      : `
        <section class="card empty-state">
          <h2>Nenhum idioma cadastrado</h2>
          <p class="text-muted">
            Cadastre seus idiomas (com a estrutura pronta da Open English de Níveis 1 a 10 - CEFR ou personalizada) para acompanhar níveis, certificados e horas estudadas.
          </p>
          <button type="button" class="btn btn-primary" data-action="open-new-language">
            + Novo Idioma
          </button>
        </section>
      `;

  return `
    <section class="panel-header card">
      <div class="panel-header-top">
        <div>
          <span class="badge badge-language-tag">Idiomas</span>
          <h1 class="page-title">Meus Idiomas</h1>
        </div>

        <div class="actions-inline">
          <button type="button" class="btn btn-primary" data-action="open-log-hours" data-tipo="idioma">
            + Registrar Horas
          </button>
          <button type="button" class="btn btn-secondary" data-action="open-new-language">
            + Novo Idioma
          </button>
        </div>
      </div>

      <div class="stats-strip languages-stats-strip">
        <div class="stat-box stat-box-highlight">
          <span class="stat-label">Horas Estudadas em Idiomas</span>
          <strong class="stat-value">${formatarMinutos(totalMinutosIdiomas)}</strong>
          <span class="text-muted text-sm">Total acumulado</span>
        </div>

        <div class="stat-box">
          <span class="stat-label">Idiomas Cadastrados</span>
          <strong class="stat-value">${idiomasOrdenados.length}</strong>
          <span class="text-muted text-sm">
            ${idiomasOrdenados.length === 1 ? "1 idioma ativo" : `${idiomasOrdenados.length} idiomas`}
          </span>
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
  } else if (state.activeTab === "idiomas") {
    container.innerHTML = renderizarAbaIdiomas(state);
  } else {
    container.innerHTML = renderizarAbaFaculdade(state);
  }
}
