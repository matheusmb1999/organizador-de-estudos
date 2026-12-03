// Regras puras de negocio: tempo, datas, contador regressivo, progresso em cascata e filtros

/**
 * Gera um identificador unico para temas e modulos.
 */
export function gerarId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Escapa caracteres especiais de HTML para evitar injecao ao renderizar textos do usuario.
 */
export function escapeHtml(texto) {
  return String(texto ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Converte horas e minutos inteiros em minutos totais.
 */
export function horasMinutosParaTotalMinutos(horas, minutos) {
  const h = Math.max(0, Number.parseInt(horas, 10) || 0);
  const m = Math.max(0, Number.parseInt(minutos, 10) || 0);
  return h * 60 + m;
}

/**
 * Formata minutos inteiros no padrao "Xh Ym" apenas para exibicao.
 */
export function formatarMinutos(totalMinutos) {
  const total = Math.max(0, Math.round(Number(totalMinutos) || 0));
  const horas = Math.floor(total / 60);
  const minutos = total % 60;
  return `${horas}h ${minutos}m`;
}

/**
 * Retorna a data local atual no formato "AAAA-MM-DD".
 */
export function hojeISO() {
  const agora = new Date();
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, "0");
  const dia = String(agora.getDate()).padStart(2, "0");
  return `${ano}-${mes}-${dia}`;
}

/**
 * Formata "AAAA-MM-DD" para "DD/MM/AAAA".
 */
export function formatarDataBR(dataISO) {
  if (!dataISO || typeof dataISO !== "string") return "--/--/----";
  const partes = dataISO.split("-");
  if (partes.length !== 3) return dataISO;
  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

/**
 * Converte "AAAA-MM-DD" para timestamp UTC de meia-noite para calculo exato de dias inteiros.
 */
function dataISOParaDiaUTC(dataISO) {
  const [ano, mes, dia] = dataISO.split("-").map(Number);
  return Date.UTC(ano, mes - 1, dia);
}

/**
 * Calcula o contador regressivo do semestre com base em dataFim.
 * - Enquanto hoje <= dataFim: mostra dias restantes.
 * - Quando hoje > dataFim: exibe "Semestre Encerrado".
 * - Se dataFim for estendida para o futuro: retoma automaticamente.
 */
export function calcularContadorSemestre(dataFim, dataReferenciaISO = hojeISO()) {
  if (!dataFim) {
    return {
      encerrado: false,
      diasRestantes: null,
      texto: "Data final nao definida"
    };
  }

  const msPorDia = 24 * 60 * 60 * 1000;
  const diffDias = Math.round(
    (dataISOParaDiaUTC(dataFim) - dataISOParaDiaUTC(dataReferenciaISO)) / msPorDia
  );

  if (diffDias < 0) {
    return {
      encerrado: true,
      diasRestantes: 0,
      texto: "Semestre Encerrado"
    };
  }

  if (diffDias === 0) {
    return {
      encerrado: false,
      diasRestantes: 0,
      texto: "Ultimo dia do semestre"
    };
  }

  if (diffDias === 1) {
    return {
      encerrado: false,
      diasRestantes: 1,
      texto: "Falta 1 dia"
    };
  }

  return {
    encerrado: false,
    diasRestantes: diffDias,
    texto: `Faltam ${diffDias} dias`
  };
}

/**
 * Calcula o progresso percentual de uma disciplina ou curso.
 */
export function calcularProgressoItem(item) {
  const temas = Array.isArray(item?.temas) ? item.temas : [];
  let totalModulos = 0;
  let modulosConcluidos = 0;
  let temasConcluidos = 0;

  for (const tema of temas) {
    const modulos = Array.isArray(tema.modulos) ? tema.modulos : [];
    totalModulos += modulos.length;
    modulosConcluidos += modulos.filter((m) => Boolean(m.concluido)).length;
    if (tema.concluido) {
      temasConcluidos += 1;
    }
  }

  let percentual = 0;
  if (totalModulos > 0) {
    percentual = Math.round((modulosConcluidos / totalModulos) * 100);
  } else if (temas.length > 0) {
    percentual = Math.round((temasConcluidos / temas.length) * 100);
  } else if (item?.status === "finalizado") {
    percentual = 100;
  }

  return {
    percentual,
    modulosConcluidos,
    totalModulos,
    temasConcluidos,
    totalTemas: temas.length
  };
}

/**
 * Clona o array de temas para evitar mutacoes diretas no estado em memoria.
 */
function clonarTemas(temas) {
  return (Array.isArray(temas) ? temas : []).map((tema) => ({
    ...tema,
    modulos: (Array.isArray(tema.modulos) ? tema.modulos : []).map((modulo) => ({
      ...modulo
    }))
  }));
}

/**
 * Regra de cascata do tema:
 * - Se possui modulos, fica concluido apenas quando TODOS os modulos estao concluidos.
 */
function recalcularConclusaoTema(tema) {
  if (tema.modulos.length > 0) {
    tema.concluido = tema.modulos.every((m) => Boolean(m.concluido));
  }
  return tema;
}

/**
 * Marca ou desmarca um modulo e aplica as regras de cascata no tema e no item.
 * - Todos os modulos concluidos => tema concluido.
 * - Desmarcar modulo => tema volta para em andamento e, se o item estiver finalizado, reabre o item.
 */
export function alternarModulo(item, temaId, moduloId, concluido) {
  const temas = clonarTemas(item.temas);
  let status = item.status || "em_andamento";

  const tema = temas.find((t) => t.id === temaId);
  if (!tema) return { temas, status };

  const modulo = tema.modulos.find((m) => m.id === moduloId);
  if (!modulo) return { temas, status };

  modulo.concluido = Boolean(concluido);
  recalcularConclusaoTema(tema);

  // Reversao automatica do item se algum modulo for reaberto
  if (!modulo.concluido && status === "finalizado") {
    status = "em_andamento";
  }

  return { temas, status };
}

/**
 * Adiciona um novo modulo (nao concluido) a um tema.
 * - Se o tema estava concluido, volta automaticamente para em andamento.
 * - Se o item estava finalizado, volta automaticamente para em andamento.
 */
export function adicionarModulo(item, temaId, tituloModulo) {
  const tituloLimpo = tituloModulo.trim();
  const temas = clonarTemas(item.temas);
  let status = item.status || "em_andamento";

  if (!tituloLimpo) return { temas, status };

  const tema = temas.find((t) => t.id === temaId);
  if (!tema) return { temas, status };

  tema.modulos.push({
    id: gerarId(),
    titulo: tituloLimpo,
    concluido: false
  });

  // Novo modulo em aberto devolve o tema e o item finalizado para em andamento
  tema.concluido = false;
  if (status === "finalizado") {
    status = "em_andamento";
  }

  return { temas, status };
}

/**
 * Renomeia um modulo existente.
 */
export function editarModulo(item, temaId, moduloId, novoTitulo) {
  const tituloLimpo = novoTitulo.trim();
  const temas = clonarTemas(item.temas);
  const status = item.status || "em_andamento";

  if (!tituloLimpo) return { temas, status };

  const tema = temas.find((t) => t.id === temaId);
  const modulo = tema?.modulos.find((m) => m.id === moduloId);
  if (modulo) {
    modulo.titulo = tituloLimpo;
  }

  return { temas, status };
}

/**
 * Remove um modulo de um tema e recalcula a conclusao do tema.
 */
export function excluirModulo(item, temaId, moduloId) {
  const temas = clonarTemas(item.temas);
  const status = item.status || "em_andamento";

  const tema = temas.find((t) => t.id === temaId);
  if (!tema) return { temas, status };

  tema.modulos = tema.modulos.filter((m) => m.id !== moduloId);
  if (tema.modulos.length === 0) {
    tema.concluido = false;
  } else {
    recalcularConclusaoTema(tema);
  }

  return { temas, status };
}

/**
 * Adiciona um novo tema ao item.
 * - Se o item estava finalizado, reabre automaticamente para em andamento.
 */
export function adicionarTema(item, tituloTema) {
  const tituloLimpo = tituloTema.trim();
  const temas = clonarTemas(item.temas);
  let status = item.status || "em_andamento";

  if (!tituloLimpo) return { temas, status };

  temas.push({
    id: gerarId(),
    titulo: tituloLimpo,
    concluido: false,
    modulos: []
  });

  if (status === "finalizado") {
    status = "em_andamento";
  }

  return { temas, status };
}

/**
 * Renomeia um tema existente.
 */
export function editarTema(item, temaId, novoTitulo) {
  const tituloLimpo = novoTitulo.trim();
  const temas = clonarTemas(item.temas);
  const status = item.status || "em_andamento";

  if (!tituloLimpo) return { temas, status };

  const tema = temas.find((t) => t.id === temaId);
  if (tema) {
    tema.titulo = tituloLimpo;
  }

  return { temas, status };
}

/**
 * Remove um tema e seus modulos internos.
 */
export function excluirTema(item, temaId) {
  const temas = clonarTemas(item.temas).filter((t) => t.id !== temaId);
  const status = item.status || "em_andamento";
  return { temas, status };
}

/**
 * Marca ou reabre um tema diretamente (propagando para seus modulos, se houver).
 * - Se reabrir um tema em um item finalizado, o item retorna para em andamento.
 */
export function alternarTema(item, temaId, concluido) {
  const temas = clonarTemas(item.temas);
  let status = item.status || "em_andamento";

  const tema = temas.find((t) => t.id === temaId);
  if (!tema) return { temas, status };

  const novoEstado = Boolean(concluido);
  tema.concluido = novoEstado;
  tema.modulos.forEach((m) => {
    m.concluido = novoEstado;
  });

  if (!novoEstado && status === "finalizado") {
    status = "em_andamento";
  }

  return { temas, status };
}

/**
 * Soma minutos estudados em um semestre especifico (aba Faculdade).
 */
export function somarMinutosPorSemestre(logs, semesterId) {
  if (!semesterId) return 0;
  return logs
    .filter((log) => log.tipo === "faculdade" && log.semesterId === semesterId)
    .reduce((soma, log) => soma + (Number(log.duracaoMinutos) || 0), 0);
}

/**
 * Soma minutos estudados em cursos complementares em um ano especifico (aba Cursos).
 */
export function somarMinutosPorAnoCursos(logs, ano) {
  const anoNum = Number(ano);
  return logs
    .filter((log) => log.tipo === "curso" && Number(log.ano) === anoNum)
    .reduce((soma, log) => soma + (Number(log.duracaoMinutos) || 0), 0);
}

/**
 * Soma minutos estudados de uma disciplina ou curso especifico.
 */
export function somarMinutosPorItem(logs, itemId) {
  return logs
    .filter((log) => log.itemId === itemId)
    .reduce((soma, log) => soma + (Number(log.duracaoMinutos) || 0), 0);
}

/**
 * Retorna a lista de anos disponiveis para o seletor da aba Cursos (sempre inclui o ano atual).
 */
export function listarAnosDisponiveisCursos(logs) {
  const anoAtual = new Date().getFullYear();
  const anos = new Set([anoAtual]);

  for (const log of logs) {
    if (log.tipo === "curso" && log.ano) {
      anos.add(Number(log.ano));
    }
  }

  return Array.from(anos).sort((a, b) => b - a);
}

/**
 * Ordena semestres do mais recente para o mais antigo (por dataInicio e nome).
 */
export function ordenarSemestres(semesters) {
  return [...semesters].sort((a, b) => {
    const dataCmp = (b.dataInicio || "").localeCompare(a.dataInicio || "");
    if (dataCmp !== 0) return dataCmp;
    return (b.nome || "").localeCompare(a.nome || "");
  });
}

/**
 * Ordena logs do mais recente para o mais antigo (por data e criadoEm).
 */
export function ordenarLogsMaisRecentes(logs) {
  return [...logs].sort((a, b) => {
    const dataCmp = (b.data || "").localeCompare(a.data || "");
    if (dataCmp !== 0) return dataCmp;
    const msA = a.criadoEm?.toMillis ? a.criadoEm.toMillis() : 0;
    const msB = b.criadoEm?.toMillis ? b.criadoEm.toMillis() : 0;
    return msB - msA;
  });
}
