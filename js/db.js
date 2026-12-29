// Operacoes de leitura e escrita no Cloud Firestore
// Consultas simples por colecao (sem indices compostos); filtros e ordenacoes ficam no JS.
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "./firebase-config.js";

// --- Referencias de caminho ---

function preferencesRef(uid) {
  return doc(db, "users", uid, "settings", "preferences");
}

function semestersCol(uid) {
  return collection(db, "users", uid, "semesters");
}

function semesterRef(uid, semesterId) {
  return doc(db, "users", uid, "semesters", semesterId);
}

function studyItemsCol(uid) {
  return collection(db, "users", uid, "studyItems");
}

function studyItemRef(uid, itemId) {
  return doc(db, "users", uid, "studyItems", itemId);
}

function studyLogsCol(uid) {
  return collection(db, "users", uid, "studyLogs");
}

function studyLogRef(uid, logId) {
  return doc(db, "users", uid, "studyLogs", logId);
}

function languagesCol(uid) {
  return collection(db, "users", uid, "languages");
}

function languageRef(uid, languageId) {
  return doc(db, "users", uid, "languages", languageId);
}

// --- Preferencias (users/{uid}/settings/preferences) ---

export async function carregarPreferencias(uid) {
  const snapshot = await getDoc(preferencesRef(uid));
  if (!snapshot.exists()) {
    return { activeSemesterId: null };
  }
  const dados = snapshot.data();
  return {
    activeSemesterId: dados.activeSemesterId ?? null
  };
}

export async function salvarPreferencias(uid, dadosParciais) {
  await setDoc(preferencesRef(uid), dadosParciais, { merge: true });
}

// --- Semestres (users/{uid}/semesters) ---

