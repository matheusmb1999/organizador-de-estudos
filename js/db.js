// Operacoes de leitura e escrita no Cloud Firestore
// Fase 1: validacao basica de acesso ao documento users/{uid}/settings/preferences
import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { db } from "./firebase-config.js";

/**
 * Retorna a referencia do documento de preferencias do usuario.
 * Caminho: users/{uid}/settings/preferences
 */
function getPreferencesRef(uid) {
  return doc(db, "users", uid, "settings", "preferences");
}

/**
 * Grava um registro de teste em users/{uid}/settings/preferences.
 * Usa { merge: true } para preservar campos existentes (como activeSemesterId e ultimoBackupEm).
 */
export async function testarEscritaPreferencias(uid) {
  const ref = getPreferencesRef(uid);
  const payload = {
    activeSemesterId: null,
    ultimoBackupEm: null,
    testeConexaoFase1: {
      status: "ok",
      mensagem: "Escrita validada com sucesso na Fase 1.",
      atualizadoEm: serverTimestamp()
    }
  };

  await setDoc(ref, payload, { merge: true });
  return ref.path;
}

/**
 * Le o documento users/{uid}/settings/preferences e retorna seus dados e origem (servidor ou cache offline).
 */
export async function testarLeituraPreferencias(uid) {
  const ref = getPreferencesRef(uid);
  const snapshot = await getDoc(ref);

  return {
    caminho: ref.path,
    existe: snapshot.exists(),
    origem: snapshot.metadata.fromCache ? "cache offline" : "servidor Firestore",
    dados: snapshot.exists() ? snapshot.data() : null
  };
}

/**
 * Traduz erros comuns do Firestore para mensagens amigaveis.
 */
export function traduzirErroFirestore(erro) {
  switch (erro?.code) {
    case "permission-denied":
      return "Acesso negado pelas regras de seguranca do Firestore. Verifique se o e-mail logado e o autorizado e se as firestore.rules foram publicadas.";
    case "unavailable":
      return "Servico indisponivel no momento. Verifique sua conexao com a internet.";
    default:
      return `Erro no Firestore (${erro?.code || "desconhecido"}): ${erro?.message || ""}`;
  }
}
