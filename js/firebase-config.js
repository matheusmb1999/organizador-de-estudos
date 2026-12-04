// Configuracao central do Firebase (SDK v13+ via CDN ES Modules)
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import {
  getAI,
  GoogleAIBackend
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-ai.js";

const firebaseConfig = {
  apiKey: "AIzaSyDwIzCzqB4YkHo6-ZYKOhMtZzp0LDnmMXE",
  authDomain: "organizador-estudos-7a633.firebaseapp.com",
  projectId: "organizador-estudos-7a633",
  storageBucket: "organizador-estudos-7a633.firebasestorage.app",
  messagingSenderId: "816334895332",
  appId: "1:816334895332:web:c13071dc6c3109f96d54f1"
};

// Inicializa o aplicativo Firebase
export const app = initializeApp(firebaseConfig);

// Inicializa a autenticacao com provedor Google
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

// Inicializa o Firestore com persistencia offline (IndexedDB) e suporte a multiplas abas
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
});

// Inicializa o Firebase AI Logic conectado a Gemini Developer API (camada gratuita)
export const ai = getAI(app, {
  backend: new GoogleAIBackend()
});
