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
 * Converte "AAAA-MM-DD" para objeto Date no horario local (00:00:00),
 * evitando desvios de fuso horario (ex.: UTC-3 recuando 1 dia).
 */
export function dataISOParaLocal(dataISO) {
  const [ano, mes, dia] = String(dataISO).split("-").map(Number);
  return new Date(ano, mes - 1, dia);
}

/**
 * Calcula a diferenca em dias inteiros entre duas datas ISO no calendario local (destino - origem).
 */
export function diferencaDiasLocal(dataDestinoISO, dataOrigemISO = hojeISO()) {
  const msPorDia = 24 * 60 * 60 * 1000;
  const destino = dataISOParaLocal(dataDestinoISO);
  const origem = dataISOParaLocal(dataOrigemISO);
  return Math.round((destino.getTime() - origem.getTime()) / msPorDia);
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
      texto: "Data final não definida"
    };
  }

  const diffDias = diferencaDiasLocal(dataFim, dataReferenciaISO);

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
      texto: "Último dia do semestre"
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
 * Verifica se a data de inicio do semestre esta no futuro (usando calculo local).
 * Quando futura, retorna o texto do selo discreto (ex.: "Inicia em 10/02 • faltam 42 dias").
 */
export function calcularStatusInicioSemestre(dataInicio, dataReferenciaISO = hojeISO()) {
  if (!dataInicio || typeof dataInicio !== "string") {
    return { futuro: false, diasRestantes: 0, texto: "" };
  }

  const diffDias = diferencaDiasLocal(dataInicio, dataReferenciaISO);
  if (diffDias <= 0) {
    return { futuro: false, diasRestantes: 0, texto: "" };
  }

  const diaMes = formatarDataDiaMes(dataInicio);
  const sufixo = diffDias === 1 ? "falta 1 dia" : `faltam ${diffDias} dias`;
  return {
    futuro: true,
    diasRestantes: diffDias,
    texto: `Inicia em ${diaMes} • ${sufixo}`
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
  if (item?.status === "finalizado") {
    percentual = 100;
  } else if (totalModulos > 0) {
    percentual = Math.round((modulosConcluidos / totalModulos) * 100);
  } else if (temas.length > 0) {
    percentual = Math.round((temasConcluidos / temas.length) * 100);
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
 * Marca todos os temas e todos os modulos/aulas como concluidos e define status como "finalizado".
 * Garante progresso imediato de 100% em cascata.
 */
export function finalizarItemEmCascata(item) {
  const temas = clonarTemas(item?.temas).map((tema) => ({
    ...tema,
    concluido: true,
    modulos: tema.modulos.map((modulo) => ({
      ...modulo,
      concluido: true
    }))
  }));

  return {
    temas,
    status: "finalizado"
  };
}

/**
 * Ordenacao automatica de disciplinas e cursos:
 * 1) "Em andamento" primeiro; "Finalizado" por ultimo.
 * 2) Dentro de cada grupo, ordem alfabetica crescente (pt-BR, sem diferenciar acentos/maiusculas).
 */
export function ordenarItensEstudo(itens) {
  return [...(Array.isArray(itens) ? itens : [])].sort((a, b) => {
    const aFinalizado = a?.status === "finalizado" ? 1 : 0;
    const bFinalizado = b?.status === "finalizado" ? 1 : 0;
    if (aFinalizado !== bFinalizado) {
      return aFinalizado - bFinalizado;
    }
    return String(a?.titulo || "").localeCompare(String(b?.titulo || ""), "pt-BR", {
      sensitivity: "base"
    });
  });
}

/**
 * Normaliza e valida uma URL informada pelo usuario.
 * - Retorna null se vazia.
 * - Prefixa "https://" quando o usuario cola a URL sem protocolo.
 * - Lanca erro amigavel se o formato ou protocolo for invalido.
 */
export function normalizarUrl(urlBruta) {
  const texto = String(urlBruta ?? "").trim();
  if (!texto) return null;

  const comProtocolo = /^https?:\/\//i.test(texto) ? texto : `https://${texto}`;

  let parsed;
  try {
    parsed = new URL(comProtocolo);
  } catch {
    throw new Error("Informe um link válido (ex.: https://notebooklm.google.com/...).");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("O link precisa usar protocolo http:// ou https://.");
  }

  if (!parsed.hostname || !parsed.hostname.includes(".")) {
    throw new Error("Informe um endereço web válido com domínio (ex.: exemplo.com).");
  }

  return parsed.href;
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
 * Soma todos os minutos estudados em cursos complementares (quando o filtro esta em "Todos").
 */
export function somarMinutosTodosCursos(logs) {
  return logs
    .filter((log) => log.tipo === "curso")
    .reduce((soma, log) => soma + (Number(log.duracaoMinutos) || 0), 0);
}

/**
 * Extrai um ano numerico (4 digitos) de um Timestamp do Firestore, Date ou string ISO.
 */
function extrairAnoDeData(valor) {
  if (!valor) return null;
  if (typeof valor?.toDate === "function") {
    const d = valor.toDate();
    return Number.isNaN(d.getTime()) ? null : d.getFullYear();
  }
  if (valor instanceof Date) {
    return Number.isNaN(valor.getTime()) ? null : valor.getFullYear();
  }
  if (typeof valor === "string") {
    const d = new Date(valor);
    return Number.isNaN(d.getTime()) ? null : d.getFullYear();
  }
  return null;
}

/**
 * Retorna o ano principal associado a um curso (priorizando anoConclusao, depois ano de criacao).
 */
export function obterAnoReferenciaCurso(curso) {
  const anoConc = Number(curso?.anoConclusao);
  if (Number.isInteger(anoConc) && anoConc >= 1900 && anoConc <= 2100) {
    return anoConc;
  }
  return extrairAnoDeData(curso?.criadoEm);
}

/**
 * Verifica se um curso corresponde ao ano selecionado no filtro da aba Cursos.
 * - Compativel com cursos antigos sem anoConclusao (usa ano de criacao ou anos com logs).
 */
export function cursoPertenceAoAno(curso, anoSelecionado, logs = []) {
  if (!anoSelecionado || anoSelecionado === "todos") return true;
  const anoNum = Number(anoSelecionado);

  const anoConc = Number(curso?.anoConclusao);
  if (Number.isInteger(anoConc) && anoConc >= 1900 && anoConc <= 2100) {
    return anoConc === anoNum;
  }

  const anoCriacao = extrairAnoDeData(curso?.criadoEm);
  if (anoCriacao === anoNum) return true;

  return logs.some((log) => log.itemId === curso.id && Number(log.ano) === anoNum);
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
 * Retorna dinamicamente os anos existentes nos cursos cadastrados (anoConclusao, criacao ou logs),
 * ordenados do mais recente para o mais antigo, sem fixar um ano artificial.
 */
export function listarAnosDisponiveisCursos(cursos = [], logs = []) {
  const anos = new Set();

  for (const curso of cursos) {
    const anoConc = Number(curso?.anoConclusao);
    if (Number.isInteger(anoConc) && anoConc >= 1900 && anoConc <= 2100) {
      anos.add(anoConc);
    }
    const anoCriacao = extrairAnoDeData(curso?.criadoEm);
    if (anoCriacao) {
      anos.add(anoCriacao);
    }
  }

  for (const log of logs) {
    if (log.tipo === "curso" && log.ano) {
      const anoLog = Number(log.ano);
      if (Number.isInteger(anoLog) && anoLog >= 1900 && anoLog <= 2100) {
        anos.add(anoLog);
      }
    }
  }

  return Array.from(anos).sort((a, b) => b - a);
}

/**
 * Helper centralizado de concordancia gramatical e rotulos por tipo ("faculdade" | "curso").
 * Elimina formas quebradas ou "(a)" em toda a interface.
 */
export function obterRotulosTipo(tipo) {
  if (tipo === "curso") {
    return {
      substantivo: "Curso",
      substantivoMinusculo: "curso",
      substantivoPlural: "cursos",
      substantivoCompleto: "Curso Complementar",
      artigo: "o",
      artigoMaiusculo: "O",
      preposicaoDe: "do curso",
      preposicaoEm: "no curso",
      esteItem: "este curso",
      novoItem: "Novo Curso",
      nenhumItem: "Nenhum curso",
      criadoComSucesso: "criado com sucesso",
      excluidoComSucesso: "foi excluído",
      finalizadoLabel: "Finalizado",
      marcarFinalizado: "Marcar como finalizado",
      reabrirLabel: "Reabrir",
      salvarEm: "Salvar no Curso",
      unidade: "aula",
      unidadeMaiuscula: "Aula",
      unidadePlural: "aulas",
      unidadePluralMaiuscula: "Aulas",
      novaUnidade: "Nova aula",
      nenhumaUnidade: "Nenhuma aula",
      nenhumaUnidadeCadastrada: "Nenhuma aula cadastrada neste tema ainda.",
      marcarTodasUnidades: "Marcar todas as aulas",
      artigoUnidadePlural: "as aulas",
      verUnidades: "Ver aulas",
      tituloUnidadePlaceholder: "Título da aula...",
      editarUnidade: "Editar aula",
      excluirUnidade: "Excluir aula",
      adicionarUnidade: "+ Adicionar aula",
      itemComContagem: (n) => (n === 1 ? "1 curso" : `${n} cursos`)
    };
  }

  return {
    substantivo: "Disciplina",
    substantivoMinusculo: "disciplina",
    substantivoPlural: "disciplinas",
    substantivoCompleto: "Disciplina",
    artigo: "a",
    artigoMaiusculo: "A",
    preposicaoDe: "da disciplina",
    preposicaoEm: "na disciplina",
    esteItem: "esta disciplina",
    novoItem: "Nova Disciplina",
    nenhumItem: "Nenhuma disciplina",
    criadoComSucesso: "criada com sucesso",
    excluidoComSucesso: "foi excluída",
    finalizadoLabel: "Finalizada",
    marcarFinalizado: "Marcar como finalizada",
    reabrirLabel: "Reabrir",
    salvarEm: "Salvar na Disciplina",
    unidade: "módulo",
    unidadeMaiuscula: "Módulo",
    unidadePlural: "módulos",
    unidadePluralMaiuscula: "Módulos",
    novaUnidade: "Novo módulo",
    nenhumaUnidade: "Nenhum módulo",
    nenhumaUnidadeCadastrada: "Nenhum módulo cadastrado neste tema ainda.",
    marcarTodasUnidades: "Marcar todos os módulos",
    artigoUnidadePlural: "os módulos",
    verUnidades: "Ver módulos",
    tituloUnidadePlaceholder: "Título do módulo...",
    editarUnidade: "Editar módulo",
    excluirUnidade: "Excluir módulo",
    adicionarUnidade: "+ Adicionar módulo",
    itemComContagem: (n) => (n === 1 ? "1 disciplina" : `${n} disciplinas`)
  };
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

/**
 * Aplica temas importados (ex.: da Previa Editavel da IA) ao item de estudo
 * e recalcula o progresso em cascata.
 * - modo "adicionar": mantem os temas existentes e anexa os novos ao final.
 * - modo "substituir": substitui os temas atuais pelos revisados.
 * - Se algum tema/modulo importado estiver em aberto e o item estiver "finalizado",
 *   o item retorna automaticamente para "em_andamento".
 */
export function aplicarTemasImportados(item, temasImportados, modo = "adicionar") {
  const novosTemas = (Array.isArray(temasImportados) ? temasImportados : [])
    .map((tema) => {
      const titulo = String(tema?.titulo ?? "").trim();
      if (!titulo) return null;

      const modulos = (Array.isArray(tema.modulos) ? tema.modulos : [])
        .map((mod) => {
          const tituloMod = String(mod?.titulo ?? "").trim();
          if (!tituloMod) return null;
          return {
            id: mod.id || gerarId(),
            titulo: tituloMod,
            concluido: Boolean(mod.concluido)
          };
        })
        .filter(Boolean);

      const temaNormalizado = {
        id: tema.id || gerarId(),
        titulo,
        concluido: modulos.length > 0 ? modulos.every((m) => m.concluido) : Boolean(tema.concluido),
        modulos
      };

      return temaNormalizado;
    })
    .filter(Boolean);

  const temasExistentes = modo === "substituir" ? [] : clonarTemas(item.temas);
  const temasFinais = [...temasExistentes, ...novosTemas];

  let status = item.status || "em_andamento";
  const existePendenciaNosNovos = novosTemas.some(
    (t) => !t.concluido || t.modulos.some((m) => !m.concluido)
  );

  if (existePendenciaNosNovos && status === "finalizado") {
    status = "em_andamento";
  }

  return { temas: temasFinais, status };
}

// --- Regras de Cronograma de Estudos (Fase 4) ---

export const DIAS_SEMANA = [
  { valor: 1, sigla: "Seg", nome: "Segunda-feira" },
  { valor: 2, sigla: "Ter", nome: "Terça-feira" },
  { valor: 3, sigla: "Qua", nome: "Quarta-feira" },
  { valor: 4, sigla: "Qui", nome: "Quinta-feira" },
  { valor: 5, sigla: "Sex", nome: "Sexta-feira" },
  { valor: 6, sigla: "Sáb", nome: "Sábado" },
  { valor: 0, sigla: "Dom", nome: "Domingo" }
];

// --- Avaliacoes e Provas (EXCLUSIVO da aba Faculdade) ---

export const TIPOS_AVALIACAO = ["AV", "AVS", "Simulado"];

/**
 * Formata "AAAA-MM-DD" exclusivamente como "dd/mm" (ex.: "15/05").
 */
export function formatarDataDiaMes(dataISO) {
  if (!dataISO || typeof dataISO !== "string") return "--/--";
  const partes = dataISO.split("-");
  if (partes.length !== 3) return dataISO;
  return `${partes[2]}/${partes[1]}`;
}

/**
 * Normaliza e ordena as avaliacoes de uma disciplina da data mais proxima para a mais distante.
 */
export function ordenarAvaliacoes(avaliacoes) {
  return (Array.isArray(avaliacoes) ? avaliacoes : [])
    .filter((av) => av && typeof av.data === "string" && TIPOS_AVALIACAO.includes(av.tipo))
    .map((av) => ({
      id: av.id || gerarId(),
      tipo: av.tipo,
      data: av.data
    }))
    .sort((a, b) => a.data.localeCompare(b.data));
}

/**
 * Lista todas as avaliacoes futuras (data >= hoje) das disciplinas dos semestres ativos,
 * ordenadas da data mais proxima para a mais distante.
 */
export function listarProximasAvaliacoes(disciplinasAtivas, dataReferenciaISO = hojeISO()) {
  const resultado = [];

  for (const disc of Array.isArray(disciplinasAtivas) ? disciplinasAtivas : []) {
    if (disc?.tipo !== "faculdade") continue;
    const avaliacoes = ordenarAvaliacoes(disc.avaliacoes);
    for (const av of avaliacoes) {
      if (av.data >= dataReferenciaISO) {
        resultado.push({
          id: av.id,
          itemId: disc.id,
          disciplinaTitulo: disc.titulo,
          tipo: av.tipo,
          data: av.data,
          dataFormatada: formatarDataDiaMes(av.data)
        });
      }
    }
  }

  return resultado.sort((a, b) => {
    const cmpData = a.data.localeCompare(b.data);
    if (cmpData !== 0) return cmpData;
    return a.disciplinaTitulo.localeCompare(b.disciplinaTitulo, "pt-BR", {
      sensitivity: "base"
    });
  });
}

// --- Datas Importantes do Semestre (aba Faculdade) ---

/**
 * Normaliza e ordena as datas importantes do semestre da data mais proxima para a mais distante.
 */
export function ordenarDatasImportantes(datas) {
  return (Array.isArray(datas) ? datas : [])
    .filter(
      (item) =>
        item &&
        typeof item.titulo === "string" &&
        item.titulo.trim().length > 0 &&
        typeof item.data === "string" &&
        item.data.trim().length > 0
    )
    .map((item) => ({
      id: item.id || gerarId(),
      titulo: item.titulo.trim(),
      data: item.data.trim()
    }))
    .sort((a, b) => {
      const cmpData = a.data.localeCompare(b.data);
      if (cmpData !== 0) return cmpData;
      return a.titulo.localeCompare(b.titulo, "pt-BR", { sensitivity: "base" });
    });
}

/**
 * Calcula o contador de dias e o estado visual de uma Data Importante (calculo local).
 * - Hoje: "Hoje!" (destaque)
 * - Futuro: "Amanhã" ou "Faltam X dias" (destaque suave quando <= 7 dias)
 * - Passado: "Há 1 dia" / "Há X dias" (tom discreto)
 */
export function calcularStatusDataImportante(dataISO, dataReferenciaISO = hojeISO()) {
  const diffDias = diferencaDiasLocal(dataISO, dataReferenciaISO);

  if (diffDias === 0) {
    return { estado: "hoje", texto: "Hoje!", urgente: true, diffDias: 0 };
  }

  if (diffDias === 1) {
    return { estado: "futuro", texto: "Amanhã", urgente: true, diffDias: 1 };
  }

  if (diffDias > 1) {
    return {
      estado: "futuro",
      texto: `Faltam ${diffDias} dias`,
      urgente: diffDias <= 7,
      diffDias
    };
  }

  const diasPassados = Math.abs(diffDias);
  return {
    estado: "passado",
    texto: diasPassados === 1 ? "Há 1 dia" : `Há ${diasPassados} dias`,
    urgente: false,
    diffDias
  };
}

// --- Idiomas e Preset Open English (Rodada 5B) ---

export const TIPOS_CERTIFICADO_IDIOMA = ["Completion", "Proficiency"];

/**
 * Gera os 10 niveis padrao da Open English (CEFR A1 a C1) com campo numerico explicito `order`.
 */
export function criarNiveisOpenEnglish() {
  const definicoes = [
    { order: 1, titulo: "Nível 1 - Básico - A1", classificacao: "Básico", cefr: "A1", tipoCertificado: "Completion" },
    { order: 2, titulo: "Nível 2 - Básico - A1", classificacao: "Básico", cefr: "A1", tipoCertificado: "Proficiency" },
    { order: 3, titulo: "Nível 3 - Básico - A2", classificacao: "Básico", cefr: "A2", tipoCertificado: "Completion" },
    { order: 4, titulo: "Nível 4 - Básico - A2", classificacao: "Básico", cefr: "A2", tipoCertificado: "Proficiency" },
    { order: 5, titulo: "Nível 5 - Intermediário - B1", classificacao: "Intermediário", cefr: "B1", tipoCertificado: "Completion" },
    { order: 6, titulo: "Nível 6 - Intermediário - B1", classificacao: "Intermediário", cefr: "B1", tipoCertificado: "Proficiency" },
    { order: 7, titulo: "Nível 7 - Intermediário - B2", classificacao: "Intermediário", cefr: "B2", tipoCertificado: "Completion" },
    { order: 8, titulo: "Nível 8 - Intermediário - B2", classificacao: "Intermediário", cefr: "B2", tipoCertificado: "Proficiency" },
    { order: 9, titulo: "Nível 9 - Avançado - C1", classificacao: "Avançado", cefr: "C1", tipoCertificado: "Completion" },
    { order: 10, titulo: "Nível 10 - Avançado - C1", classificacao: "Avançado", cefr: "C1", tipoCertificado: "Proficiency" }
  ];

  return definicoes.map((def) => ({
    id: gerarId(),
    order: def.order,
    titulo: def.titulo,
    classificacao: def.classificacao,
    cefr: def.cefr,
    tipoCertificado: def.tipoCertificado,
    concluido: false,
    linkCertificado: null,
    dataConclusao: "",
    metas: []
  }));
}

/**
 * Ordena niveis de idioma SEMPRE de forma numerica crescente por `order` (a.order - b.order).
 * Nunca usa ordenacao alfabetica pelo titulo.
 */
export function ordenarNiveisIdioma(niveis) {
  return (Array.isArray(niveis) ? niveis : [])
    .map((nivel, idx) => ({
      ...nivel,
      id: nivel?.id || gerarId(),
      order: Number.isFinite(Number(nivel?.order)) ? Number(nivel.order) : idx + 1,
      titulo: String(nivel?.titulo ?? "").trim(),
      classificacao: nivel?.classificacao ? String(nivel.classificacao).trim() : "",
      cefr: nivel?.cefr ? String(nivel.cefr).trim() : "",
      tipoCertificado: nivel?.tipoCertificado ? String(nivel.tipoCertificado).trim() : "",
      concluido: Boolean(nivel?.concluido),
      linkCertificado:
        typeof nivel?.linkCertificado === "string" && nivel.linkCertificado.trim()
          ? nivel.linkCertificado.trim()
          : null,
      dataConclusao: typeof nivel?.dataConclusao === "string" ? nivel.dataConclusao.trim() : "",
      metas: (Array.isArray(nivel?.metas) ? nivel.metas : []).map((meta) => ({
        id: meta?.id || gerarId(),
        titulo: String(meta?.titulo ?? "").trim(),
        concluido: Boolean(meta?.concluido)
      }))
    }))
    .sort((a, b) => a.order - b.order);
}

/**
 * Calcula o progresso geral de um idioma com base nos niveis e metas internas concluidas.
 */
export function calcularProgressoIdioma(idioma) {
  const niveis = ordenarNiveisIdioma(idioma?.niveis);
  const totalNiveis = niveis.length;
  let niveisConcluidos = 0;
  let totalMetas = 0;
  let metasConcluidas = 0;
  let somaFracaoNiveis = 0;

  for (const nivel of niveis) {
    const metas = nivel.metas;
    totalMetas += metas.length;
    const metasFeitasNivel = metas.filter((m) => m.concluido).length;
    metasConcluidas += metasFeitasNivel;

    if (nivel.concluido) {
      niveisConcluidos += 1;
      somaFracaoNiveis += 1;
    } else if (metas.length > 0) {
      somaFracaoNiveis += metasFeitasNivel / metas.length;
    }
  }

  const percentual =
    totalNiveis > 0 ? Math.round((somaFracaoNiveis / totalNiveis) * 100) : 0;

  return {
    percentual,
    niveisConcluidos,
    totalNiveis,
    metasConcluidas,
    totalMetas
  };
}

function clonarNiveisIdioma(niveis) {
  return ordenarNiveisIdioma(niveis).map((nivel) => ({
    ...nivel,
    metas: nivel.metas.map((meta) => ({ ...meta }))
  }));
}

export function adicionarNivelIdioma(idioma, { titulo, tipoCertificado = "", classificacao = "", cefr = "" }) {
  const niveis = clonarNiveisIdioma(idioma?.niveis);
  const maxOrder = niveis.reduce((max, n) => Math.max(max, Number(n.order) || 0), 0);
  const novoNivel = {
    id: gerarId(),
    order: maxOrder + 1,
    titulo: String(titulo ?? "").trim(),
    classificacao: String(classificacao ?? "").trim(),
    cefr: String(cefr ?? "").trim(),
    tipoCertificado: String(tipoCertificado ?? "").trim(),
    concluido: false,
    linkCertificado: null,
    dataConclusao: "",
    metas: []
  };
  return ordenarNiveisIdioma([...niveis, novoNivel]);
}

export function editarNivelIdioma(idioma, nivelId, dados) {
  const niveis = clonarNiveisIdioma(idioma?.niveis);
  const alvo = niveis.find((n) => n.id === nivelId);
  if (!alvo) return niveis;

  if (typeof dados.titulo === "string" && dados.titulo.trim()) {
    alvo.titulo = dados.titulo.trim();
  }
  if (dados.tipoCertificado !== undefined) {
    alvo.tipoCertificado = String(dados.tipoCertificado ?? "").trim();
  }
  if (dados.linkCertificado !== undefined) {
    alvo.linkCertificado = dados.linkCertificado || null;
  }
  if (dados.dataConclusao !== undefined) {
    alvo.dataConclusao = String(dados.dataConclusao ?? "").trim();
  }

  return ordenarNiveisIdioma(niveis);
}

export function excluirNivelIdioma(idioma, nivelId) {
  return ordenarNiveisIdioma(
    clonarNiveisIdioma(idioma?.niveis).filter((n) => n.id !== nivelId)
  );
}

/**
 * Alterna manualmente a conclusao de um nivel (se tiver metas internas, propaga para todas).
 */
export function alternarNivelIdioma(idioma, nivelId, concluido) {
  const niveis = clonarNiveisIdioma(idioma?.niveis);
  const alvo = niveis.find((n) => n.id === nivelId);
  if (!alvo) return niveis;

  const novoEstado = Boolean(concluido);
  alvo.concluido = novoEstado;
  if (alvo.metas.length > 0) {
    alvo.metas.forEach((m) => {
      m.concluido = novoEstado;
    });
  }
  return ordenarNiveisIdioma(niveis);
}

/**
 * Adiciona uma meta interna ao nivel (reabre o nivel se ele estava concluido).
 */
export function adicionarMetaNivel(idioma, nivelId, tituloMeta) {
  const limpo = String(tituloMeta ?? "").trim();
  const niveis = clonarNiveisIdioma(idioma?.niveis);
  if (!limpo) return niveis;

  const alvo = niveis.find((n) => n.id === nivelId);
  if (!alvo) return niveis;

  alvo.metas.push({
    id: gerarId(),
    titulo: limpo,
    concluido: false
  });
  alvo.concluido = false;
  return ordenarNiveisIdioma(niveis);
}

/**
 * Marca ou desmarca uma meta interna do nivel.
 * Quando todas as metas estiverem concluidas, conclui o nivel automaticamente; desmarcar reabre.
 */
export function alternarMetaNivel(idioma, nivelId, metaId, concluido) {
  const niveis = clonarNiveisIdioma(idioma?.niveis);
  const alvo = niveis.find((n) => n.id === nivelId);
  const meta = alvo?.metas.find((m) => m.id === metaId);
  if (!alvo || !meta) return niveis;

  meta.concluido = Boolean(concluido);
  if (alvo.metas.length > 0) {
    alvo.concluido = alvo.metas.every((m) => m.concluido);
  }
  return ordenarNiveisIdioma(niveis);
}

export function editarMetaNivel(idioma, nivelId, metaId, novoTitulo) {
  const limpo = String(novoTitulo ?? "").trim();
  const niveis = clonarNiveisIdioma(idioma?.niveis);
  if (!limpo) return niveis;

  const alvo = niveis.find((n) => n.id === nivelId);
  const meta = alvo?.metas.find((m) => m.id === metaId);
  if (meta) {
    meta.titulo = limpo;
  }
  return ordenarNiveisIdioma(niveis);
}

export function excluirMetaNivel(idioma, nivelId, metaId) {
  const niveis = clonarNiveisIdioma(idioma?.niveis);
  const alvo = niveis.find((n) => n.id === nivelId);
  if (!alvo) return niveis;

  alvo.metas = alvo.metas.filter((m) => m.id !== metaId);
  if (alvo.metas.length > 0) {
    alvo.concluido = alvo.metas.every((m) => m.concluido);
  }
  return ordenarNiveisIdioma(niveis);
}

/**
 * Soma minutos estudados em todos os idiomas.
 */
export function somarMinutosTodosIdiomas(logs) {
  return (Array.isArray(logs) ? logs : [])
    .filter((log) => log.tipo === "idioma")
    .reduce((soma, log) => soma + (Number(log.duracaoMinutos) || 0), 0);
}

/**
 * Normaliza o objeto cronograma garantindo minutosPorDia inteiro >= 0 e diasSemana validos (0..6).
 */
export function normalizarCronograma(cronograma) {
  const minutosPorDia = Math.max(0, Math.round(Number(cronograma?.minutosPorDia) || 0));
  const diasBrutos = Array.isArray(cronograma?.diasSemana) ? cronograma.diasSemana : [];
  const ordemValida = new Set(DIAS_SEMANA.map((d) => d.valor));
  const diasUnicos = Array.from(
    new Set(diasBrutos.map((d) => Number(d)).filter((d) => ordemValida.has(d)))
  );

  // Ordena conforme DIAS_SEMANA (Seg -> Dom)
  const indicePorDia = new Map(DIAS_SEMANA.map((d, idx) => [d.valor, idx]));
  diasUnicos.sort((a, b) => indicePorDia.get(a) - indicePorDia.get(b));

  return {
    minutosPorDia,
    diasSemana: diasUnicos
  };
}

/**
 * Indica se o cronograma possui meta de tempo > 0 e ao menos um dia selecionado.
 */
export function cronogramaEstaDefinido(cronograma) {
  const norm = normalizarCronograma(cronograma);
  return norm.minutosPorDia > 0 && norm.diasSemana.length > 0;
}

/**
 * Retorna um resumo legivel do cronograma (ex.: "1h 30m/dia · Seg, Qua, Sex") ou null se vazio.
 */
export function formatarResumoCronograma(cronograma) {
  const norm = normalizarCronograma(cronograma);
  if (norm.minutosPorDia <= 0 || norm.diasSemana.length === 0) {
    return null;
  }

  const mapaSigla = new Map(DIAS_SEMANA.map((d) => [d.valor, d.sigla]));
  const siglas = norm.diasSemana.map((d) => mapaSigla.get(d)).join(", ");
  return `${formatarMinutos(norm.minutosPorDia)}/dia · ${siglas}`;
}

/**
 * Monta a grade semanal de cronograma para as disciplinas de um semestre.
 * Retorna uma lista de 7 dias (Seg a Dom) com as disciplinas planejadas e o total de minutos do dia.
 */
export function construirCronogramaSemanal(disciplinas) {
  const lista = Array.isArray(disciplinas) ? disciplinas : [];

  return DIAS_SEMANA.map((dia) => {
    const itensDoDia = lista
      .filter((disc) => {
        const norm = normalizarCronograma(disc.cronograma);
        return norm.minutosPorDia > 0 && norm.diasSemana.includes(dia.valor);
      })
      .map((disc) => ({
        id: disc.id,
        titulo: disc.titulo,
        minutosPorDia: normalizarCronograma(disc.cronograma).minutosPorDia,
        finalizado: disc.status === "finalizado"
      }))
      .sort((a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"));

    const totalMinutos = itensDoDia.reduce((soma, item) => soma + item.minutosPorDia, 0);

    return {
      dia,
      itens: itensDoDia,
      totalMinutos
    };
  });
}
