// Renderizacao da Tela de Detalhe de uma Disciplina ou Curso
import {
  calcularProgressoIdioma,
  calcularProgressoItem,
  escapeHtml,
  formatarDataBR,
  formatarDataDiaMes,
  formatarMinutos,
  formatarResumoCronograma,
  obterRotulosTipo,
  ordenarAvaliacoes,
  ordenarLogsMaisRecentes,
  ordenarNiveisIdioma,
  somarMinutosPorItem
} from "./logic.js";
import { obterResumoTimer, POMODORO_PRESETS } from "./timer.js";

// Icone SVG inline do Gemini Notebook (NotebookLM: arcos concentricos + estrela Gemini)
const ICONE_NOTEBOOK_GEMINI = `
  <svg class="notebook-svg-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 17.5a8 8 0 0 1 16 0"></path>
    <path d="M7.2 17.5a4.8 4.8 0 0 1 9.6 0"></path>
    <path d="M10.4 17.5a1.6 1.6 0 0 1 3.2 0"></path>
    <path d="M18.5 3.5l.6 1.9 1.9.6-1.9.6-.6 1.9-.6-1.9-1.9-.6 1.9-.6z" fill="currentColor" stroke="none"></path>
  </svg>
`;

const ICONE_TRES_PONTOS = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
    <circle cx="12" cy="5" r="1.8"></circle>
    <circle cx="12" cy="12" r="1.8"></circle>
    <circle cx="12" cy="19" r="1.8"></circle>
  </svg>
