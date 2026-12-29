// Integracao com a API do Gemini via Firebase AI Logic (Fase 4)
// Nenhuma chave fixa de API e usada no codigo: toda chamada passa pelo SDK oficial Firebase AI Logic.
import {
  getGenerativeModel,
  Schema
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js";
import { ai } from "./firebase-config.js";
import {
  DIAS_SEMANA,
  formatarDataBR,
  formatarDataDiaMes,
  formatarMinutos,
  gerarId,
  hojeISO,
  normalizarCronograma
} from "./logic.js";

export const LIMITE_CARACTERES_PLANO = 15000;
export const MODELO_GEMINI = "gemini-3.5-flash-lite";

// Schema obrigatorio de saida estruturada: { temas: [{ titulo: string, modulos: string[] }] }
const planoEstudosSchema = Schema.object({
  properties: {
    temas: Schema.array({
      items: Schema.object({
        properties: {
          titulo: Schema.string(),
          modulos: Schema.array({
            items: Schema.string()
          })
        }
      })
    })
  }
});

/**
 * Monta o System Prompt fixo adaptando o vocabulario para Disciplina (Modulos) ou Curso (Aulas).
 */
function criarSystemInstruction(tipo) {
  const unidadePlural = tipo === "curso" ? "Aulas" : "Modulos";
  const unidadeSingular = tipo === "curso" ? "aula" : "modulo";
  const contexto = tipo === "curso" ? "curso complementar" : "disciplina de faculdade";

  return [
    `Voce e um organizador curricular objetivo especializado em estruturar planos de estudo de ${contexto}.`,
    `Sua tarefa e dividir o conteudo fornecido pelo usuario em Temas em ordem logica de estudo e quebrar cada tema em ${unidadePlural} curtos, claros e acionaveis.`,
    "Regras obrigatorias:",
    "- Use EXCLUSIVAMENTE informacoes presentes no texto fornecido. NAO invente conteudos, topicos ou bibliografias que nao estejam no texto.",
    `- Cada item do campo 'modulos' deve representar uma ${unidadeSingular} objetiva com titulo curto.`,
    "- Mantenha o idioma original do texto (preferencialmente portugues).",
    "- Retorne exclusivamente o JSON valido no schema especificado, sem explicacoes extras."
  ].join("\n");
}

/**
 * Valida e transforma o JSON retornado pelo modelo em temas prontos para a Previa Editavel,
 * gerando id unico (crypto.randomUUID) e concluido: false para cada tema e modulo.
 */
function posProcessarTemas(respostaJson) {
  if (!respostaJson || !Array.isArray(respostaJson.temas)) {
    throw new Error("A IA retornou um formato inesperado sem a lista de temas.");
  }

  const temasNormalizados = respostaJson.temas
    .map((temaBruto) => {
      const tituloTema = String(temaBruto?.titulo ?? "").trim();
      if (!tituloTema) return null;

      const modulosBrutos = Array.isArray(temaBruto.modulos) ? temaBruto.modulos : [];
      const modulos = modulosBrutos
        .map((m) => String(m ?? "").trim())
        .filter(Boolean)
        .map((tituloModulo) => ({
          id: gerarId(),
          titulo: tituloModulo,
          concluido: false
        }));

      return {
        id: gerarId(),
        titulo: tituloTema,
        concluido: false,
        modulos
      };
    })
    .filter(Boolean);

  if (temasNormalizados.length === 0) {
    throw new Error("Nao foi possivel extrair temas validos do texto fornecido.");
  }

  return temasNormalizados;
}

/**
 * Envia o plano de ensino para o Gemini via Firebase AI Logic e retorna os temas estruturados.
 */
export async function organizarPlanoComIA({ tipo, titulo, planoTexto }) {
  const textoLimpo = String(planoTexto ?? "").trim();

  if (!textoLimpo) {
    throw new Error("Cole o texto do plano de ensino antes de organizar com IA.");
  }

  if (textoLimpo.length > LIMITE_CARACTERES_PLANO) {
    throw new Error(
      `O texto possui ${textoLimpo.length.toLocaleString("pt-BR")} caracteres e excede o limite de ${LIMITE_CARACTERES_PLANO.toLocaleString("pt-BR")} caracteres.`
    );
  }

  const model = getGenerativeModel(ai, {
    model: MODELO_GEMINI,
    systemInstruction: criarSystemInstruction(tipo),
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: planoEstudosSchema,
      temperature: 0.2
    }
  });

  const labelTipo = tipo === "curso" ? "Curso" : "Disciplina";
  const promptUsuario = [
    `${labelTipo}: ${titulo}`,
    "",
    "Organize o plano de ensino abaixo em temas e modulos/aulas conforme as instrucoes:",
    "---",
    textoLimpo,
    "---"
  ].join("\n");

  const resultado = await model.generateContent(promptUsuario);
  const textoResposta = resultado?.response?.text?.();

  if (!textoResposta) {
    throw new Error("A IA nao retornou conteudo. Tente novamente ou cadastre os temas manualmente.");
  }

  let parsed;
  try {
    parsed = JSON.parse(textoResposta);
  } catch {
    throw new Error("A resposta da IA nao veio em JSON valido. Tente novamente.");
  }

  return posProcessarTemas(parsed);
}

