// Cronometro de estudos integrado (Modo Livre e Pomodoro 25/5 ou 50/10)
// A prova de segundo plano: todo calculo usa Date.now() - startedAt + accumulatedMs persistido no localStorage.

const TIMER_STORAGE_KEY = "organizador-estudos-active-timer";
const TITULO_PADRAO_PAGINA = "Organizador de Estudos";

export const POMODORO_PRESETS = {
  "25_5": {
    id: "25_5",
    label: "25 / 5 min",
    focoMs: 25 * 60 * 1000,
    pausaMs: 5 * 60 * 1000
  },
  "50_10": {
    id: "50_10",
    label: "50 / 10 min",
    focoMs: 50 * 60 * 1000,
    pausaMs: 10 * 60 * 1000
  }
};

let estadoTimer = null;
let intervalId = null;
let audioCtx = null;

// Callbacks registrados pelo app.js para atualizar UI e reagir a mudancas de fase
const listeners = {
  onTick: null,
  onPhaseChange: null
};

// --- Utilitarios de formatacao ---

/**
 * Formata milissegundos em HH:MM:SS (usado no Modo Livre).
 */
export function formatarCronometroHMS(ms) {
  const totalSeg = Math.max(0, Math.floor(ms / 1000));
  const horas = Math.floor(totalSeg / 3600);
  const minutos = Math.floor((totalSeg % 3600) / 60);
  const segundos = totalSeg % 60;
  return [horas, minutos, segundos].map((n) => String(n).padStart(2, "0")).join(":");
}

/**
 * Formata milissegundos em MM:SS (usado no Modo Pomodoro).
 */
export function formatarCronometroMS(ms) {
  const totalSeg = Math.max(0, Math.ceil(ms / 1000));
  const minutos = Math.floor(totalSeg / 60);
  const segundos = totalSeg % 60;
  return `${String(minutos).padStart(2, "0")}:${String(segundos).padStart(2, "0")}`;
}

// --- Aviso sonoro suave via Web Audio API ---

function desbloquearAudio() {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }
  } catch {
    // Ignora caso o navegador bloqueie Web Audio API
  }
}

/**
 * Emite dois bips suaves em onda senoidal ao concluir um ciclo Pomodoro.
 */
function tocarAvisoSonoroSuave(tipo = "fim_foco") {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) {
      audioCtx = new AudioContextClass();
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().catch(() => {});
    }

    const agora = audioCtx.currentTime;
    const notas = tipo === "fim_foco" ? [659.25, 880] : [523.25, 659.25];

    notas.forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      const inicio = agora + idx * 0.22;

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, inicio);

      gain.gain.setValueAtTime(0.001, inicio);
      gain.gain.exponentialRampToValueAtTime(0.12, inicio + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, inicio + 0.35);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start(inicio);
      osc.stop(inicio + 0.38);
    });
  } catch {
    // Falha silenciosa se audio nao estiver disponivel
  }
}

// --- Persistencia no localStorage ---

function salvarNoLocalStorage() {
  try {
    if (!estadoTimer) {
      localStorage.removeItem(TIMER_STORAGE_KEY);
    } else {
      localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(estadoTimer));
    }
  } catch {
    // Ignora caso localStorage esteja indisponivel
  }
}

function carregarDoLocalStorage() {
  try {
    const bruto = localStorage.getItem(TIMER_STORAGE_KEY);
    if (!bruto) return null;
    const parsed = JSON.parse(bruto);
    if (!parsed || typeof parsed.itemId !== "string" || !parsed.modo) {
      return null;
    }
    const tipoValido =
      parsed.tipo === "curso"
        ? "curso"
        : parsed.tipo === "idioma"
          ? "idioma"
          : "faculdade";
    return {
      itemId: parsed.itemId,
      tipo: tipoValido,
      nomeItem: String(parsed.nomeItem || "Estudo"),
      modo: parsed.modo === "pomodoro" ? "pomodoro" : "livre",
      presetPomodoro: parsed.presetPomodoro === "50_10" ? "50_10" : "25_5",
      focoMs: Number(parsed.focoMs) || POMODORO_PRESETS["25_5"].focoMs,
      pausaMs: Number(parsed.pausaMs) || POMODORO_PRESETS["25_5"].pausaMs,
      faseAtual: parsed.faseAtual === "pausa" ? "pausa" : "foco",
      startedAt: typeof parsed.startedAt === "number" ? parsed.startedAt : null,
      accumulatedMs: Math.max(0, Number(parsed.accumulatedMs) || 0),
      estudadoTotalMs: Math.max(0, Number(parsed.estudadoTotalMs) || 0),
      status: parsed.status === "running" ? "running" : "paused"
    };
  } catch {
    return null;
  }
}