`;

/**
 * Renderiza um tema em acordeao (<details>) com seta indicativa, badge contextual e modulos/aulas.
 */
function renderizarTemaAcordeao(tema, item, expandedThemeIds) {
  const rotulos = obterRotulosTipo(item.tipo);
  const modulos = Array.isArray(tema.modulos) ? tema.modulos : [];
  const concluidos = modulos.filter((m) => Boolean(m.concluido)).length;
  const aberto = expandedThemeIds.has(tema.id);

  const modulosHtml =
    modulos.length > 0
      ? `<ul class="module-list">
          ${modulos
            .map(
              (modulo) => `
                <li class="module-row ${modulo.concluido ? "module-done" : ""}">
                  <label class="module-check">
                    <input
                      type="checkbox"
                      data-action="toggle-module"
                      data-tema-id="${escapeHtml(tema.id)}"
                      data-modulo-id="${escapeHtml(modulo.id)}"
                      ${modulo.concluido ? "checked" : ""}
                    >
                    <span>${escapeHtml(modulo.titulo)}</span>
                  </label>
                  <div class="row-actions">
                    <button
                      type="button"
                      class="btn-icon"
                      title="${escapeHtml(rotulos.editarUnidade)}"
                      data-action="edit-module"
                      data-tema-id="${escapeHtml(tema.id)}"
                      data-modulo-id="${escapeHtml(modulo.id)}"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      class="btn-icon btn-icon-danger"
                      title="${escapeHtml(rotulos.excluirUnidade)}"
                      data-action="delete-module"
                      data-tema-id="${escapeHtml(tema.id)}"
                      data-modulo-id="${escapeHtml(modulo.id)}"
                    >
                      Excluir
                    </button>
                  </div>
                </li>
              `
            )
            .join("")}
        </ul>`
      : `<p class="text-muted text-sm empty-inline">${escapeHtml(rotulos.nenhumaUnidadeCadastrada)}</p>`;

  return `
    <details
      class="theme-accordion ${tema.concluido ? "theme-done" : ""}"
      data-tema-id="${escapeHtml(tema.id)}"
      ${aberto ? "open" : ""}
    >
      <summary class="theme-summary">
        <div class="theme-summary-left">
          <span class="theme-chevron" aria-hidden="true"></span>
          <input
            type="checkbox"
            class="theme-checkbox"
            data-action="toggle-theme"
            data-tema-id="${escapeHtml(tema.id)}"
            ${tema.concluido ? "checked" : ""}
            aria-label="Marcar tema ${escapeHtml(tema.titulo)} como concluído"
          >
          <span class="theme-title">${escapeHtml(tema.titulo)}</span>
        </div>

        <div class="theme-summary-right">
          <span class="theme-toggle-hint" aria-hidden="true">
            <span class="hint-closed">${escapeHtml(rotulos.verUnidades)}</span>
            <span class="hint-open">Ocultar</span>
          </span>
          <span class="status-pill ${tema.concluido ? "status-done" : "status-active"}">
            ${tema.concluido ? "Concluído" : "Em andamento"}
          </span>
          <span class="text-muted text-sm">${concluidos}/${modulos.length} ${escapeHtml(rotulos.unidadePlural)}</span>
          <button
            type="button"
            class="btn-icon"
            data-action="edit-theme"
            data-tema-id="${escapeHtml(tema.id)}"
          >
            Editar
          </button>
          <button
            type="button"
            class="btn-icon btn-icon-danger"
            data-action="delete-theme"
            data-tema-id="${escapeHtml(tema.id)}"
          >
            Excluir
          </button>
        </div>
      </summary>

      <div class="theme-body">
        ${modulosHtml}

        <form class="inline-add-form" data-action="add-module" data-tema-id="${escapeHtml(tema.id)}">
          <input
            type="text"
            name="titulo"
            class="input-text"
            placeholder="${escapeHtml(rotulos.novaUnidade)}..."
            required
          >
          <button type="submit" class="btn btn-secondary btn-sm">
            + Adicionar
          </button>
        </form>
      </div>
    </details>
  `;
}

/**
 * Renderiza o bloco compacto do Cronometro de Estudos dentro da Tela de Detalhe.
 */
function renderizarBlocoCronometro(item, state) {
  const timerAtivo = obterResumoTimer();
  const modoSelecionado = state.timerDraftMode === "pomodoro" ? "pomodoro" : "livre";
  const presetSelecionado =
    state.timerDraftPreset === "50_10" ? "50_10" : "25_5";

  // Caso exista um cronometro ativo em OUTRO item
  if (timerAtivo && timerAtivo.itemId !== item.id) {
    return `
      <section class="card timer-card">
        <div class="timer-header">
          <div>
            <span class="stat-label">Cronômetro de Estudos</span>
            <p class="text-muted text-sm timer-other-msg">
              Há um cronômetro ativo em <strong>${escapeHtml(timerAtivo.nomeItem)}</strong>
              (<span data-timer-other-display>${escapeHtml(timerAtivo.tempoExibido)}</span>).
              Finalize ou descarte antes de iniciar outro.
            </p>
          </div>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-action="${timerAtivo.tipo === "idioma" ? "open-language" : "open-item"}"
            data-item-id="${escapeHtml(timerAtivo.itemId)}"
            data-language-id="${escapeHtml(timerAtivo.itemId)}"
          >
            Ir para ${escapeHtml(timerAtivo.nomeItem)}
          </button>
        </div>
      </section>
    `;
  }

  // Caso o cronometro esteja ativo NESTE item
  if (timerAtivo && timerAtivo.itemId === item.id) {
    const isPomodoro = timerAtivo.modo === "pomodoro";
    const isPausa = isPomodoro && timerAtivo.faseAtual === "pausa";
    const isRodando = timerAtivo.status === "running";
    const badgeFase = isPomodoro
      ? isPausa
        ? "Pomodoro · Pausa"
        : `Pomodoro (${POMODORO_PRESETS[timerAtivo.presetPomodoro]?.label || "25 / 5 min"}) · Foco`
      : "Modo Livre";

    return `
      <section class="card timer-card timer-card-active ${isPausa ? "timer-card-break" : ""}">
        <div class="timer-active-layout">
          <div class="timer-display-col">
            <div class="eyebrow-row">
              <span class="stat-label">Cronômetro de Estudos</span>
              <span class="badge ${isPausa ? "badge-warn" : ""}" data-timer-phase>
                ${escapeHtml(badgeFase)}
              </span>
              <span class="status-pill ${isRodando ? "status-active" : "status-done"}">
                ${isRodando ? "Em execução" : "Pausado"}
              </span>
            </div>

            <div class="timer-clock-row">
              <strong class="timer-clock" data-timer-display>${escapeHtml(timerAtivo.tempoExibido)}</strong>
              <span class="text-muted text-sm" data-timer-studied>
                Estudo efetivo: ${formatarMinutos(timerAtivo.minutosEfetivos)}
              </span>
            </div>
          </div>

          <div class="actions-inline timer-controls">
            ${
              isRodando
                ? `<button type="button" class="btn btn-timer-pause btn-sm" data-action="timer-pause">
                     Pausar
                   </button>`
                : `<button type="button" class="btn btn-timer-start btn-sm" data-action="timer-resume">
                     &#9654; Retomar
                   </button>`
            }
            ${
              isPausa
                ? `<button type="button" class="btn btn-secondary btn-sm" data-action="timer-skip-break">
                     Pular pausa
                   </button>`
                : ""
            }
            <button type="button" class="btn btn-primary btn-sm" data-action="timer-finish">
              Finalizar e Salvar
            </button>
            <button type="button" class="btn btn-danger-outline btn-sm" data-action="timer-discard">
              Descartar
            </button>
          </div>
        </div>
      </section>
    `;
  }

  // Estado pronto para iniciar (nenhum cronometro ativo)
  const tempoInicial =
    modoSelecionado === "pomodoro"
      ? presetSelecionado === "50_10"
        ? "50:00"
        : "25:00"
      : "00:00:00";

  return `
    <section class="card timer-card">
      <div class="timer-idle-layout">
        <div class="timer-setup-col">
          <span class="stat-label">Cronômetro de Estudos</span>
          <div class="timer-mode-row">
            <div class="timer-segmented" role="group" aria-label="Modo do cronômetro">
              <button
                type="button"
                class="timer-seg-btn ${modoSelecionado === "livre" ? "active" : ""}"
                data-action="timer-select-mode"
                data-mode="livre"
              >
                Modo Livre
              </button>
              <button
                type="button"
                class="timer-seg-btn ${modoSelecionado === "pomodoro" ? "active" : ""}"
                data-action="timer-select-mode"
                data-mode="pomodoro"
              >
                Pomodoro
              </button>
            </div>

            ${
              modoSelecionado === "pomodoro"
                ? `<div class="timer-segmented" role="group" aria-label="Ciclo Pomodoro">
                     <button
                       type="button"
                       class="timer-seg-btn ${presetSelecionado === "25_5" ? "active" : ""}"
                       data-action="timer-select-preset"
                       data-preset="25_5"
                     >
                       25 / 5 min
                     </button>
                     <button
                       type="button"
                       class="timer-seg-btn ${presetSelecionado === "50_10" ? "active" : ""}"
                       data-action="timer-select-preset"
                       data-preset="50_10"
                     >
                       50 / 10 min
                     </button>
                   </div>`
                : ""
            }
          </div>
        </div>

        <div class="timer-start-col">
          <strong class="timer-clock timer-clock-idle">${tempoInicial}</strong>
          <button
            type="button"
            class="btn btn-timer-start btn-sm"
            data-action="timer-start"
            data-item-id="${escapeHtml(item.id)}"
            data-tipo="${escapeHtml(item.tipo)}"
          >
            &#9654; Iniciar
          </button>
        </div>
      </div>
    </section>
  `;
}

/**
 * Renderiza o card compacto de Avaliacoes (EXCLUSIVO de disciplinas da Faculdade),
 * posicionado lado a lado com o Notebook Gemini no grid de 2 colunas.
 */
function renderizarCardAvaliacoesDisciplina(item) {
  if (item.tipo !== "faculdade") return "";

  const avaliacoes = ordenarAvaliacoes(item.avaliacoes);

  const listaHtml =
    avaliacoes.length > 0
      ? `<ul class="exam-list">
          ${avaliacoes
            .map(
              (av) => `
                <li class="exam-row exam-row-compact">
                  <div class="exam-info">
                    <span class="exam-date-pill">${escapeHtml(formatarDataDiaMes(av.data))}</span>
                    <span class="exam-type-badge exam-type-${escapeHtml(av.tipo.toLowerCase())}">
                      ${escapeHtml(av.tipo)}
                    </span>
                  </div>
                  <div class="row-actions">
                    <button
                      type="button"
                      class="btn-icon"
                      data-action="open-edit-exam"
                      data-item-id="${escapeHtml(item.id)}"
                      data-exam-id="${escapeHtml(av.id)}"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      class="btn-icon btn-icon-danger"
                      data-action="delete-exam"
                      data-item-id="${escapeHtml(item.id)}"
                      data-exam-id="${escapeHtml(av.id)}"
                    >
                      Excluir
                    </button>
                  </div>
                </li>
              `
            )
            .join("")}
        </ul>`
      : `<p class="text-muted text-sm empty-inline">Nenhuma avaliação cadastrada.</p>`;

  return `
    <div class="detail-extra-box">
      <div class="detail-extra-header">
        <span class="stat-label">Avaliações (${avaliacoes.length})</span>
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          data-action="open-add-exam"
          data-item-id="${escapeHtml(item.id)}"
        >
          + Nova Avaliação
        </button>
      </div>
      ${listaHtml}
    </div>
  `;
}

/**
 * Renderiza a tela de detalhe completa de uma disciplina ou curso.
 */
export function renderizarDetalhe(container, state) {
  const { studyItems, studyLogs, semesters, preferences, selectedItemId, expandedThemeIds } = state;
  const item = studyItems.find((i) => i.id === selectedItemId);

  if (!item) {
    container.innerHTML = `
      <section class="card empty-state">
        <h2>Item não encontrado</h2>
        <p class="text-muted">O item selecionado não existe ou foi removido.</p>
        <button type="button" class="btn btn-primary" data-action="back-to-dashboard">
          Voltar ao Painel
        </button>
      </section>
    `;
    return;
  }

  const rotulos = obterRotulosTipo(item.tipo);
  const progresso = calcularProgressoItem(item);
  const totalMinutos = somarMinutosPorItem(studyLogs, item.id);
  const finalizado = item.status === "finalizado";
  const resumoCronograma = formatarResumoCronograma(item.cronograma);
  const anoConclusao =
    item.tipo === "curso" && finalizado && item.anoConclusao
      ? Number(item.anoConclusao)
      : null;
  const notebookUrl =
    typeof item.notebookUrl === "string" && item.notebookUrl.trim()
      ? item.notebookUrl.trim()
      : null;
  const instituicao =
    item.tipo === "curso" && typeof item.instituicao === "string" && item.instituicao.trim()
      ? item.instituicao.trim()
      : null;
  const cargaHorariaOficial =
    item.tipo === "curso" &&
    typeof item.cargaHorariaOficial === "string" &&
    item.cargaHorariaOficial.trim()
      ? item.cargaHorariaOficial.trim()
      : null;
  const linkCertificado =
    item.tipo === "curso" &&
    typeof item.linkCertificado === "string" &&
    item.linkCertificado.trim()
      ? item.linkCertificado.trim()
      : null;

  const semestreDoItem =
    item.tipo === "faculdade"
      ? semesters.find((s) => s.id === item.semesterId) || null
      : null;
  const arquivado =
    item.tipo === "faculdade" &&
    semestreDoItem &&
    semestreDoItem.id !== preferences.activeSemesterId;

  const temas = Array.isArray(item.temas) ? item.temas : [];
  const logsDoItem = ordenarLogsMaisRecentes(
    studyLogs.filter((log) => log.itemId === item.id)
  );

  const statusTexto = finalizado
    ? anoConclusao
      ? `${rotulos.finalizadoLabel} · ${anoConclusao}`
      : rotulos.finalizadoLabel
    : "Em andamento";

  const temasHtml =
    temas.length > 0
      ? `<div class="accordion-list">
          ${temas.map((tema) => renderizarTemaAcordeao(tema, item, expandedThemeIds)).join("")}
        </div>`
      : `<p class="text-muted empty-inline">Nenhum tema cadastrado. Crie o primeiro tema acima.</p>`;

  const logsHtml =
    logsDoItem.length > 0
      ? `<ul class="log-list">
          ${logsDoItem
            .map(
              (log) => `
                <li class="log-row">
                  <div class="log-info">
                    <strong>${formatarDataBR(log.data)}</strong>
                    <span class="hours-pill">${formatarMinutos(log.duracaoMinutos)}</span>
                  </div>
                  <button
                    type="button"
                    class="btn-icon btn-icon-danger"
                    data-action="delete-log"
                    data-log-id="${escapeHtml(log.id)}"
                  >
                    Excluir
                  </button>
                </li>
              `
            )
            .join("")}
        </ul>`
      : `<p class="text-muted empty-inline">Nenhum bloco de horas registrado para ${escapeHtml(rotulos.esteItem)} ainda.</p>`;

  const progressoConcluido = finalizado || progresso.percentual >= 100;

  container.innerHTML = `
    <div class="detail-nav">
      <button type="button" class="btn btn-secondary btn-sm" data-action="back-to-dashboard">
        &larr; Voltar
      </button>
    </div>

    <section class="card detail-header">
      <div class="panel-header-top">
        <div>
          <div class="eyebrow-row">
            <span class="badge">${escapeHtml(rotulos.substantivoCompleto)}</span>
            ${
              semestreDoItem
                ? `<span class="badge badge-neutral">Semestre ${escapeHtml(semestreDoItem.nome)}</span>`
                : ""
            }
            ${arquivado ? `<span class="badge badge-warn">Arquivado</span>` : ""}
            <span class="status-pill ${finalizado ? "status-done" : "status-active"}">
              ${escapeHtml(statusTexto)}
            </span>
          </div>
          <h1 class="page-title">${escapeHtml(item.titulo)}</h1>
        </div>

        <div class="actions-inline">
          <button
            type="button"
            class="btn btn-primary"
            data-action="open-log-hours"
            data-tipo="${escapeHtml(item.tipo)}"
            data-item-id="${escapeHtml(item.id)}"
          >
            + Registrar Horas
          </button>
          <button
            type="button"
            class="btn btn-secondary"
            data-action="toggle-item-status"
            data-item-id="${escapeHtml(item.id)}"
          >
            ${finalizado ? escapeHtml(rotulos.reabrirLabel) : escapeHtml(rotulos.marcarFinalizado)}
          </button>

          <div class="dropdown-wrap">
            <button
              type="button"
              class="btn btn-secondary btn-more-options"
              data-action="toggle-detail-menu"
              aria-haspopup="menu"
              aria-expanded="false"
              aria-label="Mais opções"
              title="Mais opções"
            >
              ${ICONE_TRES_PONTOS}
            </button>
            <div class="dropdown-menu" data-detail-menu role="menu" hidden>
              <button
                type="button"
                class="dropdown-item"
                role="menuitem"
                data-action="${item.tipo === "curso" ? "edit-course" : "rename-item"}"
                data-item-id="${escapeHtml(item.id)}"
              >
                ${item.tipo === "curso" ? "Editar Curso" : "Renomear"}
              </button>
              <button
                type="button"
                class="dropdown-item dropdown-item-danger"
                role="menuitem"
                data-action="delete-item"
                data-item-id="${escapeHtml(item.id)}"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="detail-metrics">
        <div class="detail-progress ${progressoConcluido ? "detail-progress-done" : ""}">
          <div class="progress-meta">
            <span>Progresso Geral (${progresso.modulosConcluidos}/${progresso.totalModulos} ${escapeHtml(rotulos.unidadePlural)})</span>
            <strong>${progresso.percentual}%</strong>
          </div>
          <div class="progress-track progress-track-lg" aria-hidden="true">
            <div class="progress-fill" style="width: ${progresso.percentual}%"></div>
          </div>
        </div>

        <div class="stat-box detail-hours-box">
          <span class="stat-label">Total Estudado</span>
          <strong class="stat-value">${formatarMinutos(totalMinutos)}</strong>
        </div>

        <div class="stat-box detail-schedule-box">
          <span class="stat-label">Cronograma Diário</span>
          <strong class="schedule-value">
            ${resumoCronograma ? escapeHtml(resumoCronograma) : "Não definido"}
          </strong>
          <div class="schedule-box-actions">
            <button
              type="button"
              class="btn btn-secondary btn-sm"
              data-action="open-edit-schedule"
              data-item-id="${escapeHtml(item.id)}"
            >
              Editar Cronograma
            </button>
            ${
              item.tipo === "faculdade"
                ? `<button
                     type="button"
                     class="btn btn-ai-cyan btn-sm"
                     data-action="open-ai-schedule"
                     data-item-id="${escapeHtml(item.id)}"
                   >
                     Sugerir Cronograma com IA
                   </button>`
                : ""
            }
          </div>
        </div>
      </div>

      <div class="detail-extras-grid">
        <div class="detail-extra-box">
          <div class="detail-extra-header">
            <span class="stat-label notebook-label-row">
              ${ICONE_NOTEBOOK_GEMINI}
              <span>Notebook Gemini</span>
            </span>
            ${
              notebookUrl
                ? `<div class="row-actions">
                     <button
                       type="button"
                       class="btn-icon"
                       data-action="edit-notebook"
                       data-item-id="${escapeHtml(item.id)}"
                     >
                       Editar
                     </button>
                     <button
                       type="button"
                       class="btn-icon btn-icon-danger"
                       data-action="remove-notebook"
                       data-item-id="${escapeHtml(item.id)}"
                     >
                       Remover
                     </button>
                   </div>`
                : ""
            }
          </div>

          <div class="detail-extra-content">
            ${
              notebookUrl
                ? `<a
                     href="${escapeHtml(notebookUrl)}"
                     target="_blank"
                     rel="noopener noreferrer"
                     class="btn btn-secondary btn-sm external-link-btn"
                   >
                     ${ICONE_NOTEBOOK_GEMINI}
                     <span>Abrir Notebook Gemini &#8599;</span>
                   </a>`
                : `<span class="text-muted text-sm">Nenhum link salvo</span>
                   <button
                     type="button"
                     class="btn btn-secondary btn-sm"
                     data-action="edit-notebook"
                     data-item-id="${escapeHtml(item.id)}"
                   >
                     + Adicionar link
                   </button>`
            }
          </div>
        </div>

        ${
          item.tipo === "curso"
            ? `<div class="detail-extra-box">
                 <div class="detail-extra-header">
                   <span class="stat-label">Informações do Curso</span>
                   <button
                     type="button"
                     class="btn-icon"
                     data-action="edit-course"
                     data-item-id="${escapeHtml(item.id)}"
                   >
                     Editar
                   </button>
                 </div>
                 <div class="course-meta-list">
                   <div class="course-meta-item">
                     <span class="text-muted text-sm">Instituição / Plataforma</span>
                     <strong>${instituicao ? escapeHtml(instituicao) : "Não informada"}</strong>
                   </div>
                   <div class="course-meta-item">
                     <span class="text-muted text-sm">Carga horária oficial</span>
                     <strong>${cargaHorariaOficial ? escapeHtml(cargaHorariaOficial) : "Não informada"}</strong>
                   </div>
                   <div class="course-meta-item">
                     <span class="text-muted text-sm">Certificado</span>
                     ${
                       linkCertificado
                         ? `<a
                              href="${escapeHtml(linkCertificado)}"
                              target="_blank"
                              rel="noopener noreferrer"
                              class="btn-link"
                            >
                              Abrir certificado &#8599;
                            </a>`
                         : `<span class="text-muted text-sm">Não informado</span>`
                     }
                   </div>
                 </div>
               </div>`
            : renderizarCardAvaliacoesDisciplina(item)
        }
      </div>
    </section>

    ${renderizarBlocoCronometro(item, state)}

    <section class="card detail-section">
      <div class="section-header-row">
        <div>
          <h2 class="section-title">Temas e ${escapeHtml(rotulos.unidadePluralMaiuscula)}</h2>
          <p class="text-muted text-sm">
            ${escapeHtml(rotulos.marcarTodasUnidades)} conclui o tema automaticamente. Desmarcar ou adicionar um novo item reabre o tema e ${escapeHtml(rotulos.artigo)} ${escapeHtml(rotulos.substantivoMinusculo)} se estiver concluíd${escapeHtml(rotulos.artigo)}.
          </p>
        </div>
        <button
          type="button"
          class="btn btn-ai-purple btn-sm"
          data-action="open-import-ai"
          data-item-id="${escapeHtml(item.id)}"
        >
          Importar Plano com IA
        </button>
      </div>

      <form class="inline-add-form add-theme-form" data-action="add-theme">
        <input
          type="text"
          name="titulo"
          class="input-text"
          placeholder="Adicionar novo tema (ex.: Unidade 1 - Fundamentos)..."
          required
        >
        <button type="submit" class="btn btn-primary">
          + Novo Tema
        </button>
      </form>

      ${temasHtml}
    </section>

    <section class="card detail-section">
      <div class="section-header-row">
        <h2 class="section-title">Histórico de Horas (${logsDoItem.length})</h2>
      </div>
      ${logsHtml}
    </section>
  `;
}

/**
 * Renderiza um nivel de idioma em acordeao (<details>) com checklist de metas e dados de certificado.
 */
function renderizarNivelIdiomaAcordeao(nivel, idioma, expandedLevelIds) {
  const metas = Array.isArray(nivel.metas) ? nivel.metas : [];
  const metasConcluidas = metas.filter((m) => m.concluido).length;
  const aberto = expandedLevelIds.has(nivel.id);

  const badgeCert = nivel.tipoCertificado
    ? `<span class="cert-type-badge ${
        nivel.tipoCertificado.toLowerCase() === "proficiency"
          ? "cert-type-proficiency"
          : "cert-type-completion"
      }">${escapeHtml(nivel.tipoCertificado)}</span>`
    : "";

  const indicadorProgresso =
    metas.length > 0
      ? `<span class="text-muted text-sm">${metasConcluidas}/${metas.length} metas</span>`
      : "";

  const metasHtml =
    metas.length > 0
      ? `<ul class="module-list">
          ${metas
            .map(
              (meta) => `
                <li class="module-row ${meta.concluido ? "module-done" : ""}">
                  <label class="module-check">
                    <input
                      type="checkbox"
                      data-action="toggle-level-goal"
                      data-level-id="${escapeHtml(nivel.id)}"
                      data-goal-id="${escapeHtml(meta.id)}"
                      ${meta.concluido ? "checked" : ""}
                    >
                    <span>${escapeHtml(meta.titulo)}</span>
                  </label>
                  <div class="row-actions">
                    <button
                      type="button"
                      class="btn-icon"
                      data-action="edit-level-goal"
                      data-level-id="${escapeHtml(nivel.id)}"
                      data-goal-id="${escapeHtml(meta.id)}"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      class="btn-icon btn-icon-danger"
                      data-action="delete-level-goal"
                      data-level-id="${escapeHtml(nivel.id)}"
                      data-goal-id="${escapeHtml(meta.id)}"
                    >
                      Excluir
                    </button>
                  </div>
                </li>
              `
            )
            .join("")}
        </ul>`
      : `<p class="text-muted text-sm empty-inline">Nenhuma meta interna cadastrada. Você pode marcar o nível acima diretamente ou adicionar metas abaixo.</p>`;

  return `
    <details
      class="theme-accordion ${nivel.concluido ? "theme-done" : ""}"
      data-level-id="${escapeHtml(nivel.id)}"
      ${aberto ? "open" : ""}
    >
      <summary class="theme-summary">
        <div class="theme-summary-left">
          <span class="theme-chevron" aria-hidden="true"></span>
          <input
            type="checkbox"
            class="theme-checkbox"
            data-action="toggle-level"
            data-level-id="${escapeHtml(nivel.id)}"
            ${nivel.concluido ? "checked" : ""}
            aria-label="Marcar ${escapeHtml(nivel.titulo)} como concluído"
          >
          <span class="theme-title">${escapeHtml(nivel.titulo)}</span>
          ${badgeCert}
        </div>

        <div class="theme-summary-right">
          <span class="theme-toggle-hint" aria-hidden="true">
            <span class="hint-closed">Ver detalhes</span>
            <span class="hint-open">Ocultar</span>
          </span>
          <span class="status-pill ${nivel.concluido ? "status-done" : "status-active"}">
            ${nivel.concluido ? "Concluído" : "Em andamento"}
          </span>
          ${indicadorProgresso}
          <button
            type="button"
            class="btn-icon"
            data-action="open-edit-level"
            data-level-id="${escapeHtml(nivel.id)}"
          >
            Editar
          </button>
          <button
            type="button"
            class="btn-icon btn-icon-danger"
            data-action="delete-level"
            data-level-id="${escapeHtml(nivel.id)}"
          >
            Excluir
          </button>
        </div>
      </summary>

      <div class="theme-body">
        ${metasHtml}

        <form class="inline-add-form" data-action="add-level-goal" data-level-id="${escapeHtml(nivel.id)}">
          <input
            type="text"
            name="titulo"
            class="input-text"
            placeholder="Nova meta (ex.: Lições, Aulas ao vivo, Prática, Prova de nível)..."
            required
          >
          <button type="submit" class="btn btn-secondary btn-sm">
            + Adicionar
          </button>
        </form>

        <div class="level-cert-box">
          <div class="level-cert-info">
            <div class="course-meta-item">
              <span class="text-muted text-sm">Data de conclusão</span>
              <strong>${nivel.dataConclusao ? escapeHtml(formatarDataBR(nivel.dataConclusao)) : "Não informada"}</strong>
            </div>
            <div class="course-meta-item">
              <span class="text-muted text-sm">Certificado</span>
              ${
                nivel.linkCertificado
                  ? `<a
                       href="${escapeHtml(nivel.linkCertificado)}"
                       target="_blank"
                       rel="noopener noreferrer"
                       class="btn-link"
                     >
                       Abrir certificado &#8599;
                     </a>`
                  : `<span class="text-muted text-sm">Não informado</span>`
              }
            </div>
          </div>
          <button
            type="button"
            class="btn btn-secondary btn-sm"
            data-action="open-edit-level"
            data-level-id="${escapeHtml(nivel.id)}"
          >
            Editar certificado / data
          </button>
        </div>
      </div>
    </details>
  `;
}

