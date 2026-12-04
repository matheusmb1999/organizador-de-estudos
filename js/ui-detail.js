// Renderizacao da Tela de Detalhe de uma Disciplina ou Curso
import {
  calcularProgressoItem,
  escapeHtml,
  formatarDataBR,
  formatarMinutos,
  formatarResumoCronograma,
  obterRotulosTipo,
  ordenarLogsMaisRecentes,
  somarMinutosPorItem
} from "./logic.js";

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
            class="btn btn-ai"
            data-action="open-import-ai"
            data-item-id="${escapeHtml(item.id)}"
          >
            Importar Plano com IA
          </button>
          <button
            type="button"
            class="btn btn-secondary"
            data-action="open-edit-schedule"
            data-item-id="${escapeHtml(item.id)}"
          >
            Editar Cronograma
          </button>
          <button
            type="button"
            class="btn btn-secondary"
            data-action="toggle-item-status"
            data-item-id="${escapeHtml(item.id)}"
          >
            ${finalizado ? escapeHtml(rotulos.reabrirLabel) : escapeHtml(rotulos.marcarFinalizado)}
          </button>
          <button
            type="button"
            class="btn btn-secondary"
            data-action="${item.tipo === "curso" ? "edit-course" : "rename-item"}"
            data-item-id="${escapeHtml(item.id)}"
          >
            ${item.tipo === "curso" ? "Editar Curso" : "Renomear"}
          </button>
          <button
            type="button"
            class="btn btn-danger-outline"
            data-action="delete-item"
            data-item-id="${escapeHtml(item.id)}"
          >
            Excluir
          </button>
        </div>
      </div>

      <div class="detail-metrics">
        <div class="detail-progress">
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
          <button
            type="button"
            class="btn-link"
            data-action="open-edit-schedule"
            data-item-id="${escapeHtml(item.id)}"
          >
            ${resumoCronograma ? "Alterar meta e dias" : "Definir meta e dias"}
          </button>
        </div>
      </div>

      <div class="detail-extras-grid">
        <div class="detail-extra-box">
          <div class="detail-extra-header">
            <span class="stat-label">Notebook Gemini</span>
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
                     Abrir Notebook Gemini &#8599;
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
            : ""
        }
      </div>
    </section>

    <section class="card detail-section">
      <div class="section-header-row">
        <div>
          <h2 class="section-title">Temas e ${escapeHtml(rotulos.unidadePluralMaiuscula)}</h2>
          <p class="text-muted text-sm">
            ${escapeHtml(rotulos.marcarTodasUnidades)} conclui o tema automaticamente. Desmarcar ou adicionar um novo item reabre o tema e ${escapeHtml(rotulos.artigo)} ${escapeHtml(rotulos.substantivoMinusculo)} se estiver concluíd${escapeHtml(rotulos.artigo)}.
          </p>
        </div>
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
