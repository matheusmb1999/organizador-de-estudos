# SPEC.md — Organizador de Estudos (Faculdade e Cursos)

## 1. Visão Geral do Projeto
Aplicação web para organização pessoal de estudos, publicada online com persistência segura em nuvem e custo zero (Firebase Spark). O foco inicial é uso pessoal exclusivo, mas a arquitetura de dados nasce isolada por usuário (`users/{uid}`) para permitir abertura futura a outros usuários sem migração de banco.

---

## 2. Regras para Agentes de Código (Leia Antes de Implementar)
- **Execução incremental obrigatória:** NÃO construa o projeto inteiro de uma só vez. Implemente exatamente uma fase por vez (Seção 9) e aguarde validação antes de avançar.
- **Stack estrita:** Utilize exclusivamente **HTML5, CSS3 e JavaScript puro (ES Modules)**. Não utilize React, Vue, Angular, TypeScript ou bundlers complexos.
- **Código legível e modular:** O mantenedor está evoluindo em JavaScript puro. Separe responsabilidades em arquivos pequenos, use nomes descritivos em português ou inglês consistente, evite abstrações desnecessárias e adicione comentários objetivos em regras de negócio críticas.
- **Proteção contra perda de dados:** Nunca utilize `localStorage` como banco principal. Todos os dados devem ser persistidos no Cloud Firestore com persistência offline do próprio SDK ativada.

---

## 3. Stack Tecnológica e Infraestrutura (Custo Zero)
- **Frontend:** HTML5 semântico, CSS3 moderno (Flexbox/Grid, responsivo para PC e celular) e JavaScript ES Modules.
- **Autenticação:** Firebase Authentication (Login com Conta Google).
- **Banco de Dados:** Cloud Firestore (Plano Spark).
- **Hospedagem:** Firebase Hosting (HTTPS).
- **Inteligência Artificial:** Firebase AI Logic conectado à Gemini Developer API (camada gratuita) protegido com Firebase App Check.
- **Versionamento:** Repositório privado no GitHub (commits pequenos ao final de cada entrega funcional).

---

## 4. Estrutura de Pastas Planejada

    /
    ├── SPEC.md
    ├── index.html
    ├── firebase.json
    ├── firestore.rules
    ├── css/
    │   ├── base.css           # Variáveis de cor, tipografia, reset e layout geral
    │   ├── components.css     # Cartões, acordeões, botões, badges e modais
    │   └── responsive.css     # Ajustes para telas menores (celular)
    └── js/
        ├── firebase-config.js # Inicialização do Firebase, Auth, Firestore e AI Logic
        ├── auth.js            # Fluxo de login/logout e verificação de sessão
        ├── db.js              # Operações de leitura/escrita no Firestore
        ├── ai.js              # Chamada estruturada à API do Gemini e tratamento de erro
        ├── logic.js           # Regras puras (progresso em cascata, minutos, contador)
        ├── backup.js          # Exportação e restauração de backup completo em JSON
        ├── ui-dashboard.js    # Renderização das abas Faculdade e Cursos
        ├── ui-detail.js       # Renderização da tela de detalhe (temas, módulos, cronograma)
        ├── ui-modals.js       # Modais de Registrar Horas e Importar Plano com IA
        └── app.js             # Ponto de entrada e coordenação de estado/navegação

---

## 5. Regras de Negócio

### 5.1. Estrutura Principal
- O sistema é dividido em duas abas principais no topo: **Faculdade** e **Cursos Complementares**.
- Ambas compartilham a mesma hierarquia interna: `Item de Estudo (Disciplina ou Curso)` -> `Temas` -> `Módulos / Aulas`.

### 5.2. Lançamento e Soma de Horas
- O usuário pode lançar **múltiplos blocos de estudo no mesmo dia** (ex.: manhã e noite).
- A entrada na interface usa campos separados de **Horas** e **Minutos** (ex.: `1h 30m`).
- **Armazenamento:** salvar sempre em **minutos inteiros** (`duracaoMinutos: 90`) para evitar erros de arredondamento; formatar para `Xh Ym` apenas na exibição.
- **Totalizadores:**
  - **Aba Faculdade:** soma total de horas lançadas no **semestre ativo** (além da soma individual por disciplina).
  - **Aba Cursos:** soma total de horas lançadas no **ano selecionado** (além da soma individual por curso).