/**
 * Renderiza a tela de detalhe completa de um Idioma (niveis em acordeao, Notebook Gemini e Cronometro).
 */
export function renderizarDetalheIdioma(container, state) {
  const { languages = [], studyLogs, selectedLanguageId, expandedLevelIds } = state;
  const idioma = languages.find((l) => l.id === selectedLanguageId);

  if (!idioma) {
    container.innerHTML = `
      <section class="card empty-state">
        <h2>Idioma não encontrado</h2>
        <p class="text-muted">O idioma selecionado não existe ou foi removido.</p>
        <button type="button" class="btn btn-primary" data-action="back-to-dashboard">
          Voltar aos Idiomas
        </button>
      </section>
    `;
    return;
  }

  const niveis = ordenarNiveisIdioma(idioma.niveis);
  const progresso = calcularProgressoIdioma(idioma);
  const totalMinutos = somarMinutosPorItem(studyLogs, idioma.id);
  const concluido = progresso.totalNiveis > 0 && progresso.percentual >= 100;
  const notebookUrl =
    typeof idioma.notebookUrl === "string" && idioma.notebookUrl.trim()
      ? idioma.notebookUrl.trim()
      : null;

  const logsDoIdioma = ordenarLogsMaisRecentes(
    studyLogs.filter((log) => log.itemId === idioma.id)
  );

  const niveisHtml =
    niveis.length > 0
      ? `<div class="accordion-list">
          ${niveis
            .map((nivel) => renderizarNivelIdiomaAcordeao(nivel, idioma, expandedLevelIds))
            .join("")}
        </div>`
      : `<p class="text-muted text-sm empty-inline">Nenhum nível cadastrado ainda. Clique em "+ Novo Nível" acima para começar.</p>`;

  const logsHtml =
    logsDoIdioma.length > 0
      ? `<ul class="log-list">
          ${logsDoIdioma
            .map(
              (log) => `
                <li class="log-row">
                  <div class="log-info">
                    <strong>${formatarDataBR(log.data)}</strong>
                    <span class="hours-pill">${formatarMinutos(log.duracaoMinutos)}</span>
                  </div>
                  <button
                    type="button"
                    class="btn-icon btn-icon-danger"
                    data-action="delete-log"
                    data-log-id="${escapeHtml(log.id)}"
                  >
                    Excluir
                  </button>
                </li>
              `
            )
            .join("")}
        </ul>`
      : `<p class="text-muted empty-inline">Nenhum bloco de horas registrado para este idioma ainda.</p>`;

  // Adaptador para reutilizar o mesmo componente visual do Cronometro de Estudos
  const itemParaTimer = {
    id: idioma.id,
    tipo: "idioma",
    titulo: idioma.nome
  };

  container.innerHTML = `
    <div class="detail-nav">
      <button type="button" class="btn btn-secondary btn-sm" data-action="back-to-dashboard">
        &larr; Voltar
      </button>
    </div>

    <section class="card detail-header">
      <div class="panel-header-top">
        <div>
          <div class="eyebrow-row">
            <span class="badge badge-language-tag">Idioma</span>
            ${
              idioma.plataforma
                ? `<span class="badge badge-neutral">${escapeHtml(idioma.plataforma)}</span>`
                : ""
            }
            <span class="status-pill ${concluido ? "status-done" : "status-active"}">
              ${concluido ? "Concluído" : "Em andamento"}
            </span>
          </div>
          <h1 class="page-title">${escapeHtml(idioma.nome)}</h1>
        </div>

        <div class="actions-inline">
          <button
            type="button"
            class="btn btn-primary"
            data-action="open-log-hours"
            data-tipo="idioma"
            data-item-id="${escapeHtml(idioma.id)}"
          >
            + Registrar Horas
          </button>

          <div class="dropdown-wrap">
            <button
              type="button"
              class="btn btn-secondary btn-more-options"
              data-action="toggle-detail-menu"
              aria-haspopup="menu"
              aria-expanded="false"
              aria-label="Mais opções"
              title="Mais opções"
            >
              ${ICONE_TRES_PONTOS}
            </button>
            <div class="dropdown-menu" data-detail-menu role="menu" hidden>
              <button
                type="button"
                class="dropdown-item"
                role="menuitem"
                data-action="edit-language"
                data-language-id="${escapeHtml(idioma.id)}"
              >
                Editar Idioma
              </button>
              <button
                type="button"
                class="dropdown-item dropdown-item-danger"
                role="menuitem"
                data-action="delete-language"
                data-language-id="${escapeHtml(idioma.id)}"
              >
                Excluir
              </button>
            </div>
          </div>
        </div>
      </div>

      <div class="detail-metrics">
        <div class="detail-progress ${concluido ? "detail-progress-done" : ""}">
          <div class="progress-meta">
            <span>Progresso Geral (${progresso.niveisConcluidos}/${progresso.totalNiveis} níveis concluídos)</span>
            <strong>${progresso.percentual}%</strong>
          </div>
          <div class="progress-track progress-track-lg" aria-hidden="true">
            <div class="progress-fill" style="width: ${progresso.percentual}%"></div>
          </div>
        </div>

        <div class="stat-box detail-hours-box">
          <span class="stat-label">Total Estudado</span>
          <strong class="stat-value">${formatarMinutos(totalMinutos)}</strong>
        </div>
      </div>

      <div class="detail-extras-grid detail-extras-single">
        <div class="detail-extra-box">
          <div class="detail-extra-header">
            <span class="stat-label notebook-label-row">
              ${ICONE_NOTEBOOK_GEMINI}
              <span>Notebook Gemini</span>
            </span>
            ${
              notebookUrl
                ? `<div class="row-actions">
                     <button
                       type="button"
                       class="btn-icon"
                       data-action="edit-language-notebook"
                       data-language-id="${escapeHtml(idioma.id)}"
                     >
                       Editar
                     </button>
                     <button
                       type="button"
                       class="btn-icon btn-icon-danger"
                       data-action="remove-language-notebook"
                       data-language-id="${escapeHtml(idioma.id)}"
                     >
                       Remover
                     </button>
                   </div>`
                : ""
            }
          </div>

          <div class="detail-extra-content">
            ${
              notebookUrl
                ? `<a
                     href="${escapeHtml(notebookUrl)}"
                     target="_blank"
                     rel="noopener noreferrer"
                     class="btn btn-secondary btn-sm external-link-btn"
                   >
                     ${ICONE_NOTEBOOK_GEMINI}
                     <span>Abrir Notebook Gemini &#8599;</span>
                   </a>`
                : `<span class="text-muted text-sm">Nenhum link salvo</span>
                   <button
                     type="button"
                     class="btn btn-secondary btn-sm"
                     data-action="edit-language-notebook"
                     data-language-id="${escapeHtml(idioma.id)}"
                   >
                     + Adicionar link
                   </button>`
            }
          </div>
        </div>
      </div>
    </section>

    ${renderizarBlocoCronometro(itemParaTimer, state)}

    <section class="card detail-section">
      <div class="section-header-row">
        <div>
          <h2 class="section-title">Níveis (${niveis.length})</h2>
          <p class="text-muted text-sm">
            Expanda cada nível para gerenciar metas internas, link do certificado e data de conclusão.
          </p>
        </div>
        <button
          type="button"
          class="btn btn-primary btn-sm"
          data-action="open-add-level"
          data-language-id="${escapeHtml(idioma.id)}"
        >
          + Novo Nível
        </button>
      </div>

      ${niveisHtml}
    </section>

    <section class="card detail-section">
      <div class="section-header-row">
        <h2 class="section-title">Histórico de Horas (${logsDoIdioma.length})</h2>
      </div>
      ${logsHtml}
    </section>
  `;
}
