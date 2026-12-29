// Exportacao, validacao e restauracao de backup completo em JSON (Fase 3)
import {
  collection,
  doc,
  getDocs,
  serverTimestamp,
  Timestamp,
  writeBatch
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "./firebase-config.js";
import { carregarDadosUsuario, salvarPreferencias } from "./db.js";
import { hojeISO, ordenarAvaliacoes, ordenarDatasImportantes } from "./logic.js";

const VERSAO_BACKUP = 1;
const LIMITE_OPERACOES_LOTE = 400; // Margem segura abaixo do limite de 500 do Firestore

/**
 * Converte recursivamente Timestamps do Firestore em strings ISO para serializacao limpa em JSON.
 */
function serializarValorParaJson(valor) {
  if (valor === null || valor === undefined) return valor;

  if (typeof valor?.toDate === "function") {
    return valor.toDate().toISOString();
  }

  if (Array.isArray(valor)) {
    return valor.map(serializarValorParaJson);
  }

  if (typeof valor === "object") {
    const resultado = {};
    for (const [chave, item] of Object.entries(valor)) {
      resultado[chave] = serializarValorParaJson(item);
    }
    return resultado;
  }

  return valor;
}

/**
 * Converte uma string ISO de data para Timestamp do Firestore, se valida.
 */
function converterParaTimestampSePossivel(valor) {
  if (!valor) return null;
  if (typeof valor?.toDate === "function") return valor;
  if (typeof valor === "string") {
    const data = new Date(valor);
    if (!Number.isNaN(data.getTime())) {
      return Timestamp.fromDate(data);
    }
  }
  return null;
}

/**
 * Formata o valor de ultimoBackupEm (Timestamp, Date ou string ISO) para exibicao em pt-BR.
 */
export function formatarDataHoraBackup(ultimoBackupEm) {
  if (!ultimoBackupEm) return "Nenhum backup realizado ainda";

  let data = null;
  if (typeof ultimoBackupEm?.toDate === "function") {
    data = ultimoBackupEm.toDate();
  } else if (ultimoBackupEm instanceof Date) {
    data = ultimoBackupEm;
  } else if (typeof ultimoBackupEm === "string") {
    data = new Date(ultimoBackupEm);
  }

  if (!data || Number.isNaN(data.getTime())) {
    return "Nenhum backup realizado ainda";
  }

  return data.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

/**
 * Executa uma lista de operacoes de escrita/exclusao divididas em lotes seguros de writeBatch.
 */
async function executarEmLotes(operacoes) {
  for (let i = 0; i < operacoes.length; i += LIMITE_OPERACOES_LOTE) {
    const fatia = operacoes.slice(i, i + LIMITE_OPERACOES_LOTE);
    const batch = writeBatch(db);
    for (const aplicar of fatia) {
      aplicar(batch);
    }
    await batch.commit();
  }
}

/**
 * Exporta todos os dados do usuario no Firestore para um arquivo JSON e inicia o download.
 * Atualiza tambem o campo ultimoBackupEm em users/{uid}/settings/preferences.
 */
export async function exportarBackupUsuario(uid) {
  const dadosBrutos = await carregarDadosUsuario(uid);
  const agoraISO = new Date().toISOString();

  const objetoBackup = {
    versao: VERSAO_BACKUP,
    app: "organizador-estudos",
    exportadoEm: agoraISO,
    dados: {
      preferences: serializarValorParaJson(dadosBrutos.preferences),
      semesters: dadosBrutos.semesters.map(serializarValorParaJson),
      studyItems: dadosBrutos.studyItems.map(serializarValorParaJson),
      studyLogs: dadosBrutos.studyLogs.map(serializarValorParaJson)
    }
  };

  const nomeArquivo = `backup-estudos-${hojeISO()}.json`;
  const conteudoJson = JSON.stringify(objetoBackup, null, 2);
  const blob = new Blob([conteudoJson], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  // Registra a data/hora do ultimo backup no Firestore
  await salvarPreferencias(uid, { ultimoBackupEm: serverTimestamp() });

  return {
    nomeArquivo,
    ultimoBackupEm: new Date(),
    totais: {
      semesters: objetoBackup.dados.semesters.length,
      studyItems: objetoBackup.dados.studyItems.length,
      studyLogs: objetoBackup.dados.studyLogs.length
    }
  };
}

/**
 * Le e valida a estrutura de um arquivo .json de backup antes de permitir a restauracao.
 */
export async function lerEValidarArquivoBackup(file) {
  if (!file) {
    throw new Error("Nenhum arquivo selecionado.");
  }

  let texto;
  try {
    texto = await file.text();
  } catch {
    throw new Error("Nao foi possivel ler o arquivo selecionado.");
  }

  let json;
  try {
    json = JSON.parse(texto);
  } catch {
    throw new Error("O arquivo selecionado nao e um JSON valido.");
  }

  if (!json || typeof json !== "object" || !json.dados || typeof json.dados !== "object") {
    throw new Error("Estrutura invalida: o arquivo nao contem o objeto principal 'dados'.");
  }

  const { preferences, semesters, studyItems, studyLogs } = json.dados;

  if (!preferences || typeof preferences !== "object" || Array.isArray(preferences)) {
    throw new Error("Estrutura invalida: 'dados.preferences' ausente ou corrompido.");
  }

  if (!Array.isArray(semesters)) {
    throw new Error("Estrutura invalida: 'dados.semesters' deve ser uma lista.");
  }

  if (!Array.isArray(studyItems)) {
    throw new Error("Estrutura invalida: 'dados.studyItems' deve ser uma lista.");
  }

  if (!Array.isArray(studyLogs)) {
    throw new Error("Estrutura invalida: 'dados.studyLogs' deve ser uma lista.");
  }

  // Validacoes minimas por registro para evitar restauracao de dados corrompidos
  for (const sem of semesters) {
    if (!sem || typeof sem.id !== "string" || !sem.id.trim() || typeof sem.nome !== "string") {
      throw new Error("Estrutura invalida: existe um semestre sem 'id' ou 'nome' valido.");
    }
  }

  for (const item of studyItems) {
    if (
      !item ||
      typeof item.id !== "string" ||
      !item.id.trim() ||
      typeof item.titulo !== "string" ||
      (item.tipo !== "faculdade" && item.tipo !== "curso")
    ) {
      throw new Error("Estrutura invalida: existe uma disciplina/curso com campos obrigatorios invalidos.");
    }
  }

  for (const log of studyLogs) {
    if (
      !log ||
      typeof log.id !== "string" ||
      !log.id.trim() ||
      typeof log.itemId !== "string" ||
      typeof log.duracaoMinutos !== "number"
    ) {
      throw new Error("Estrutura invalida: existe um registro de horas com formato invalido.");
    }
  }

  return {
    versao: json.versao ?? 1,
    exportadoEm: json.exportadoEm ?? null,
    nomeArquivo: file.name,
    dados: {
      preferences,
      semesters,
      studyItems,
      studyLogs
    },
    resumo: {
      semesters: semesters.length,
      studyItems: studyItems.length,
      studyLogs: studyLogs.length
    }
  };
}

/**
 * Remove os documentos atuais das colecoes do usuario e restaura os documentos do backup
 * usando writeBatch em lotes seguros, preservando exatamente os IDs originais.
 */
export async function restaurarBackupUsuario(uid, backupValidado) {
  const { preferences, semesters, studyItems, studyLogs } = backupValidado.dados;

  // 1. Lista os documentos atuais para limpeza completa
  const [snapSemesters, snapItems, snapLogs] = await Promise.all([
    getDocs(collection(db, "users", uid, "semesters")),
    getDocs(collection(db, "users", uid, "studyItems")),
    getDocs(collection(db, "users", uid, "studyLogs"))
  ]);

  const operacoesLimpeza = [];
  snapSemesters.forEach((d) => {
    operacoesLimpeza.push((batch) => batch.delete(d.ref));
  });
  snapItems.forEach((d) => {
    operacoesLimpeza.push((batch) => batch.delete(d.ref));
  });
  snapLogs.forEach((d) => {
    operacoesLimpeza.push((batch) => batch.delete(d.ref));
  });

  if (operacoesLimpeza.length > 0) {
    await executarEmLotes(operacoesLimpeza);
  }

  // 2. Grava os documentos restaurados preservando os IDs originais
  const operacoesGravacao = [];

  for (const sem of semesters) {
    const { id, ...campos } = sem;
    const payload = {
      nome: campos.nome,
      dataInicio: campos.dataInicio || "",
      dataFim: campos.dataFim || "",
      status: campos.status || "arquivado",
      datasImportantes: ordenarDatasImportantes(campos.datasImportantes),
      criadoEm: converterParaTimestampSePossivel(campos.criadoEm) || serverTimestamp()
    };
    const ref = doc(db, "users", uid, "semesters", id);
    operacoesGravacao.push((batch) => batch.set(ref, payload));
  }

  for (const item of studyItems) {
    const { id, ...campos } = item;
    const isCurso = campos.tipo === "curso";
    const anoConclusaoValido =
      Number.isInteger(Number(campos.anoConclusao)) && Number(campos.anoConclusao) >= 1900
        ? Number(campos.anoConclusao)
        : null;
    const payload = {
      tipo: campos.tipo,
      titulo: campos.titulo,
      semesterId: campos.tipo === "faculdade" ? campos.semesterId ?? null : null,
      status: campos.status === "finalizado" ? "finalizado" : "em_andamento",
      anoConclusao: isCurso ? anoConclusaoValido : null,
      notebookUrl: typeof campos.notebookUrl === "string" && campos.notebookUrl.trim()
        ? campos.notebookUrl.trim()
        : null,
      ...(isCurso
        ? {
            instituicao:
              typeof campos.instituicao === "string" && campos.instituicao.trim()
                ? campos.instituicao.trim()
                : null,
            cargaHorariaOficial:
              typeof campos.cargaHorariaOficial === "string" && campos.cargaHorariaOficial.trim()
                ? campos.cargaHorariaOficial.trim()
                : null,
            linkCertificado:
              typeof campos.linkCertificado === "string" && campos.linkCertificado.trim()
                ? campos.linkCertificado.trim()
                : null
          }
        : {
            avaliacoes: ordenarAvaliacoes(campos.avaliacoes)
          }),
      cronograma: {
        minutosPorDia: Number(campos.cronograma?.minutosPorDia) || 0,
        diasSemana: Array.isArray(campos.cronograma?.diasSemana)
          ? campos.cronograma.diasSemana
          : []
      },
      temas: Array.isArray(campos.temas) ? campos.temas : [],
      criadoEm: converterParaTimestampSePossivel(campos.criadoEm) || serverTimestamp(),
      atualizadoEm: converterParaTimestampSePossivel(campos.atualizadoEm) || serverTimestamp()
    };
    const ref = doc(db, "users", uid, "studyItems", id);
    operacoesGravacao.push((batch) => batch.set(ref, payload));
  }

  for (const log of studyLogs) {
    const { id, ...campos } = log;
    const payload = {
      tipo: campos.tipo === "curso" ? "curso" : "faculdade",
      itemId: campos.itemId,
      semesterId: campos.tipo === "faculdade" ? campos.semesterId ?? null : null,
      ano: Number(campos.ano) || Number(String(campos.data || "").slice(0, 4)) || new Date().getFullYear(),
      data: campos.data || hojeISO(),
      duracaoMinutos: Math.max(1, Math.round(Number(campos.duracaoMinutos) || 0)),
      criadoEm: converterParaTimestampSePossivel(campos.criadoEm) || serverTimestamp()
    };
    const ref = doc(db, "users", uid, "studyLogs", id);
    operacoesGravacao.push((batch) => batch.set(ref, payload));
  }

  // Preferencias (preserva activeSemesterId e ultimoBackupEm)
  const prefRef = doc(db, "users", uid, "settings", "preferences");
  const prefPayload = {
    activeSemesterId: preferences.activeSemesterId ?? null,
    ultimoBackupEm: converterParaTimestampSePossivel(preferences.ultimoBackupEm) || null
  };
  operacoesGravacao.push((batch) => batch.set(prefRef, prefPayload));

  await executarEmLotes(operacoesGravacao);
}