### 5.3. Semestres, Arquivamento e Contador Regressivo (Faculdade)
- Cada disciplina pertence a um semestre (ex.: `2026.2`).
- Ao encerrar e iniciar um novo semestre, as disciplinas anteriores vão para um **Histórico Arquivado** consultável, preservando todo o histórico de horas e conclusões.
- **Contador regressivo no topo da aba Faculdade:**
  - Baseado na `dataFim` do semestre ativo, que deve ser **editável a qualquer momento** (para casos de prorrogação de calendário).
  - Enquanto a data atual for menor ou igual à `dataFim`, exibe quantos dias faltam.
  - Quando ultrapassar a `dataFim`, exibe o status visual **Semestre Encerrado**.
  - Se o usuário alterar `dataFim` para uma data futura, o contador retoma a contagem regressiva automaticamente.

### 5.4. Progresso em Cascata e Reversão
- Cada módulo/aula possui status booleano (`concluido: true/false`).
- Quando **todos os módulos** de um tema forem marcados como concluídos, o tema muda automaticamente para `concluido: true`.
- Se o usuário **desmarcar** um módulo concluído ou **adicionar** um novo módulo a um tema já concluído, o tema retorna automaticamente para **Em Andamento** (`concluido: false`).
- Se uma disciplina ou curso estiver com status **Finalizado** e qualquer tema ou módulo interno for reaberto, o item inteiro retorna automaticamente para **Em Andamento**.
- O usuário também pode marcar ou desmarcar manualmente uma disciplina/curso como **Finalizado**.

### 5.5. Cronograma de Estudos
- Tanto em Disciplinas quanto em Cursos, o usuário define a meta de tempo diário de estudo (em horas e minutos, salvo em minutos inteiros) e os dias da semana aplicáveis.
- No painel da aba Faculdade, o resumo do cronograma fica disponível em um bloco recolhível para evitar poluição visual.

### 5.6. Segurança e Backup
- **Firestore Security Rules:** bloquear leitura e escrita para qualquer usuário não autenticado; na fase pessoal, restringir explicitamente ao `uid` (ou e-mail) do proprietário sob o caminho `users/{userId}/**`.
- **Backup local sob demanda:** oferecer botões de **Exportar Backup (.json)** (gera arquivo com semestres, itens, registros de horas e preferências) e **Importar/Restaurar Backup (.json)** com tela de confirmação antes de sobrescrever.

---

## 6. Mapa de Telas e Fluxo de Navegação

1. **Tela de Login:** minimalista, botão "Entrar com Google".
2. **Painel Principal (Navegação por abas: `Faculdade` | `Cursos`):**
   - **Aba Faculdade:** barra superior com seletor/nome do semestre ativo, contador regressivo (com botão rápido para editar data), total de horas do semestre, botão `+ Registrar Horas`, botão `+ Nova Disciplina` e menu de `Histórico / Backup`. Abaixo, bloco recolhível do Cronograma e grade de cartões das disciplinas (título, progresso em `%`, meta diária e status).
   - **Aba Cursos:** barra superior com seletor de ano, total de horas estudadas no ano, filtro de status (`Em andamento` / `Concluídos`), botão `+ Registrar Horas` e `+ Novo Curso`. Abaixo, grade de cartões dos cursos.
3. **Tela de Detalhe (Disciplina ou Curso):**
   - Cabeçalho com nome, barra de progresso, botão de finalizar/reabrir item, edição do cronograma diário e botão `Importar Plano com IA`.
   - Lista de **Temas em acordeão** (expande os módulos com checkboxes, criação, edição e exclusão manual).
   - Seção inferior com o histórico de blocos de horas lançados especificamente para aquele item.
4. **Modal A — Registrar Horas:** acessível de qualquer tela; campos para Tipo (Faculdade/Curso), Disciplina/Curso, Data (padrão: hoje), Horas e Minutos.
5. **Modal B — Importação com IA (Gemini):** caixa de texto para colar o plano de ensino -> botão `Organizar com IA` -> **Prévia Editável** (renomear, apagar, adicionar ou reordenar temas e módulos) -> botão `Salvar na Disciplina/Curso`.

---

