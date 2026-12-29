// Aba Estatisticas (estritamente SOMENTE LEITURA): calculos, cards, graficos Chart.js e historico mensal
import {
  cronogramaEstaDefinido,
  escapeHtml,
  formatarDataBR,
  formatarDataDiaMes,
  formatarMinutos,
  hojeISO,
  normalizarCronograma,
  obterAnoReferenciaCurso,
  ordenarLogsMaisRecentes
} from "./logic.js";

const MESES_CURTOS = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez"
];

const MESES_COMPLETOS = [
  "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
  "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
];

const MS_POR_DIA = 24 * 60 * 60 * 1000;

// Instancias ativas do Chart.js (destruidas antes de qualquer re-renderizacao)
let chartInstances = [];

/**
 * Destroi todas as instancias ativas de graficos Chart.js para evitar sobreposicao e vazamento.
 */
export function destruirGraficosStats() {
  for (const instance of chartInstances) {
    try {
      instance.destroy();
    } catch {
      // Ignora erro caso canvas ja tenha sido removido
    }
  }
  chartInstances = [];
}

// --- Helpers de datas (aritmetica UTC exata sobre strings YYYY-MM-DD) ---

function dataISOParaUTC(dataISO) {
  const [ano, mes, dia] = String(dataISO).split("-").map(Number);
  return Date.UTC(ano, mes - 1, dia);
}

