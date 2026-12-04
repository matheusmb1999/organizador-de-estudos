// Integracao com a API do Gemini via Firebase AI Logic (Fase 4)
// Nenhuma chave fixa de API e usada no codigo: toda chamada passa pelo SDK oficial Firebase AI Logic.
import {
  getGenerativeModel,
  Schema
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js";
import { ai } from "./firebase-config.js";
import { gerarId } from "./logic.js";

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

/**
 * Traduz erros da chamada de IA para mensagens claras, reforçando que o texto colado permanece intacto.
 */
export function traduzirErroIA(erro) {
  const msg = String(erro?.message || "");
  const msgLower = msg.toLowerCase();

  if (
    msgLower.includes("429") ||
    msgLower.includes("quota") ||
    msgLower.includes("resource_exhausted") ||
    msgLower.includes("rate limit")
  ) {
    return "Limite gratuito da API do Gemini atingido no momento. Seu texto foi mantido intacto: aguarde alguns instantes para tentar novamente ou cadastre os temas manualmente.";
  }

  if (
    msgLower.includes("network") ||
    msgLower.includes("failed to fetch") ||
    msgLower.includes("offline")
  ) {
    return "Sem conexao com a internet para consultar a IA. Seu texto foi mantido intacto para tentar novamente depois ou cadastrar manualmente.";
  }

  if (
    msgLower.includes("403") ||
    msgLower.includes("not enabled") ||
    msgLower.includes("permission") ||
    msgLower.includes("api has not been used")
  ) {
    return "O servico Firebase AI Logic (Gemini Developer API) nao esta habilitado ou autorizado neste projeto Firebase. Verifique no Firebase Console > AI Logic. Seu texto foi mantido intacto.";
  }

  if (msg) {
    return `${msg} Seu texto foi mantido intacto na tela.`;
  }

  return "Nao foi possivel organizar o plano com IA agora. Seu texto foi mantido intacto e voce pode continuar manualmente.";
}
