// Gerenciamento de autenticacao (Login com Google, Logout e estado da sessao)
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { auth, googleProvider } from "./firebase-config.js";

/**
 * Abre o popup de login com Conta Google.
 * Retorna o objeto User autenticado em caso de sucesso.
 */
export async function loginComGoogle() {
  const resultado = await signInWithPopup(auth, googleProvider);
  return resultado.user;
}

/**
 * Encerra a sessao do usuario atual.
 */
export async function logout() {
  await signOut(auth);
}

/**
 * Observa alteracoes no estado de autenticacao do usuario.
 * Executa o callback sempre que o usuario entrar, sair ou quando a sessao for restaurada.
 */
export function observarSessao(callback) {
  return onAuthStateChanged(auth, callback);
}

/**
 * Traduz codigos de erro comuns do Firebase Auth para mensagens amigaveis.
 */
export function traduzirErroAuth(erro) {
  switch (erro?.code) {
    case "auth/popup-closed-by-user":
      return "A janela de login foi fechada antes de concluir a autenticacao.";
    case "auth/popup-blocked":
      return "O navegador bloqueou o popup de login. Permita popups para este site e tente novamente.";
    case "auth/network-request-failed":
      return "Falha de conexao. Verifique sua internet e tente novamente.";
    case "auth/unauthorized-domain":
      return "Este dominio ainda nao esta autorizado no Firebase Authentication.";
    default:
      return `Nao foi possivel concluir o login (${erro?.code || "erro desconhecido"}).`;
  }
}