## 7. Modelo de Dados (Cloud Firestore)
Todos os dados residem sob `users/{uid}/` para isolamento total e economia de leituras (temas e módulos ficam embutidos no documento do item).

### `users/{uid}/settings/preferences`
- `activeSemesterId` (string | null)
- `ultimoBackupEm` (timestamp | null)

### `users/{uid}/semesters/{semesterId}`
- `nome` (string — ex.: `"2026.2"`)
- `dataInicio` (string — `"AAAA-MM-DD"`)
- `dataFim` (string — `"AAAA-MM-DD"`, editável)
- `status` (string — `"ativo"` | `"arquivado"`)
- `criadoEm` (timestamp)

### `users/{uid}/studyItems/{itemId}`
- `tipo` (string — `"faculdade"` | `"curso"`)
- `titulo` (string)
- `semesterId` (string | null — obrigatório se `faculdade`, `null` se `curso`)
- `status` (string — `"em_andamento"` | `"finalizado"`)
- `cronograma` (objeto — `{ minutosPorDia: number, diasSemana: number[] }`)
- `temas` (array de objetos):
  - `id` (string — gerado no frontend, ex.: `crypto.randomUUID()`)
  - `titulo` (string)
  - `concluido` (boolean)
  - `modulos` (array de objetos):
    - `id` (string)
    - `titulo` (string)
    - `concluido` (boolean)
- `criadoEm` (timestamp)
- `atualizadoEm` (timestamp)

### `users/{uid}/studyLogs/{logId}`
- `tipo` (string — `"faculdade"` | `"curso"`)
- `itemId` (string — referência ao `studyItem`)
- `semesterId` (string | null)
- `ano` (number — ex.: `2026`, usado na soma anual de Cursos)
- `data` (string — `"AAAA-MM-DD"`)
- `duracaoMinutos` (number — inteiro positivo, ex.: `90`)
- `criadoEm` (timestamp)

---

## 8. Contrato da API do Gemini (Firebase AI Logic)
- **Entrada:**
  - `tipo`: `"faculdade"` ou `"curso"` (ajusta vocabulário para módulos ou aulas).
  - `titulo`: nome da disciplina ou curso.
  - `planoTexto`: texto colado pelo usuário, com limite de validação no frontend de **15.000 caracteres**.
- **System Prompt (Diretriz fixa):**
  - Atuar como organizador curricular objetivo.
  - Dividir o conteúdo fornecido em **Temas** em ordem lógica de estudo e quebrar cada tema em **Módulos** (faculdade) ou **Aulas** (curso) curtos e claros.
  - Não inventar conteúdos fora do texto fornecido e não adicionar explicações fora do JSON.
- **Saída Estruturada (`responseSchema` obrigatório):**
  - Objeto JSON contendo exclusivamente `temas`: array de objetos com `titulo` (string) e `modulos` (array de strings).
- **Pós-processamento no Frontend (`js/ai.js`):**
  - Gerar `id` único e `concluido: false` para cada tema e módulo recebido.
  - Enviar o resultado para o **Modal de Prévia Editável** antes de gravar no Firestore.
- **Fallback (Plano B):**
  - Se a chamada falhar por limite gratuito ou rede, manter o texto colado intacto na tela, exibir mensagem amigável e permitir o cadastro manual sem bloqueio.

---

## 9. Roadmap de Execução em Fases (Ordem de Desenvolvimento)
- **Fase 1 — Fundação e Segurança:** criar estrutura de pastas, configurar Firebase (Auth, Firestore com persistência offline, Hosting), escrever `firestore.rules` travadas ao dono e implementar tela de Login funcional.
- **Fase 2 — MVP Manual (Núcleo de Dados):** implementar criação/edição/arquivamento de semestres, contador regressivo editável, CRUD manual de disciplinas/cursos/temas/módulos com progresso em cascata e Modal de Registro de Horas com somas por semestre e por ano.
- **Fase 3 — Publicação e Resiliência:** implementar Exportar/Restaurar Backup em JSON, revisar responsividade para celular e publicar a v1 no Firebase Hosting para uso real.
- **Fase 4 — IA e Cronograma:** integrar Firebase AI Logic (com App Check), construir o Modal de Importação com Prévia Editável e adicionar o painel recolhível do Cronograma de Estudos.