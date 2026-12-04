// Integracao com a API do Gemini via Firebase AI Logic (Fase 4)
// Nenhuma chave fixa de API e usada no codigo: toda chamada passa pelo SDK oficial Firebase AI Logic.
import {
  getGenerativeModel,
  Schema
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js";
import { ai } from "./firebase-config.js";
import {
  DIAS_SEMANA,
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

// Schema obrigatorio de saida estruturada para sugestao de cronograma semanal
const sugestaoCronogramaSchema = Schema.object({
  properties: {
    diasSemana: Schema.array({
      items: Schema.number()
    }),
    minutosPorDia: Schema.number(),
    justificativa: Schema.string()
  }
});

/**
 * Solicita ao Gemini (via Firebase AI Logic) uma sugestao de cronograma semanal
 * para uma disciplina da Faculdade, retornando diasSemana, minutosPorDia e justificativa.
 */
export async function sugerirCronogramaComIA({
  titulo,
  modulosPendentes,
  totalModulos,
  avaliacoesFuturas = [],
  minutosSemanais,
  diasPreferenciais = []
}) {
  const totalMinSemana = Math.round(Number(minutosSemanais) || 0);
  if (totalMinSemana <= 0) {
    throw new Error("Informe um tempo semanal disponível maior que zero.");
  }

  const mapaNomeDia = new Map(DIAS_SEMANA.map((d) => [d.valor, `${d.nome} (${d.valor})`]));
  const textoPreferenciais =
    Array.isArray(diasPreferenciais) && diasPreferenciais.length > 0
      ? diasPreferenciais.map((d) => mapaNomeDia.get(Number(d)) || String(d)).join(", ")
      : "Nenhum dia fixo informado (escolha os melhores dias espaçados na semana)";

  const textoAvaliacoes =
    Array.isArray(avaliacoesFuturas) && avaliacoesFuturas.length > 0
      ? avaliacoesFuturas
          .map((av) => `- ${av.tipo} em ${formatarDataDiaMes(av.data)} (${av.data})`)
          .join("\n")
      : "Nenhuma avaliação futura cadastrada.";

  const systemInstruction = [
    "Você é um orientador de estudos universitários objetivo e prático.",
    "Sua tarefa é sugerir um cronograma semanal realista de estudo para UMA disciplina de faculdade.",
    "Regras obrigatórias:",
    "- Use a numeração de dias da semana: 0=Domingo, 1=Segunda, 2=Terça, 3=Quarta, 4=Quinta, 5=Sexta, 6=Sábado.",
    "- Retorne diasSemana como um array de números inteiros únicos entre 0 e 6.",
    "- Se o usuário informou dias preferenciais, priorize usar esses dias (ou um subconjunto coerente deles).",
    "- Retorne minutosPorDia como número inteiro positivo (preferencialmente múltiplos de 5 ou 15 minutos) de modo que (diasSemana.length * minutosPorDia) fique próximo das horas semanais informadas.",
    "- Retorne justificativa com UMA frase curta e direta em português (máximo 220 caracteres) explicando a distribuição.",
    "- Retorne exclusivamente o JSON válido conforme o schema."
  ].join("\n");

  const promptUsuario = [
    `Data de hoje: ${hojeISO()}`,
    `Disciplina: ${titulo}`,
    `Módulos pendentes: ${modulosPendentes} (de ${totalModulos} cadastrados)`,
    `Tempo semanal disponível: ${formatarMinutos(totalMinSemana)} (${totalMinSemana} minutos por semana)`,
    `Dias preferenciais: ${textoPreferenciais}`,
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
    minutosPorDia: parsed?.minutosPorDia,
    diasSemana: parsed?.diasSemana
  });

  if (normalizado.diasSemana.length === 0 || normalizado.minutosPorDia <= 0) {
    throw new Error("A IA retornou um cronograma incompleto. Tente novamente.");
  }

  const justificativa =
    String(parsed?.justificativa ?? "").trim() ||
    "Distribuição equilibrada para manter constância nos estudos ao longo da semana.";

  return {
    diasSemana: normalizado.diasSemana,
    minutosPorDia: normalizado.minutosPorDia,
    justificativa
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
