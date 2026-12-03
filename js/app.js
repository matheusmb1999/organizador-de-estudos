// Ponto de entrada da aplicacao (Fase 1: Login, area logada e teste do Firestore)
import {
  loginComGoogle,
  logout,
  observarSessao,
  traduzirErroAuth
} from "./auth.js";
import {
  testarEscritaPreferencias,
  testarLeituraPreferencias,
  traduzirErroFirestore
} from "./db.js";

// Elementos de tela
const telaCarregando = document.getElementById("screen-loading");
const telaLogin = document.getElementById("screen-login");
const telaApp = document.getElementById("screen-app");

// Elementos de autenticacao
const btnLoginGoogle = document.getElementById("btn-login-google");
const loginFeedback = document.getElementById("login-feedback");
const btnLogout = document.getElementById("btn-logout");

// Informacoes do usuario logado
const userAvatar = document.getElementById("user-avatar");
const userName = document.getElementById("user-name");
const userEmail = document.getElementById("user-email");

// Elementos de teste de conexao com Firestore
const btnTestWrite = document.getElementById("btn-test-write");
const btnTestRead = document.getElementById("btn-test-read");
const dbFeedback = document.getElementById("db-feedback");
const dbOutput = document.getElementById("db-output");

let usuarioAtual = null;

/**
 * Alterna qual tela principal esta visivel.
 */
function mostrarTela(telaAtiva) {
  telaCarregando.hidden = telaAtiva !== "loading";
  telaLogin.hidden = telaAtiva !== "login";
  telaApp.hidden = telaAtiva !== "app";
}

/**
 * Exibe uma mensagem de status (sucesso, erro ou informacao) em um elemento de feedback.
 */
function exibirFeedback(elemento, tipo, mensagem) {
  elemento.textContent = mensagem;
  elemento.className = `alert alert-${tipo}`;
  elemento.hidden = false;
}

function limparFeedback(elemento) {
  elemento.textContent = "";
  elemento.className = "alert";
  elemento.hidden = true;
}

/**
 * Formata objetos (incluindo Timestamps do Firestore) para exibicao legivel em JSON.
 */
function formatarDadosParaExibicao(dados) {
  return JSON.stringify(
    dados,
    (_chave, valor) => {
      if (valor && typeof valor.toDate === "function") {
        return valor.toDate().toLocaleString("pt-BR");
      }
      return valor;
    },
    2
  );
}

/**
 * Atualiza a interface da area logada com os dados do usuario.
 */
function preencherDadosUsuario(user) {
  userName.textContent = user.displayName || "Usuario autenticado";
  userEmail.textContent = user.email || "";

  if (user.photoURL) {
    userAvatar.src = user.photoURL;
    userAvatar.alt = `Foto de ${user.displayName || "usuario"}`;
    userAvatar.hidden = false;
  } else {
    userAvatar.hidden = true;
  }
}

// Evento: Login com Google
btnLoginGoogle.addEventListener("click", async () => {
  limparFeedback(loginFeedback);
  btnLoginGoogle.disabled = true;

  try {
    await loginComGoogle();
  } catch (erro) {
    exibirFeedback(loginFeedback, "error", traduzirErroAuth(erro));
  } finally {
    btnLoginGoogle.disabled = false;
  }
});

// Evento: Sair
btnLogout.addEventListener("click", async () => {
  btnLogout.disabled = true;

  try {
    await logout();
  } catch (erro) {
    exibirFeedback(dbFeedback, "error", `Erro ao sair: ${erro.message}`);
  } finally {
    btnLogout.disabled = false;
  }
});

// Evento: Testar escrita em users/{uid}/settings/preferences
btnTestWrite.addEventListener("click", async () => {
  if (!usuarioAtual) return;

  limparFeedback(dbFeedback);
  btnTestWrite.disabled = true;

  try {
    const caminho = await testarEscritaPreferencias(usuarioAtual.uid);
    exibirFeedback(
      dbFeedback,
      "success",
      `Escrita realizada com sucesso em "${caminho}". Agora clique em "Testar Leitura" para conferir os dados salvos.`
    );
  } catch (erro) {
    exibirFeedback(dbFeedback, "error", traduzirErroFirestore(erro));
  } finally {
    btnTestWrite.disabled = false;
  }
});

// Evento: Testar leitura em users/{uid}/settings/preferences
btnTestRead.addEventListener("click", async () => {
  if (!usuarioAtual) return;

  limparFeedback(dbFeedback);
  btnTestRead.disabled = true;

  try {
    const resultado = await testarLeituraPreferencias(usuarioAtual.uid);

    if (!resultado.existe) {
      exibirFeedback(
        dbFeedback,
        "info",
        `Conexao OK (${resultado.origem}), mas o documento "${resultado.caminho}" ainda nao existe. Clique em "Testar Escrita" primeiro.`
      );
      dbOutput.hidden = true;
    } else {
      exibirFeedback(
        dbFeedback,
        "success",
        `Leitura realizada com sucesso em "${resultado.caminho}" (origem: ${resultado.origem}).`
      );
      dbOutput.textContent = formatarDadosParaExibicao(resultado.dados);
      dbOutput.hidden = false;
    }
  } catch (erro) {
    exibirFeedback(dbFeedback, "error", traduzirErroFirestore(erro));
    dbOutput.hidden = true;
  } finally {
    btnTestRead.disabled = false;
  }
});

// Inicializacao: observa o estado da sessao no Firebase Auth
observarSessao((user) => {
  usuarioAtual = user;

  if (user) {
    preencherDadosUsuario(user);
    limparFeedback(loginFeedback);
    limparFeedback(dbFeedback);
    dbOutput.hidden = true;
    mostrarTela("app");
  } else {
    mostrarTela("login");
  }
});