// --- Nucleo de calculo baseado em timestamp real (Date.now) ---

function obterDuracaoFaseAtualMs(t) {
  return t.faseAtual === "pausa" ? t.pausaMs : t.focoMs;
}

function calcularDecorridoFaseMs(t, agora = Date.now()) {
  const rodandoMs =
    t.status === "running" && typeof t.startedAt === "number"
      ? Math.max(0, agora - t.startedAt)
      : 0;
  return t.accumulatedMs + rodandoMs;
}

/**
 * Avanca ciclos do Pomodoro caso a aba tenha ficado em segundo plano ou minimizada
 * alem do fim da fase atual. Contabiliza APENAS fases de foco em estudadoTotalMs.
 */
function sincronizarTransicoesPomodoro(agora = Date.now()) {
  if (!estadoTimer || estadoTimer.modo !== "pomodoro" || estadoTimer.status !== "running") {
    return null;
  }

  let ultimaTransicao = null;
  let guard = 0;

  while (guard < 50) {
    const duracaoFase = obterDuracaoFaseAtualMs(estadoTimer);
    const decorrido = calcularDecorridoFaseMs(estadoTimer, agora);

    if (decorrido < duracaoFase) {
      break;
    }

    const excedenteMs = decorrido - duracaoFase;
    const faseConcluida = estadoTimer.faseAtual;

    if (faseConcluida === "foco") {
      // Apenas tempo efetivo de foco e somado ao total estudado
      estadoTimer.estudadoTotalMs += duracaoFase;
      estadoTimer.faseAtual = "pausa";
      ultimaTransicao = {
        de: "foco",
        para: "pausa",
        mensagem: `Ciclo de foco concluído! Hora de uma pausa de ${Math.round(estadoTimer.pausaMs / 60000)} min.`
      };
    } else {
      // Pausa NUNCA e somada ao tempo efetivo de estudo
      estadoTimer.faseAtual = "foco";
      ultimaTransicao = {
        de: "pausa",
        para: "foco",
        mensagem: "Pausa encerrada! Novo ciclo de foco iniciado."
      };
    }

    // Reposiciona o timestamp real com precisao de milissegundos
    estadoTimer.accumulatedMs = 0;
    estadoTimer.startedAt = agora - excedenteMs;
    guard += 1;
  }

  if (ultimaTransicao) {
    salvarNoLocalStorage();
    tocarAvisoSonoroSuave(ultimaTransicao.de === "foco" ? "fim_foco" : "fim_pausa");
  }

  return ultimaTransicao;
}

/**
 * Retorna um resumo completo e atualizado do cronometro ativo (ou null se nao houver).
 */
export function obterResumoTimer() {
  if (!estadoTimer) return null;

  const agora = Date.now();
  const decorridoFaseMs = calcularDecorridoFaseMs(estadoTimer, agora);

  if (estadoTimer.modo === "livre") {
    const tempoEfetivoMs = estadoTimer.estudadoTotalMs + decorridoFaseMs;
    return {
      ...estadoTimer,
      tempoExibido: formatarCronometroHMS(tempoEfetivoMs),
      tempoEfetivoMs,
      minutosEfetivos: Math.floor(tempoEfetivoMs / 60000),
      duracaoFaseMs: null
    };
  }

  const duracaoFaseMs = obterDuracaoFaseAtualMs(estadoTimer);
  const restanteMs = Math.max(0, duracaoFaseMs - decorridoFaseMs);
  const tempoEfetivoMs =
    estadoTimer.estudadoTotalMs + (estadoTimer.faseAtual === "foco" ? Math.min(decorridoFaseMs, duracaoFaseMs) : 0);

  return {
    ...estadoTimer,
    tempoExibido: formatarCronometroMS(restanteMs),
    tempoEfetivoMs,
    minutosEfetivos: Math.floor(tempoEfetivoMs / 60000),
    duracaoFaseMs
  };
}

/**
 * Atualiza document.title enquanto houver cronometro ativo e restaura ao encerrar.
 */
function atualizarTituloPagina(resumo) {
  if (!resumo) {
    document.title = TITULO_PADRAO_PAGINA;
    return;
  }

  if (resumo.status === "running") {
    const prefixo =
      resumo.modo === "pomodoro"
        ? resumo.faseAtual === "pausa"
          ? "Pausa"
          : "Foco"
        : "Estudando";
    document.title = `${resumo.tempoExibido} (${prefixo}) · ${resumo.nomeItem}`;
  } else {
    document.title = `Pausado ${resumo.tempoExibido} · ${resumo.nomeItem}`;
  }
}

