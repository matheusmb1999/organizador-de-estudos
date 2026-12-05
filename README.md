# Organizador de Estudos (PWA + IA)

Aplicação web e PWA (*Progressive Web App*) para gestão de estudos acadêmicos e cursos complementares, com integração de inteligência artificial, cronômetro preciso em segundo plano, painel de métricas e infraestrutura *serverless* rodando 100% no plano gratuito **Spark** do Firebase.

> **Nota sobre acesso em produção:** A instância publicada em [`organizador-estudos-7a633.web.app`](https://organizador-estudos-7a633.web.app) é de uso pessoal e possui regras de segurança no Firestore restritas exclusivamente à conta do autor. Para testar com seus próprios dados, siga a seção [Como executar localmente](#como-executar-localmente).

---

## Desenvolvimento Assistido por IA (Processo de Engenharia)

Este projeto foi construído de forma iterativa utilizando o **agente de IA do Gemini (modelo Neon)** dentro da **IDE Antigravity**, combinando desenvolvimento assistido por IA com engenharia de produto e controle técnico manual:

* **Especificação e produto:** definição de requisitos, fluxos de uso (Faculdade EAD vs. Cursos Complementares), modelagem de dados no Firestore e prioridades de UX/UI.
* **Arquitetura e segurança:** configuração do ecossistema Firebase (Auth, Firestore, Hosting, AI Logic), endurecimento de regras de acesso (`firestore.rules`), implementação e validação do **Firebase App Check com Google Cloud Fraud Defense (reCAPTCHA Enterprise)** e controle de custo zero no plano Spark.
* **QA, depuração e evolução em ciclos:** testes manuais em `localhost` e produção, diagnóstico de erros de rede/sintaxe (Console/Network DevTools), gerenciamento de tokens de depuração, versionamento de cache do Service Worker e controle de versão no GitHub.

---

## Principais Funcionalidades

### Gestão Acadêmica (Faculdade)
* Organização por semestres (ativos e arquivados, com opções de renomear, restaurar ou excluir definitivamente em cascata).
* Disciplinas com temas e módulos em acordeão interativo, cálculo automático de progresso em cascata e finalização direta em 100%.
* Controle de avaliações (**AV**, **AVS** e **Simulado**) com datas no formato `dd/mm` e painel recolhível de **Próximas Avaliações**.
* Bloco recolhível de **Cronograma da Semana** sincronizado com as metas diárias das disciplinas.

### Cursos Complementares
* Catálogo dedicado com **Instituição/Plataforma** na capa, além de **Carga horária oficial** e **Link do certificado** na tela interna.
* Registro do **ano de conclusão** ao finalizar um curso e filtro dinâmico por ano (`Todos` por padrão).
* Cronograma semanal independente da aba Faculdade.

### Automação com IA (`gemini-3.5-flash-lite`)
* **Importar Plano com IA:** transforma ementas ou listas soltas de conteúdo em temas e módulos/aulas estruturados, com prévia editável antes de salvar.
* **Sugerir Cronograma com IA (EAD):** calcula um plano de estudos a partir do **prazo desejado** (em dias ou data-alvo), módulos pendentes e datas de avaliações, exibindo meta diária, carga semanal, ritmo sugerido e alertas de viabilidade antes de aplicar na disciplina.

### Produtividade, Métricas e PWA
* **Cronômetro Livre e Pomodoro (25/5 e 50/10):** baseado em *timestamp* (`Date.now()`) persistido no `localStorage` e sincronizado por `visibilitychange`, garantindo precisão mesmo com a aba minimizada no PC ou em segundo plano no celular, com registro automático de horas ao finalizar.
* **Aba Estatísticas (somente leitura):** gráficos interativos com **Chart.js** (horas semanais/mensais, Faculdade vs. Cursos, Meta vs. Realizado), *streak* de dias ativos, recordes semanal e mensal, total de cursos concluídos por ano e histórico mensal de sessões.
* **Integração rápida e UX:** link clicável dedicado ao **Notebook Gemini** por disciplina/curso, ordenação automática (*Em andamento* primeiro + ordem alfabética), **Dark Mode** como padrão (com alternância salva) e **Backup/Restauração em JSON**.
* **PWA Instalável:** manifesto, ícones customizados e Service Worker com estratégia **Network-First** (ignorando APIs externas do Google/Firebase para evitar conflitos de autenticação e cache).

---

## Stack e Arquitetura

| Camada | Tecnologias |
| :--- | :--- |
| **Front-end** | HTML5, CSS3 (variáveis CSS para Dark/Light Mode), JavaScript (ES Modules) |
| **Gráficos** | Chart.js (CDN) |
| **Backend & Banco (BaaS)** | Firebase Authentication (Google), Cloud Firestore (`users/{uid}`) |
| **Inteligência Artificial** | Firebase AI Logic (`gemini-3.5-flash-lite`) |
| **Segurança** | Firestore Security Rules + Firebase App Check (Google Cloud Fraud Defense / reCAPTCHA Enterprise) |
| **Deploy & PWA** | Firebase Hosting, Web App Manifest (`manifest.json`), Service Worker (`sw.js`) |
| **Desenvolvimento** | IDE Antigravity + Agente Gemini (modelo Neon), Git & GitHub |

### Decisões Técnicas de Destaque
* **Segurança em apps client-side:** as credenciais em `js/firebase-config.js` e a chave pública do Fraud Defense são identificadores públicos por design; a proteção real da cota de IA e dos dados ocorre no servidor via **App Check aplicado** (bloqueando requisições fora do domínio registrado) e **Firestore Rules**.
* **Cronômetro imune a throttling de navegador:** em vez de incrementar segundos via `setInterval` (que navegadores desaceleram em segundo plano), o tempo decorrido é derivado da diferença entre `Date.now()` e o horário de início salvo localmente.
* **Service Worker seguro para Firebase:** o `sw.js` intercepta apenas requisições `GET` da mesma origem usando *Network-First*, deixando chamadas de Auth, Firestore, App Check e AI Logic passarem direto pela rede.

---

## Prévia da Interface

> Aba Faculdade no Dark Mode, tela interna com Cronômetro/IA e aba Estatísticas.*


![Aba Faculdade](docs/screenshots/faculdade-dark.png)
![Detalhe da Disciplina e IA](docs/screenshots/disciplina-ia.png)
![Painel de Estatísticas](docs/screenshots/estatisticas.png)


---

## Como Executar Localmente

1. Clone o repositório:
   ```bash
   git clone [https://github.com/matheusmb1999/organizador-de-estudos.git](https://github.com/matheusmb1999/organizador-de-estudos.git)
   cd organizador-de-estudos
   ```
2. Crie um projeto gratuito (plano **Spark**) no [Console do Firebase](https://console.firebase.google.com/) e ative:
   * **Authentication** (provedor Google)
   * **Cloud Firestore**
   * **Firebase AI Logic** (Gemini Developer API)
   * **App Check** com **Google Cloud Fraud Defense (reCAPTCHA Enterprise)**
3. Atualize `js/firebase-config.js` com as credenciais do seu app web e a sua chave de site do Fraud Defense, e ajuste `firestore.rules` para o seu usuário.
4. Inicie um servidor local simples na raiz do projeto:
   ```bash
   python -m http.server 5500
   ```
5. Acesse `http://localhost:5500`. Na primeira execução local, copie o *App Check debug token* exibido no Console (`F12`) e cadastre-o em **Firebase Console → App Check → Apps → Gerenciar tokens de depuração**.

---

## Autor

**Matheus Bueno** — Estudante de Ciência da Computação.