export async function listarSemestres(uid) {
  const snapshot = await getDocs(semestersCol(uid));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function criarSemestre(
  uid,
  { nome, dataInicio = "", dataFim = "", status = "ativo", datasImportantes = [] }
) {
  const payload = {
    nome: nome.trim(),
    dataInicio: dataInicio || "",
    dataFim: dataFim || "",
    status,
    datasImportantes: Array.isArray(datasImportantes) ? datasImportantes : [],
    criadoEm: serverTimestamp()
  };
  const docRef = await addDoc(semestersCol(uid), payload);
  return {
    id: docRef.id,
    nome: payload.nome,
    dataInicio: payload.dataInicio,
    dataFim: payload.dataFim,
    status: payload.status,
    datasImportantes: payload.datasImportantes
  };
}

export async function atualizarSemestre(uid, semesterId, dados) {
  await updateDoc(semesterRef(uid, semesterId), dados);
}

export async function excluirSemestre(uid, semesterId) {
  await deleteDoc(semesterRef(uid, semesterId));
}

// --- Itens de Estudo: Disciplinas e Cursos (users/{uid}/studyItems) ---

export async function listarItensEstudo(uid) {
  const snapshot = await getDocs(studyItemsCol(uid));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function criarItemEstudo(
  uid,
  {
    tipo,
    titulo,
    semesterId = null,
    notebookUrl = null,
    instituicao = null,
    cargaHorariaOficial = null,
    linkCertificado = null
  }
) {
  const isCurso = tipo === "curso";
  const payload = {
    tipo,
    titulo: titulo.trim(),
    semesterId: tipo === "faculdade" ? semesterId : null,
    status: "em_andamento",
    anoConclusao: null,
    notebookUrl: notebookUrl || null,
    ...(isCurso
      ? {
          instituicao: instituicao ? String(instituicao).trim() : null,
          cargaHorariaOficial: cargaHorariaOficial ? String(cargaHorariaOficial).trim() : null,
          linkCertificado: linkCertificado || null
        }
      : {
          avaliacoes: []
        }),
    cronograma: {
      minutosPorDia: 0,
      diasSemana: []
    },
    temas: [],
    criadoEm: serverTimestamp(),
    atualizadoEm: serverTimestamp()
  };
  const docRef = await addDoc(studyItemsCol(uid), payload);
  return {
    id: docRef.id,
    tipo: payload.tipo,
    titulo: payload.titulo,
    semesterId: payload.semesterId,
    status: payload.status,
    anoConclusao: null,
    notebookUrl: payload.notebookUrl,
    ...(isCurso
      ? {
          instituicao: payload.instituicao,
          cargaHorariaOficial: payload.cargaHorariaOficial,
          linkCertificado: payload.linkCertificado
        }
      : {
          avaliacoes: []
        }),
    cronograma: payload.cronograma,
    temas: [],
    criadoEm: { toDate: () => new Date() }
  };
}

export async function atualizarItemEstudo(uid, itemId, dados) {
  await updateDoc(studyItemRef(uid, itemId), {
    ...dados,
    atualizadoEm: serverTimestamp()
  });
}

export async function excluirItemEstudo(uid, itemId) {
  await deleteDoc(studyItemRef(uid, itemId));
}

// --- Registros de Horas (users/{uid}/studyLogs) ---

export async function listarLogsEstudo(uid) {
  const snapshot = await getDocs(studyLogsCol(uid));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function criarLogEstudo(
  uid,
  { tipo, itemId, semesterId = null, ano, data, duracaoMinutos }
) {
  const payload = {
    tipo,
    itemId,
    semesterId: tipo === "faculdade" ? semesterId : null,
    ano: Number(ano),
    data,
    duracaoMinutos: Math.round(Number(duracaoMinutos)),
    criadoEm: serverTimestamp()
  };
  const docRef = await addDoc(studyLogsCol(uid), payload);
  return {
    id: docRef.id,
    ...payload,
    criadoEm: { toMillis: () => Date.now() }
  };
}

export async function excluirLogEstudo(uid, logId) {
  await deleteDoc(studyLogRef(uid, logId));
}

// --- Idiomas (users/{uid}/languages) ---

export async function listarIdiomas(uid) {
  const snapshot = await getDocs(languagesCol(uid));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function criarIdioma(
  uid,
  { nome, plataforma = null, estrutura = "open_english", niveis = [] }
) {
  const payload = {
    nome: nome.trim(),
    plataforma: plataforma ? String(plataforma).trim() : null,
    estrutura,
    notebookUrl: null,
    niveis: Array.isArray(niveis) ? niveis : [],
    criadoEm: serverTimestamp(),
    atualizadoEm: serverTimestamp()
  };
  const docRef = await addDoc(languagesCol(uid), payload);
  return {
    id: docRef.id,
    nome: payload.nome,
    plataforma: payload.plataforma,
    estrutura: payload.estrutura,
    notebookUrl: null,
    niveis: payload.niveis,
    criadoEm: { toDate: () => new Date() }
  };
}

export async function atualizarIdioma(uid, languageId, dados) {
  await updateDoc(languageRef(uid, languageId), {
    ...dados,
    atualizadoEm: serverTimestamp()
  });
}

export async function excluirIdioma(uid, languageId) {
  await deleteDoc(languageRef(uid, languageId));
}

// --- Carga inicial consolidada ---

export async function carregarDadosUsuario(uid) {
  const [preferences, semesters, studyItems, studyLogs, languages] = await Promise.all([
    carregarPreferencias(uid),
    listarSemestres(uid),
    listarItensEstudo(uid),
    listarLogsEstudo(uid),
    listarIdiomas(uid)
  ]);

  return { preferences, semesters, studyItems, studyLogs, languages };
}

/**
 * Traduz erros comuns do Firestore para mensagens amigaveis.
 */
export function traduzirErroFirestore(erro) {
  switch (erro?.code) {
    case "permission-denied":
      return "Acesso negado pelas regras de segurança do Firestore. Verifique se o e-mail logado é o autorizado e se as firestore.rules foram publicadas.";
    case "unavailable":
      return "Serviço indisponível no momento. Verifique sua conexão com a internet.";
    default:
      return `Erro no Firestore (${erro?.code || "desconhecido"}): ${erro?.message || ""}`;
  }
}