// Schema obrigatorio de saida estruturada para sugestao de cronograma orientada a prazo
const sugestaoCronogramaSchema = Schema.object({
  properties: {
    diasSemana: Schema.array({
      items: Schema.number()
    }),
    metaDiariaMinutos: Schema.number(),
    totalSemanalTexto: Schema.string(),
    duracaoPlanoTexto: Schema.string(),
    ritmoSugerido: Schema.string(),
    justificativa: Schema.string(),
    alertaPrazo: Schema.string()
  }
});

/**
 * Solicita ao Gemini (via Firebase AI Logic) uma sugestao de cronograma orientada a prazo
 * para uma disciplina da Faculdade (modelo EAD / prazo de conclusao).
 */
export async function sugerirCronogramaComIA({
  titulo,
  modulosPendentes,
  totalModulos,
  diasCorridos,
  dataAlvo,
  semanasEstimadas,
  avaliacoesFuturas = [],
  diasPreferenciais = [],
  dataInicioSemestre = null,
  diasParaInicioSemestre = 0
}) {
  const dias = Math.max(1, Math.round(Number(diasCorridos) || 0));
  if (!dataAlvo) {
    throw new Error("Informe uma data desejada de conclusão válida.");
  }

  const mapaNomeDia = new Map(DIAS_SEMANA.map((d) => [d.valor, `${d.nome} (${d.valor})`]));
  const textoPreferenciais =
    Array.isArray(diasPreferenciais) && diasPreferenciais.length > 0
      ? diasPreferenciais.map((d) => mapaNomeDia.get(Number(d)) || String(d)).join(", ")
      : "Nenhum dia fixo informado (escolha a melhor distribuição de dias dentro do prazo)";

  const textoAvaliacoes =
    Array.isArray(avaliacoesFuturas) && avaliacoesFuturas.length > 0
      ? avaliacoesFuturas
          .map((av) => `- ${av.tipo} em ${formatarDataDiaMes(av.data)} (${av.data})`)
          .join("\n")
      : "Nenhuma avaliação futura cadastrada.";

  let situacaoModulos;
  if (totalModulos <= 0) {
    situacaoModulos =
      "Nenhum módulo cadastrado ainda. Sugira um plano realista de estudo inicial e revisão dentro do prazo.";
  } else if (modulosPendentes <= 0) {
    situacaoModulos = `Todos os ${totalModulos} módulos já foram concluídos. Sugira um plano realista de revisão focada para consolidar o conteúdo e preparar para avaliações até a data-alvo.`;
  } else {
    situacaoModulos = `${modulosPendentes} módulos pendentes de um total de ${totalModulos} módulos cadastrados.`;
  }

  const systemInstruction = [
    "Você é um orientador de estudos universitários (ensino EAD/híbrido) objetivo, realista e prático.",
    "Sua tarefa é sugerir um cronograma de estudos para UMA disciplina de faculdade orientado ao prazo de conclusão desejado pelo estudante.",
    "Regras obrigatórias:",
    "- Use a numeração de dias da semana: 0=Domingo, 1=Segunda, 2=Terça, 3=Quarta, 4=Quinta, 5=Sexta, 6=Sábado.",
    "- Retorne diasSemana como um array de números inteiros únicos entre 0 e 6.",
    "- Se o estudante informou dias disponíveis na semana, priorize usar esses dias (ou um subconjunto coerente deles).",
    "- Retorne metaDiariaMinutos como número inteiro positivo (preferencialmente múltiplos de 15 minutos, ex.: 45, 60, 90, 120) coerente com o prazo e a carga de módulos.",
    "- Retorne totalSemanalTexto no formato curto em português (ex.: '10h 30m/semana').",
    "- Retorne duracaoPlanoTexto resumindo o prazo (ex.: '10 dias corridos — cerca de 2 semanas, até 15/12').",
    "- Retorne ritmoSugerido indicando o ritmo prático por dia de estudo (ex.: 'média de 2 a 3 módulos por dia de estudo' ou ritmo de revisão se não houver módulos pendentes).",
    "- Retorne justificativa com UMA frase curta e prática em português explicando a distribuição.",
    "- Retorne alertaPrazo avisando de forma realista se o prazo estiver muito apertado para a quantidade de módulos pendentes; se o prazo estiver confortável, retorne uma string vazia ''.",
    "- Retorne exclusivamente o JSON válido conforme o schema."
  ].join("\n");

  const linhasInicioSemestre =
    dataInicioSemestre && diasParaInicioSemestre > 0
      ? [
          `Início das aulas do semestre: ${formatarDataBR(dataInicioSemestre)} (${dataInicioSemestre}, daqui a ${diasParaInicioSemestre} ${diasParaInicioSemestre === 1 ? "dia" : "dias"}). Considere essa data de início ao planejar o ritmo e o alerta de prazo.`
        ]
      : [];

  const promptUsuario = [
    `Data de hoje: ${hojeISO()}`,
    `Disciplina: ${titulo}`,
    `Situação do conteúdo: ${situacaoModulos}`,
    ...linhasInicioSemestre,
    `Prazo desejado: ${dias} dias corridos (cerca de ${semanasEstimadas} semana(s)), até ${formatarDataDiaMes(dataAlvo)} (${dataAlvo})`,
    `Dias disponíveis na semana: ${textoPreferenciais}`,
    "Avaliações futuras cadastradas:",
    textoAvaliacoes
  ].join("\n");

  const model = getGenerativeModel(ai, {
    model: MODELO_GEMINI,
    systemInstruction,
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: sugestaoCronogramaSchema,
      temperature: 0.3
    }
  });

  const resultado = await model.generateContent(promptUsuario);
  const textoResposta = resultado?.response?.text?.();

  if (!textoResposta) {
    throw new Error("A IA não retornou uma sugestão. Tente novamente.");
  }

  let parsed;
  try {
    parsed = JSON.parse(textoResposta);
  } catch {
    throw new Error("A resposta da IA não veio em formato JSON válido. Tente novamente.");
  }

  const normalizado = normalizarCronograma({
    minutosPorDia: parsed?.metaDiariaMinutos,
    diasSemana: parsed?.diasSemana
  });

  if (normalizado.diasSemana.length === 0 || normalizado.minutosPorDia <= 0) {
    throw new Error("A IA retornou um cronograma incompleto. Tente novamente.");
  }

  const totalSemanalMin = normalizado.minutosPorDia * normalizado.diasSemana.length;
  const textoSemanas =
    semanasEstimadas === 1 ? "cerca de 1 semana" : `cerca de ${semanasEstimadas} semanas`;

  const totalSemanalTexto =
    String(parsed?.totalSemanalTexto ?? "").trim() ||
    `${formatarMinutos(totalSemanalMin)}/semana`;

  const duracaoPlanoTexto =
    String(parsed?.duracaoPlanoTexto ?? "").trim() ||
    `${dias} ${dias === 1 ? "dia corrido" : "dias corridos"} — ${textoSemanas}, até ${formatarDataDiaMes(dataAlvo)}`;

  const ritmoSugerido =
    String(parsed?.ritmoSugerido ?? "").trim() ||
    (modulosPendentes > 0
      ? "Avanço contínuo pelos módulos pendentes em cada dia de estudo."
      : "Sessões focadas em revisão e fixação do conteúdo.");

  const justificativa =
    String(parsed?.justificativa ?? "").trim() ||
    "Distribuição equilibrada para cumprir o prazo desejado com constância.";

  const alertaPrazo = String(parsed?.alertaPrazo ?? "").trim();

  return {
    diasSemana: normalizado.diasSemana,
    metaDiariaMinutos: normalizado.minutosPorDia,
    minutosPorDia: normalizado.minutosPorDia,
    totalSemanalTexto,
    duracaoPlanoTexto,
    ritmoSugerido,
    justificativa,
    alertaPrazo
  };
}

