// Renderizacao da Tela de Detalhe de uma Disciplina ou Curso
import {
  calcularProgressoItem,
  escapeHtml,
  formatarDataBR,
  formatarMinutos,
  formatarResumoCronograma,
  ordenarLogsMaisRecentes,
  somarMinutosPorItem
} from "./logic.js";

/**
 * Renderiza um tema em acordeao (<details>) com seus modulos/aulas e formulario inline.
 */
function renderizarTemaAcordeao(tema, item, expandedThemeIds) {
  const modulos = Array.isArray(tema.modulos) ? tema.modulos : [];
  const concluidos = modulos.filter((m) => Boolean(m.concluido)).length;
  const aberto = expandedThemeIds.has(tema.id);
  const labelUnidade = item.tipo === "curso" ? "aula" : "modulo";
  const labelUnidadePlural = item.tipo === "curso" ? "aulas" : "modulos";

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
                      title="Editar ${labelUnidade}"
                      data-action="edit-module"
                      data-tema-id="${escapeHtml(tema.id)}"
                      data-modulo-id="${escapeHtml(modulo.id)}"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      class="btn-icon btn-icon-danger"
                      title="Excluir ${labelUnidade}"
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
      : `<p class="text-muted text-sm empty-inline">Nenhum(a) ${labelUnidade} neste tema ainda.</p>`;

  return `
    <details
      class="theme-accordion ${tema.concluido ? "theme-done" : ""}"
      data-tema-id="${escapeHtml(tema.id)}"
      ${aberto ? "open" : ""}
    >
      <summary class="theme-summary">
        <div class="theme-summary-left">
          <input
            type="checkbox"
            class="theme-checkbox"
            data-action="toggle-theme"
            data-tema-id="${escapeHtml(tema.id)}"
            ${tema.concluido ? "checked" : ""}
            aria-label="Marcar tema ${escapeHtml(tema.titulo)} como concluido"
          >
          <span class="theme-title">${escapeHtml(tema.titulo)}</span>
        </div>

        <div class="theme-summary-right">
          <span class="status-pill ${tema.concluido ? "status-done" : "status-active"}">
            ${tema.concluido ? "Concluido" : "Em andamento"}
          </span>
          <span class="text-muted text-sm">${concluidos}/${modulos.length} ${labelUnidadePlural}</span>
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
            placeholder="Novo(a) ${labelUnidade}..."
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
        <h2>Item nao encontrado</h2>
        <p class="text-muted">O item selecionado nao existe ou foi removido.</p>
        <button type="button" class="btn btn-primary" data-action="back-to-dashboard">
          Voltar ao Painel
        </button>
      </section>
    `;
    return;
  }

  const progresso = calcularProgressoItem(item);
  const totalMinutos = somarMinutosPorItem(studyLogs, item.id);
  const finalizado = item.status === "finalizado";
  const labelTipo = item.tipo === "curso" ? "Curso Complementar" : "Disciplina";
  const labelUnidadePlural = item.tipo === "curso" ? "aulas" : "modulos";
  const resumoCronograma = formatarResumoCronograma(item.cronograma);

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
      : `<p class="text-muted empty-inline">Nenhum bloco de horas registrado para este item ainda.</p>`;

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
            <span class="badge">${labelTipo}</span>
            ${
              semestreDoItem
                ? `<span class="badge badge-neutral">Semestre ${escapeHtml(semestreDoItem.nome)}</span>`
                : ""
            }
            ${arquivado ? `<span class="badge badge-warn">Arquivado</span>` : ""}
            <span class="status-pill ${finalizado ? "status-done" : "status-active"}">
              ${finalizado ? "Finalizado" : "Em andamento"}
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
            ${finalizado ? "Reabrir" : "Marcar como Finalizado"}
          </button>
          <button
            type="button"
            class="btn btn-secondary"
            data-action="rename-item"
            data-item-id="${escapeHtml(item.id)}"
          >
            Renomear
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
            <span>Progresso Geral (${progresso.modulosConcluidos}/${progresso.totalModulos} ${labelUnidadePlural})</span>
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
          <span class="stat-label">Cronograma Diario</span>
          <strong class="schedule-value">
            ${resumoCronograma ? escapeHtml(resumoCronograma) : "Nao definido"}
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
    </section>

    <section class="card detail-section">
      <div class="section-header-row">
        <div>
          <h2 class="section-title">Temas e ${item.tipo === "curso" ? "Aulas" : "Modulos"}</h2>
          <p class="text-muted text-sm">
            Marcar todos os ${labelUnidadePlural} conclui o tema automaticamente. Desmarcar ou adicionar um novo item reabre o tema e a disciplina/curso se estiver finalizado.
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
        <h2 class="section-title">Historico de Horas (${logsDoItem.length})</h2>
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          data-action="open-log-hours"
          data-tipo="${escapeHtml(item.tipo)}"
          data-item-id="${escapeHtml(item.id)}"
        >
          + Lançar Bloco
        </button>
      </div>
      ${logsHtml}
    </section>
  `;
}