function utcParaDataISO(msUTC) {
  const d = new Date(msUTC);
  const ano = d.getUTCFullYear();
  const mes = String(d.getUTCMonth() + 1).padStart(2, "0");
  const dia = String(d.getUTCDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

function deslocarDiasISO(dataISO, deltaDias) {
  return utcParaDataISO(dataISOParaUTC(dataISO) + deltaDias * MS_POR_DIA);
}

/**
 * Retorna a data ISO da segunda-feira correspondente a semana de dataISO (padrao Seg-Dom).
 */
function inicioSemanaISO(dataISO) {
  const ms = dataISOParaUTC(dataISO);
  const diaSemanaUTC = new Date(ms).getUTCDay(); // 0=Dom, 1=Seg ... 6=Sab
  const offsetParaSegunda = diaSemanaUTC === 0 ? -6 : 1 - diaSemanaUTC;
  return utcParaDataISO(ms + offsetParaSegunda * MS_POR_DIA);
}

function formatarIntervaloSemana(segundaISO) {
  const domingoISO = deslocarDiasISO(segundaISO, 6);
  const anoDomingo = domingoISO.slice(0, 4);
  return `${formatarDataDiaMes(segundaISO)} a ${formatarDataDiaMes(domingoISO)}/${anoDomingo}`;
}

function formatarRotuloMesCurto(mesChave) {
  const [ano, mes] = String(mesChave).split("-").map(Number);
  const nome = MESES_CURTOS[(mes || 1) - 1] || "";
  return `${nome}/${String(ano).slice(-2)}`;
}

function formatarRotuloMesCompleto(mesChave) {
  const [ano, mes] = String(mesChave).split("-").map(Number);
  const nome = MESES_COMPLETOS[(mes || 1) - 1] || mesChave;
  return `${nome} de ${ano}`;
}

export function mesAtualChave(referenciaISO = hojeISO()) {
  return referenciaISO.slice(0, 7);
}

function gerarUltimosMesesChaves(quantidade, referenciaISO = hojeISO()) {
  const [anoRef, mesRef] = referenciaISO.slice(0, 7).split("-").map(Number);
  const resultado = [];
  for (let i = quantidade - 1; i >= 0; i -= 1) {
    const data = new Date(Date.UTC(anoRef, mesRef - 1 - i, 1));
    const ano = data.getUTCFullYear();
    const mes = String(data.getUTCMonth() + 1).padStart(2, "0");
    resultado.push(`${ano}-${mes}`);
  }
  return resultado;
}

// --- Calculos de metricas ---

/**
 * Calcula streak atual e maior sequencia registrada de dias consecutivos com estudo.
 */
function calcularStreaks(logs, hoje = hojeISO()) {
  const datasUnicas = Array.from(
    new Set(
      logs
        .filter((l) => l && typeof l.data === "string" && Number(l.duracaoMinutos) > 0)
        .map((l) => l.data)
    )
  ).sort();

  if (datasUnicas.length === 0) {
    return { streakAtual: 0, maiorStreak: 0 };
  }

  // Maior sequencia historica
  let maiorStreak = 1;
  let sequenciaCorrente = 1;
  for (let i = 1; i < datasUnicas.length; i += 1) {
    const diffDias = Math.round(
      (dataISOParaUTC(datasUnicas[i]) - dataISOParaUTC(datasUnicas[i - 1])) / MS_POR_DIA
    );
    if (diffDias === 1) {
      sequenciaCorrente += 1;
      if (sequenciaCorrente > maiorStreak) maiorStreak = sequenciaCorrente;
    } else if (diffDias > 1) {
      sequenciaCorrente = 1;
    }
  }

  // Streak atual (conta a partir de hoje, ou de ontem se ainda nao registrou hoje)
  const setDatas = new Set(datasUnicas);
  let cursor = null;
  if (setDatas.has(hoje)) {
    cursor = hoje;
  } else {
    const ontem = deslocarDiasISO(hoje, -1);
    if (setDatas.has(ontem)) {
      cursor = ontem;
    }
  }

  let streakAtual = 0;
  while (cursor && setDatas.has(cursor)) {
    streakAtual += 1;
    cursor = deslocarDiasISO(cursor, -1);
  }

  return { streakAtual, maiorStreak };
}

/**
 * Calcula recorde semanal e recorde mensal de minutos estudados.
 */
function calcularRecordes(logs) {
  const porSemana = new Map();
  const porMes = new Map();

  for (const log of logs) {
    if (!log || typeof log.data !== "string") continue;
    const min = Math.max(0, Number(log.duracaoMinutos) || 0);
    if (min <= 0) continue;

    const chaveSemana = inicioSemanaISO(log.data);
    porSemana.set(chaveSemana, (porSemana.get(chaveSemana) || 0) + min);

    const chaveMes = log.data.slice(0, 7);
    porMes.set(chaveMes, (porMes.get(chaveMes) || 0) + min);
  }

  let recordeSemanal = { minutos: 0, chave: null, rotulo: "Sem registros" };
  for (const [chave, minutos] of porSemana.entries()) {
    if (minutos > recordeSemanal.minutos) {
      recordeSemanal = {
        minutos,
        chave,
        rotulo: formatarIntervaloSemana(chave)
      };
    }
  }

  let recordeMensal = { minutos: 0, chave: null, rotulo: "Sem registros" };
  for (const [chave, minutos] of porMes.entries()) {
    if (minutos > recordeMensal.minutos) {
      recordeMensal = {
        minutos,
        chave,
        rotulo: formatarRotuloMesCompleto(chave)
      };
    }
  }

  return { recordeSemanal, recordeMensal, porSemana, porMes };
}

/**
 * Extrai o ano de conclusao de um curso finalizado (priorizando anoConclusao com fallback seguro).
 */
function obterAnoConclusaoCursoSeguro(curso, logs) {
  const anoRef = obterAnoReferenciaCurso(curso);
  if (anoRef) return anoRef;

  const anosLogs = logs
    .filter((l) => l.itemId === curso.id && l.ano)
    .map((l) => Number(l.ano))
    .filter((a) => Number.isInteger(a) && a >= 1900 && a <= 2100);

  if (anosLogs.length > 0) {
    return Math.max(...anosLogs);
  }
  return null;
}

/**
 * Calcula metricas de cursos concluidos e anos disponiveis para o filtro do card.
 */
function calcularCursosConcluidos(studyItems, studyLogs, anoSelecionado) {
  const concluidos = studyItems.filter(
    (item) => item.tipo === "curso" && item.status === "finalizado"
  );

  const anosSet = new Set();
  const comAno = concluidos.map((curso) => {
    const ano = obterAnoConclusaoCursoSeguro(curso, studyLogs);
    if (ano) anosSet.add(ano);
    return { curso, ano };
  });

  const anosDisponiveis = Array.from(anosSet).sort((a, b) => b - a);
  const anoValido =
    anoSelecionado && anoSelecionado !== "todos" && anosDisponiveis.includes(Number(anoSelecionado))
      ? String(anoSelecionado)
      : "todos";

  const quantidadeFiltrada =
    anoValido === "todos"
      ? concluidos.length
      : comAno.filter((entry) => entry.ano === Number(anoValido)).length;

  return {
    totalGeral: concluidos.length,
    anosDisponiveis,
    anoSelecionado: anoValido,
    quantidadeFiltrada
  };
}

/**
 * Calcula a meta semanal ativa total (disciplinas de semestres ativos + cursos em andamento com meta)
 * e o total realizado na semana atual (Segunda a Domingo).
 */
function calcularMetaVsRealizadoSemana(state, hoje = hojeISO()) {
  const { studyItems, semesters, preferences, studyLogs } = state;

  const idsSemestresAtivos = new Set();
  if (preferences?.activeSemesterId) {
    idsSemestresAtivos.add(preferences.activeSemesterId);
  }
  for (const sem of semesters) {
    if (sem.status === "ativo") {
      idsSemestresAtivos.add(sem.id);
    }
  }

  let metaSemanalMinutos = 0;
  for (const item of studyItems) {
    if (item.status === "finalizado") continue;
    if (!cronogramaEstaDefinido(item.cronograma)) continue;

    if (item.tipo === "faculdade" && !idsSemestresAtivos.has(item.semesterId)) {
      continue;
    }

    const norm = normalizarCronograma(item.cronograma);
    metaSemanalMinutos += norm.minutosPorDia * norm.diasSemana.length;
  }

  const segundaAtual = inicioSemanaISO(hoje);
  const realizadoSemanaMinutos = studyLogs
    .filter((log) => typeof log.data === "string" && inicioSemanaISO(log.data) === segundaAtual)
    .reduce((soma, log) => soma + (Number(log.duracaoMinutos) || 0), 0);

  const percentual =
    metaSemanalMinutos > 0
      ? Math.round((realizadoSemanaMinutos / metaSemanalMinutos) * 100)
      : 0;

  return {
    metaSemanalMinutos,
    realizadoSemanaMinutos,
    percentual,
    rotuloSemana: formatarIntervaloSemana(segundaAtual)
  };
}

/**
 * Monta serie das ultimas 8 semanas ou ultimos 12 meses para o grafico de periodo.
 */
function construirSeriePeriodo(modo, porSemana, porMes, hoje = hojeISO()) {
  if (modo === "mensal") {
    const chaves = gerarUltimosMesesChaves(12, hoje);
    return {
      labels: chaves.map(formatarRotuloMesCurto),
      minutos: chaves.map((chave) => porMes.get(chave) || 0),
      titulo: "Horas estudadas por mês (últimos 12 meses)"
    };
  }

  const segundaAtual = inicioSemanaISO(hoje);
  const chavesSemanas = [];
  for (let i = 7; i >= 0; i -= 1) {
    chavesSemanas.push(deslocarDiasISO(segundaAtual, -7 * i));
  }

  return {
    labels: chavesSemanas.map((seg) => `Sem ${formatarDataDiaMes(seg)}`),
    minutos: chavesSemanas.map((seg) => porSemana.get(seg) || 0),
    titulo: "Horas estudadas por semana (últimas 8 semanas)"
  };
}

/**
 * Lista todos os meses disponiveis para o seletor do Historico Mensal (ultimos 12 meses + meses com logs).
 */
function listarMesesDisponiveisHistorico(logs, hoje = hojeISO()) {
  const meses = new Set(gerarUltimosMesesChaves(12, hoje));
  for (const log of logs) {
    if (log && typeof log.data === "string" && log.data.length >= 7) {
      meses.add(log.data.slice(0, 7));
    }
  }
  return Array.from(meses).sort((a, b) => b.localeCompare(a));
}

// --- Leitura de cores do tema atual para o Chart.js ---

function obterCoresTemaChart() {
  const styles = getComputedStyle(document.documentElement);
  const ler = (varName, fallback) => styles.getPropertyValue(varName).trim() || fallback;
  const isLight = document.documentElement.getAttribute("data-theme") === "light";

  return {
    text: ler("--color-text", isLight ? "#0f172a" : "#f1f5f9"),
    textMuted: ler("--color-text-muted", isLight ? "#64748b" : "#94a3b8"),
    grid: isLight ? "rgba(15, 23, 42, 0.08)" : "rgba(148, 163, 184, 0.14)",
    surface: ler("--color-surface", isLight ? "#ffffff" : "#111827"),
    border: ler("--color-border", isLight ? "#e2e8f0" : "#2b384e"),
    primary: ler("--color-primary", isLight ? "#2563eb" : "#3b82f6"),
    primaryBg: isLight ? "rgba(37, 99, 235, 0.78)" : "rgba(59, 130, 246, 0.82)",
    facultyDistBg: isLight ? "rgba(225, 29, 72, 0.82)" : "rgba(244, 63, 94, 0.86)",
    secondary: "#8b5cf6",
    secondaryBg: isLight ? "rgba(124, 58, 237, 0.78)" : "rgba(139, 92, 246, 0.84)",
    languageBg: isLight ? "rgba(217, 119, 6, 0.84)" : "rgba(245, 158, 11, 0.86)",
    success: ler("--color-success", isLight ? "#059669" : "#10b981"),
    successBg: isLight ? "rgba(5, 150, 105, 0.8)" : "rgba(16, 185, 129, 0.82)",
    metaBg: isLight ? "rgba(100, 116, 139, 0.45)" : "rgba(148, 163, 184, 0.38)"
  };
}

function montarGraficos(dadosCalculados) {
  destruirGraficosStats();

  const ChartLib = window.Chart;
  if (!ChartLib) return;

  const cores = obterCoresTemaChart();
  const {
    seriePeriodo,
    minutosFaculdade,
    minutosCursos,
    minutosIdiomas,
    metaVsRealizado
  } = dadosCalculados;

  // 1. Grafico de Horas Estudadas por Periodo (Semanal ou Mensal)
  const canvasPeriodo = document.getElementById("chart-stats-period");
  if (canvasPeriodo) {
    const dadosHoras = seriePeriodo.minutos.map((m) => Number((m / 60).toFixed(2)));
    chartInstances.push(
      new ChartLib(canvasPeriodo, {
        type: "bar",
        data: {
          labels: seriePeriodo.labels,
          datasets: [
            {
              label: "Horas estudadas",
              data: dadosHoras,
              backgroundColor: cores.primaryBg,
              borderColor: cores.primary,
              borderWidth: 1,
              borderRadius: 6,
              maxBarThickness: 40
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: cores.surface,
              titleColor: cores.text,
              bodyColor: cores.text,
              borderColor: cores.border,
              borderWidth: 1,
              callbacks: {
                label: (ctx) => {
                  const mins = seriePeriodo.minutos[ctx.dataIndex] || 0;
                  return `Estudado: ${formatarMinutos(mins)}`;
                }
              }
            }
          },
          scales: {
            x: {
              ticks: { color: cores.textMuted },
              grid: { display: false }
            },
            y: {
              beginAtZero: true,
              ticks: {
                color: cores.textMuted,
                callback: (val) => `${val}h`
              },
              grid: { color: cores.grid }
            }
          }
        }
      })
    );
  }

  // 2. Grafico de Distribuicao Faculdade vs. Cursos vs. Idiomas (Rosca / Doughnut)
  const canvasDist = document.getElementById("chart-stats-distribution");
  const totalDist = minutosFaculdade + minutosCursos + minutosIdiomas;
  if (canvasDist && totalDist > 0) {
    const labelsDist = ["Faculdade", "Cursos"];
    const minsDist = [minutosFaculdade, minutosCursos];
    const bgDist = [cores.facultyDistBg, cores.secondaryBg];

    // Inclui a fatia de Idiomas no anel quando houver tempo registrado (mantem leitura limpa se 0h)
    if (minutosIdiomas > 0) {
      labelsDist.push("Idiomas");
      minsDist.push(minutosIdiomas);
      bgDist.push(cores.languageBg);
    }

    chartInstances.push(
      new ChartLib(canvasDist, {
        type: "doughnut",
        data: {
          labels: labelsDist,
          datasets: [
            {
              data: minsDist.map((m) => Number((m / 60).toFixed(2))),
              backgroundColor: bgDist,
              borderColor: cores.surface,
              borderWidth: 2
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: "62%",
          plugins: {
            legend: {
              position: "bottom",
              labels: {
                color: cores.text,
                padding: 16,
                usePointStyle: true
              }
            },
            tooltip: {
              backgroundColor: cores.surface,
              titleColor: cores.text,
              bodyColor: cores.text,
              borderColor: cores.border,
              borderWidth: 1,
              callbacks: {
                label: (ctx) => {
                  const mins = minsDist[ctx.dataIndex] || 0;
                  const pct = totalDist > 0 ? Math.round((mins / totalDist) * 100) : 0;
                  return `${ctx.label}: ${formatarMinutos(mins)} (${pct}%)`;
                }
              }
            }
          }
        }
      })
    );
  }

  // 3. Grafico Comparativo de Meta Semanal vs. Realizado na Semana Atual
  const canvasMeta = document.getElementById("chart-stats-goal");
  if (canvasMeta) {
    const minsMeta = [metaVsRealizado.metaSemanalMinutos, metaVsRealizado.realizadoSemanaMinutos];

    chartInstances.push(
      new ChartLib(canvasMeta, {
        type: "bar",
        data: {
          labels: ["Meta Semanal", "Realizado na Semana"],
          datasets: [
            {
              label: "Horas",
              data: minsMeta.map((m) => Number((m / 60).toFixed(2))),
              backgroundColor: [cores.metaBg, cores.successBg],
              borderColor: [cores.textMuted, cores.success],
              borderWidth: 1,
              borderRadius: 8,
              maxBarThickness: 56
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: cores.surface,
              titleColor: cores.text,
              bodyColor: cores.text,
              borderColor: cores.border,
              borderWidth: 1,
              callbacks: {
                label: (ctx) => {
                  const mins = minsMeta[ctx.dataIndex] || 0;
                  return `${ctx.label}: ${formatarMinutos(mins)}`;
                }
              }
            }
          },
          scales: {
            x: {
              ticks: { color: cores.text },
              grid: { display: false }
            },
            y: {
              beginAtZero: true,
              ticks: {
                color: cores.textMuted,
                callback: (val) => `${val}h`
              },
              grid: { color: cores.grid }
            }
          }
        }
      })
    );
  }
}

/**
 * Renderiza toda a aba Estatisticas (estritamente SOMENTE LEITURA) e inicializa os graficos Chart.js.
 */
export function renderizarEstatisticas(container, state) {
  destruirGraficosStats();

  const { studyItems, languages = [], studyLogs } = state;
  const hoje = hojeISO();
  const mesAtual = mesAtualChave(hoje);

  const totalGeralMinutos = studyLogs.reduce(
    (soma, log) => soma + (Number(log.duracaoMinutos) || 0),
    0
  );
  const totalMesAtualMinutos = studyLogs
    .filter((log) => typeof log.data === "string" && log.data.startsWith(mesAtual))
    .reduce((soma, log) => soma + (Number(log.duracaoMinutos) || 0), 0);

  const minutosFaculdade = studyLogs
    .filter((log) => log.tipo === "faculdade")
    .reduce((soma, log) => soma + (Number(log.duracaoMinutos) || 0), 0);
  const minutosCursos = studyLogs
    .filter((log) => log.tipo === "curso")
    .reduce((soma, log) => soma + (Number(log.duracaoMinutos) || 0), 0);
  const minutosIdiomas = studyLogs
    .filter((log) => log.tipo === "idioma")
    .reduce((soma, log) => soma + (Number(log.duracaoMinutos) || 0), 0);

  const { streakAtual, maiorStreak } = calcularStreaks(studyLogs, hoje);
  const { recordeSemanal, recordeMensal, porSemana, porMes } = calcularRecordes(studyLogs);
  const cursosConcluidos = calcularCursosConcluidos(
    studyItems,
    studyLogs,
    state.statsCompletedCoursesYear
  );
  const metaVsRealizado = calcularMetaVsRealizadoSemana(state, hoje);

  const periodoModo = state.statsPeriodMode === "mensal" ? "mensal" : "semanal";
  const seriePeriodo = construirSeriePeriodo(periodoModo, porSemana, porMes, hoje);

  // Historico mensal somente leitura
  const mesesDisponiveis = listarMesesDisponiveisHistorico(studyLogs, hoje);
  const mesSelecionado =
    state.statsHistoryMonth && mesesDisponiveis.includes(state.statsHistoryMonth)
      ? state.statsHistoryMonth
      : mesAtual;

  const mapaItens = new Map(studyItems.map((item) => [item.id, item.titulo]));
  for (const lang of languages) {
    mapaItens.set(lang.id, lang.nome);
  }
  const logsDoMes = ordenarLogsMaisRecentes(
    studyLogs.filter((log) => typeof log.data === "string" && log.data.startsWith(mesSelecionado))
  );
  const totalMesFiltradoMin = logsDoMes.reduce(
    (soma, log) => soma + (Number(log.duracaoMinutos) || 0),
    0
  );

  const opcoesAnoCursos = [
    `<option value="todos" ${cursosConcluidos.anoSelecionado === "todos" ? "selected" : ""}>Todos</option>`,
    ...cursosConcluidos.anosDisponiveis.map(
      (ano) =>
        `<option value="${ano}" ${String(ano) === cursosConcluidos.anoSelecionado ? "selected" : ""}>${ano}</option>`
    )
  ].join("");

  const opcoesMesesHistorico = mesesDisponiveis
    .map(
      (chave) =>
        `<option value="${chave}" ${chave === mesSelecionado ? "selected" : ""}>${escapeHtml(formatarRotuloMesCompleto(chave))}</option>`
    )
    .join("");

  const textoCursosResumo =
    cursosConcluidos.anoSelecionado === "todos"
      ? `Total geral: ${cursosConcluidos.totalGeral}`
      : `Em ${cursosConcluidos.anoSelecionado}: ${cursosConcluidos.quantidadeFiltrada} (total geral: ${cursosConcluidos.totalGeral})`;

  const valorCursosDestaque =
    cursosConcluidos.anoSelecionado === "todos"
      ? cursosConcluidos.totalGeral
      : cursosConcluidos.quantidadeFiltrada;

  const textoMetaSub =
    metaVsRealizado.metaSemanalMinutos > 0
      ? `${metaVsRealizado.percentual}% da meta (${formatarMinutos(metaVsRealizado.realizadoSemanaMinutos)} de ${formatarMinutos(metaVsRealizado.metaSemanalMinutos)})`
      : `Sem meta semanal configurada · Realizado: ${formatarMinutos(metaVsRealizado.realizadoSemanaMinutos)}`;

  const historicoHtml =
    logsDoMes.length > 0
      ? `<ul class="stats-history-list">
          ${logsDoMes
            .map((log) => {
              const nomeItem = mapaItens.get(log.itemId) || "Item removido";
              const isCurso = log.tipo === "curso";
              const isIdioma = log.tipo === "idioma";
              const classeBadge = isIdioma
                ? "badge-language-tag"
                : isCurso
                  ? "badge-course-tag"
                  : "";
              const textoBadge = isIdioma ? "Idiomas" : isCurso ? "Curso" : "Faculdade";
              return `
                <li class="stats-history-row">
                  <div class="stats-history-main">
                    <span class="stats-history-date">${escapeHtml(formatarDataBR(log.data))}</span>
                    <strong class="stats-history-name">${escapeHtml(nomeItem)}</strong>
                    <span class="badge ${classeBadge}">
                      ${textoBadge}
                    </span>
                  </div>
                  <span class="hours-pill">${formatarMinutos(log.duracaoMinutos)}</span>
                </li>
              `;
            })
            .join("")}
        </ul>`
      : `<p class="text-muted text-sm empty-inline">Nenhum registro de estudo encontrado em ${escapeHtml(formatarRotuloMesCompleto(mesSelecionado))}.</p>`;

  const avisoSemChart = !window.Chart
    ? `<div class="alert alert-info">Gráficos indisponíveis offline neste momento. Os indicadores e o histórico mensal continuam atualizados.</div>`
    : "";

  container.innerHTML = `
    <section class="panel-header card">
      <div class="panel-header-top">
        <div>
          <span class="badge">Painel Analítico · Somente Leitura</span>
          <h1 class="page-title">Estatísticas de Estudo</h1>
          <p class="text-muted text-sm stats-subtitle">
            Acompanhe sua constância, recordes, evolução e histórico mensal em um só lugar.
          </p>
        </div>
      </div>

      <div class="stats-kpi-grid">
        <div class="stat-box stat-box-highlight">
          <span class="stat-label">Total de Horas Estudadas</span>
          <strong class="stat-value">${formatarMinutos(totalGeralMinutos)}</strong>
          <span class="text-muted text-sm">
            Mês atual (${escapeHtml(formatarRotuloMesCurto(mesAtual))}): <strong>${formatarMinutos(totalMesAtualMinutos)}</strong>
          </span>
        </div>

        <div class="stat-box">
          <span class="stat-label">Sequência de Dias Ativos</span>
          <strong class="stat-value">
            ${streakAtual === 1 ? "1 dia" : `${streakAtual} dias`}
          </strong>
          <span class="text-muted text-sm">
            Maior sequência: <strong>${maiorStreak === 1 ? "1 dia" : `${maiorStreak} dias`}</strong>
          </span>
        </div>

        <div class="stat-box">
          <span class="stat-label">Recordes de Horas</span>
          <div class="stats-record-line">
            <span class="text-muted text-sm">Semanal:</span>
            <strong>${formatarMinutos(recordeSemanal.minutos)}</strong>
            <span class="text-muted text-xs">${escapeHtml(recordeSemanal.rotulo)}</span>
          </div>
          <div class="stats-record-line">
            <span class="text-muted text-sm">Mensal:</span>
            <strong>${formatarMinutos(recordeMensal.minutos)}</strong>
            <span class="text-muted text-xs">${escapeHtml(recordeMensal.rotulo)}</span>
          </div>
        </div>

        <div class="stat-box">
          <div class="stats-kpi-header-row">
            <span class="stat-label">Cursos Concluídos</span>
            <select
              id="select-stats-courses-year"
              class="input-select input-select-compact"
              aria-label="Filtrar cursos concluídos por ano"
              data-action="stats-change-courses-year"
            >
              ${opcoesAnoCursos}
            </select>
          </div>
          <strong class="stat-value">${valorCursosDestaque}</strong>
          <span class="text-muted text-sm">${escapeHtml(textoCursosResumo)}</span>
        </div>
      </div>
    </section>

    ${avisoSemChart}

    <section class="stats-charts-grid">
      <div class="card stats-chart-card stats-chart-wide">
        <div class="stats-chart-header">
          <div>
            <h2 class="section-title">${escapeHtml(seriePeriodo.titulo)}</h2>
            <p class="text-muted text-sm stats-chart-sub">Passe o mouse ou toque nas barras para ver horas e minutos exatos.</p>
          </div>
          <div class="filter-group" role="group" aria-label="Período do gráfico">
            <button
              type="button"
              class="filter-btn ${periodoModo === "semanal" ? "active" : ""}"
              data-action="stats-change-period"
              data-period="semanal"
            >
              Semanal
            </button>
            <button
              type="button"
              class="filter-btn ${periodoModo === "mensal" ? "active" : ""}"
              data-action="stats-change-period"
              data-period="mensal"
            >
              Mensal
            </button>
          </div>
        </div>
        <div class="chart-canvas-wrap">
          <canvas id="chart-stats-period" aria-label="Gráfico de horas estudadas por período"></canvas>
        </div>
      </div>

      <div class="card stats-chart-card">
        <div class="stats-chart-header">
          <div>
            <h2 class="section-title">Distribuição por Categoria</h2>
            <p class="text-muted text-sm stats-chart-sub">
              Faculdade: <strong>${formatarMinutos(minutosFaculdade)}</strong>
              &middot; Cursos: <strong>${formatarMinutos(minutosCursos)}</strong>
              &middot; Idiomas: <strong>${formatarMinutos(minutosIdiomas)}</strong>
            </p>
          </div>
        </div>
        ${
          minutosFaculdade + minutosCursos + minutosIdiomas > 0
            ? `<div class="chart-canvas-wrap chart-canvas-doughnut">
                 <canvas id="chart-stats-distribution" aria-label="Distribuição entre Faculdade, Cursos e Idiomas"></canvas>
               </div>`
            : `<p class="text-muted text-sm empty-inline">Ainda não há registros de horas para exibir a distribuição.</p>`
        }
      </div>

      <div class="card stats-chart-card">
        <div class="stats-chart-header">
          <div>
            <h2 class="section-title">Meta Semanal vs. Realizado</h2>
            <p class="text-muted text-sm stats-chart-sub">
              Semana atual (${escapeHtml(metaVsRealizado.rotuloSemana)}) · ${escapeHtml(textoMetaSub)}
            </p>
          </div>
        </div>
        <div class="chart-canvas-wrap">
          <canvas id="chart-stats-goal" aria-label="Comparativo de meta semanal versus realizado"></canvas>
        </div>
      </div>
    </section>

    <section class="card detail-section">
      <div class="stats-history-header">
        <div>
          <h2 class="section-title">Histórico de Estudos por Mês</h2>
          <p class="text-muted text-sm stats-chart-sub">
            Total acumulado no mês: <strong>${formatarMinutos(totalMesFiltradoMin)}</strong>
            &middot; ${logsDoMes.length === 1 ? "1 sessão" : `${logsDoMes.length} sessões`}
          </p>
        </div>
        <div class="stats-month-picker">
          <label class="stat-label" for="select-stats-month">Mês / Ano</label>
          <select
            id="select-stats-month"
            class="input-select"
            data-action="stats-change-month"
          >
            ${opcoesMesesHistorico}
          </select>
        </div>
      </div>

      ${historicoHtml}
    </section>
  `;

  montarGraficos({
    seriePeriodo,
    minutosFaculdade,
    minutosCursos,
    minutosIdiomas,
    metaVsRealizado
  });
}