function garantirLoopRedesenho() {
  if (estadoTimer && estadoTimer.status === "running") {
    if (!intervalId) {
      intervalId = setInterval(() => {
        sincronizarTimer();
      }, 250);
    }
  } else if (intervalId) {
    clearInterval(intervalId);
    intervalId = null;
  }
}

/**
 * Recalcula o tempo a partir do relogio do sistema, atualiza titulo e notifica a UI.
 */
export function sincronizarTimer() {
  if (!estadoTimer) {
    atualizarTituloPagina(null);
    garantirLoopRedesenho();
    if (listeners.onTick) listeners.onTick(null);
    return null;
  }

  const transicao = sincronizarTransicoesPomodoro(Date.now());
  const resumo = obterResumoTimer();
  atualizarTituloPagina(resumo);
  garantirLoopRedesenho();

  if (transicao && listeners.onPhaseChange) {
    listeners.onPhaseChange(transicao, resumo);
  }
  if (listeners.onTick) {
    listeners.onTick(resumo);
  }

  return resumo;
}

// --- Acoes publicas do Cronometro ---

export function inicializarTimer({ onTick, onPhaseChange }) {
  listeners.onTick = onTick;
  listeners.onPhaseChange = onPhaseChange;

  estadoTimer = carregarDoLocalStorage();

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      sincronizarTimer();
    }
  });

  window.addEventListener("focus", () => {
    sincronizarTimer();
  });

  sincronizarTimer();
}

export function iniciarTimer({ itemId, tipo, nomeItem, modo = "livre", presetPomodoro = "25_5" }) {
  desbloquearAudio();

  if (estadoTimer && estadoTimer.itemId !== itemId) {
    throw new Error(
      `Já existe um cronômetro ativo em "${estadoTimer.nomeItem}". Finalize ou descarte antes de iniciar outro.`
    );
  }

  const preset = POMODORO_PRESETS[presetPomodoro] || POMODORO_PRESETS["25_5"];

  estadoTimer = {
    itemId,
    tipo,
    nomeItem,
    modo: modo === "pomodoro" ? "pomodoro" : "livre",
    presetPomodoro: preset.id,
    focoMs: preset.focoMs,
    pausaMs: preset.pausaMs,
    faseAtual: "foco",
    startedAt: Date.now(),
    accumulatedMs: 0,
    estudadoTotalMs: 0,
    status: "running"
  };

  salvarNoLocalStorage();
  return sincronizarTimer();
}

export function pausarTimer() {
  if (!estadoTimer || estadoTimer.status !== "running") return obterResumoTimer();

  sincronizarTransicoesPomodoro(Date.now());
  estadoTimer.accumulatedMs = calcularDecorridoFaseMs(estadoTimer, Date.now());
  estadoTimer.startedAt = null;
  estadoTimer.status = "paused";

  salvarNoLocalStorage();
  return sincronizarTimer();
}

export function retomarTimer() {
  desbloquearAudio();
  if (!estadoTimer || estadoTimer.status === "running") return obterResumoTimer();

  estadoTimer.startedAt = Date.now();
  estadoTimer.status = "running";

  salvarNoLocalStorage();
  return sincronizarTimer();
}

/**
 * Permite encerrar uma pausa Pomodoro antecipadamente e voltar ao foco sem contabilizar a pausa.
 */
export function pularPausaPomodoro() {
  desbloquearAudio();
  if (!estadoTimer || estadoTimer.modo !== "pomodoro" || estadoTimer.faseAtual !== "pausa") {
    return obterResumoTimer();
  }

  estadoTimer.faseAtual = "foco";
  estadoTimer.accumulatedMs = 0;
  estadoTimer.startedAt = estadoTimer.status === "running" ? Date.now() : null;

  salvarNoLocalStorage();
  return sincronizarTimer();
}

/**
 * Atualiza o nome exibido caso o usuario renomeie a disciplina/curso enquanto o cronometro esta ativo.
 */
export function atualizarNomeItemTimer(itemId, novoNome) {
  if (!estadoTimer || estadoTimer.itemId !== itemId) return;
  estadoTimer.nomeItem = novoNome;
  salvarNoLocalStorage();
  sincronizarTimer();
}

/**
 * Encerra e limpa o cronometro do localStorage, restaurando o titulo da pagina.
 */
export function limparTimer() {
  estadoTimer = null;
  salvarNoLocalStorage();
  garantirLoopRedesenho();
  atualizarTituloPagina(null);
  if (listeners.onTick) {
    listeners.onTick(null);
  }
}
