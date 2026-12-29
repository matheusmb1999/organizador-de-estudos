# Organizador de Estudos (PWA + IA)

Aplicação web e PWA (*Progressive Web App*) para gestão de estudos acadêmicos, cursos complementares e idiomas, com integração de inteligência artificial, cronômetro preciso em segundo plano, painel de métricas e infraestrutura *serverless* rodando no plano gratuito **Spark** do Firebase.

> **Nota sobre acesso em produção:** A instância publicada em [`organizador-estudos-7a633.web.app`](https://organizador-estudos-7a633.web.app) é de uso privado e possui regras de segurança no Firestore restritas por UID. Para testar com seus próprios dados, siga a seção [Como executar localmente](#como-executar-localmente).

---

## Desenvolvimento Assistido por IA (Processo de Engenharia)

Este projeto foi construído de forma iterativa utilizando o **agente de IA do Gemini (modelo Neon)** dentro da **IDE Antigravity**, combinando desenvolvimento assistido por IA com engenharia de produto e controle técnico manual:

- **Especificação e produto:** definição de requisitos, fluxos de uso (Faculdade EAD, Cursos Complementares e Idiomas), modelagem de dados no Firestore e prioridades de UX/UI.
- **Arquitetura e segurança:** configuração do ecossistema Firebase (Auth, Firestore, Hosting, AI Logic), endurecimento de regras de acesso (`firestore.rules`), implementação e validação do **Firebase App Check com Google Cloud Fraud Defense (reCAPTCHA Enterprise)** e controle de custo zero no plano Spark.
- **QA, depuração e evolução em ciclos:** testes manuais em `localhost` e produção, diagnóstico de erros de rede/sintaxe (Console/Network DevTools), gerenciamento de tokens de depuração, controle de cache HTTP/Service Worker e controle de versão no GitHub.

---

## Principais Funcionalidades

### Gestão Acadêmica (Faculdade)
- Organização por semestres (ativos e arquivados), com **data de início editável** (incluindo contagem regressiva para semestres futuros) e opções de renomear, restaurar ou excluir definitivamente em cascata.
- Disciplinas com temas e módulos em acordeão interativo, cálculo automático de progresso em cascata e finalização direta em 100%.
- Controle de avaliações (**AV**, **AVS** e **Simulado**) com datas no formato `dd/mm` integrado ao painel da disciplina e bloco recolhível de **Próximas Avaliações**.
- Bloco recolhível de **Datas Importantes** vinculado ao semestre ativo, com itens totalmente editáveis (título e data), ordenação automática e contador dinâmico de dias (*Faltam X dias*, *Hoje!* e *Encerrado*).
- Bloco recolhível de **Cronograma da Semana** sincronizado com as metas diárias das disciplinas.

### Cursos Complementares
- Catálogo dedicado com **Instituição/Plataforma** na capa, além de **Carga horária oficial** e **Link do certificado** na tela interna.
- Registro do **ano de conclusão** ao finalizar um curso e filtro dinâmico por ano (`Todos` por padrão).
- Cronograma semanal independente da aba Faculdade.

### Idiomas
- Cadastro de múltiplos idiomas com escolha entre estrutura **Personalizada** ou *preset* pronto no formato **Open English (Níveis 1 a 10 - CEFR)**, já mapeado com classificação (*Básico*, *Intermediário* e *Avançado*), equivalência CEFR (`A1` a `C1`), selos de certificado (*Completion* / *Proficiency*) e ordenação numérica explícita.
- Níveis em acordeão expansível com checklist editável de metas/módulos internos, conclusão automática em cascata (ou marcação manual), campo para **link do certificado** e **data de conclusão**.
- Cronômetro dedicado, link para **Notebook Gemini** e contabilização integrada no registro global de horas e na aba **Estatísticas**.

### Automação com IA (`gemini-3.5-flash-lite`)
- **Importar Plano com IA:** transforma ementas ou listas soltas de conteúdo em temas e módulos/aulas estruturados, com prévia editável antes de salvar.
- **Sugerir Cronograma com IA (EAD):** calcula um plano de estudos a partir do **prazo desejado** (em dias ou data-alvo), data de início do semestre (quando futuro), módulos pendentes e datas de avaliações, exibindo meta diária, carga semanal, ritmo sugerido e alertas de viabilidade antes de aplicar na disciplina.

### Produtividade, Métricas e PWA
- **Cronômetro Livre e Pomodoro (25/5 e 50/10):** baseado em *timestamp* (`Date.now()`) persistido no `localStorage` e sincronizado por `visibilitychange`, garantindo precisão mesmo com a aba minimizada no PC ou em segundo plano no celular, com registro automático de horas ao finalizar.
- **Aba Estatísticas (somente leitura):** gráficos interativos com **Chart.js** (horas semanais/mensais, distribuição entre Faculdade, Cursos e Idiomas, Meta vs. Realizado), *streak* de dias ativos, recordes semanal e mensal, total de cursos concluídos por ano e histórico mensal de sessões.
- **Integração rápida e UX:** acesso rápido ao **Notebook Gemini** no cabeçalho e campo de **Anotações Rápidas** por disciplina, curso ou idioma, ordenação automática (*Em andamento* primeiro + ordem alfabética) e **Dark Mode** como padrão (com alternância salva).
- **PWA Instalável:** manifesto, ícones customizados, Service Worker com estratégia **Network-First** e política de revalidação de cache no Firebase Hosting para entrega imediata de atualizações em dispositivos móveis.

---

## Stack e Arquitetura

| Camada | Tecnologias |
| :--- | :--- |
| **Front-end** | HTML5, CSS3 (variáveis CSS para Dark/Light Mode), JavaScript (ES Modules) |
| **Gráficos** | Chart.js (CDN) |
| **Backend & Banco (BaaS)** | Firebase Authentication (Google), Cloud Firestore (`users/{uid}`) |
| **Inteligência Artificial** | Firebase AI Logic (`gemini-3.5-flash-lite`) |
| **Segurança** | Firestore Security Rules + Firebase App Check (Google Cloud Fraud Defense / reCAPTCHA Enterprise) |
| **Deploy & PWA** | Firebase Hosting (`Cache-Control: no-cache`), Web App Manifest (`manifest.json`), Service Worker (`sw.js`) |
| **Desenvolvimento** | IDE Antigravity + Agente Gemini (modelo Neon), Git & GitHub |

### Decisões Técnicas de Destaque
- **Segurança em apps client-side:** as credenciais em `js/firebase-config.js` e a chave pública do Fraud Defense são identificadores públicos por design; a proteção real da cota de IA e dos dados ocorre no servidor via **App Check aplicado** (bloqueando requisições fora do domínio registrado) e **Firestore Rules**.
- **Cronômetro imune a throttling de navegador:** em vez de incrementar segundos via `setInterval` (que navegadores desaceleram em segundo plano), o tempo decorrido é derivado da diferença entre `Date.now()` e o horário de início salvo localmente.
- **Service Worker e cache seguros para Firebase:** o `sw.js` intercepta apenas requisições `GET` da mesma origem usando *Network-First* (deixando Auth, Firestore, App Check e AI Logic passarem direto pela rede), combinado a cabeçalhos `Cache-Control: no-cache` no `firebase.json` para evitar versões antigas presas no cache HTTP do celular após novos deploys.

---

## Prévia da Interface

> Aba Faculdade no Dark Mode, tela interna com Cronômetro/IA e aba Estatísticas.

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
   - **Authentication** (provedor Google)
   - **Cloud Firestore**
   - **Firebase AI Logic** (Gemini Developer API)
   - **App Check** com **Google Cloud Fraud Defense (reCAPTCHA Enterprise)**
3. Atualize `js/firebase-config.js` com as credenciais do seu app web e a sua chave de site do Fraud Defense, e ajuste `firestore.rules` para o seu usuário.
4. Inicie um servidor local simples na raiz do projeto:
   ```bash
   python -m http.server 5500
   ```
5. Acesse `http://localhost:5500`. Na primeira execução local, copie o *App Check debug token* exibido no Console (`F12`) e cadastre-o em **Firebase Console → App Check → Apps → Gerenciar tokens de depuração**.

---

## Autor

**Matheus Bueno** — Estudante de Ciência da Computação.