/**
 * Traduz erros da chamada de IA para mensagens claras, reforçando que o texto colado permanece intacto.
 */
export function traduzirErroIA(erro, opcoes = {}) {
  const manterTexto = opcoes?.manterTexto !== false;
  const msg = String(erro?.message || "");
  const msgLower = msg.toLowerCase();
  const sufixoTexto = manterTexto
    ? " Seu texto foi mantido intacto na tela."
    : "";

  if (
    msgLower.includes("429") ||
    msgLower.includes("quota") ||
    msgLower.includes("resource_exhausted") ||
    msgLower.includes("rate limit")
  ) {
    return `Limite gratuito da API do Gemini atingido no momento. Aguarde alguns instantes e tente novamente.${sufixoTexto}`;
  }

  if (
    msgLower.includes("network") ||
    msgLower.includes("failed to fetch") ||
    msgLower.includes("offline")
  ) {
    return `Sem conexão com a internet para consultar a IA.${sufixoTexto}`;
  }

  if (
    msgLower.includes("403") ||
    msgLower.includes("not enabled") ||
    msgLower.includes("permission") ||
    msgLower.includes("api has not been used")
  ) {
    return `O serviço Firebase AI Logic não está autorizado ou habilitado neste projeto.${sufixoTexto}`;
  }

  if (msg) {
    return `${msg}${sufixoTexto}`;
  }

  return `Não foi possível consultar a IA agora.${sufixoTexto}`;
}
