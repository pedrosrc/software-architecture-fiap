# software-architecture-fiap

Documentação da evolução de um sistema de gestão para oficina mecânica, desenvolvido nas quatro fases do Tech Challenge da pós-graduação em Software Architecture (FIAP). Cada fase partiu do resultado da anterior e acrescentou requisitos de arquitetura, infraestrutura e operação.

Para cada fase, esta documentação separa o que o desafio pedia do que foi implementado. Quando não há evidência de um requisito no código, no histórico de commits ou nos repositórios, a seção indica isso.

Projeto desenvolvido em parceria, em todas as fases, por [Pedro Leonardo](https://github.com/pedrosrc) e [Thiago](https://github.com/Thiteago).

## Sumário

- [Visão geral](#visão-geral)
- [Linha do tempo](#linha-do-tempo)
- [Fase 1: MVP monolítico](#fase-1-mvp-monolítico)
- [Fase 2: refatoração, Kubernetes e automação](#fase-2-refatoração-kubernetes-e-automação)
- [Fase 3: autenticação por CPF, cloud e observabilidade](#fase-3-autenticação-por-cpf-cloud-e-observabilidade)
- [Fase 4: microsserviços com saga coreografada](#fase-4-microsserviços-com-saga-coreografada)
- [Stack por fase](#stack-por-fase)
- [Repositórios](#repositórios)
- [Evolução das decisões](#evolução-das-decisões)
- [Monólito consolidado](#monólito-consolidado)
- [Colaboração](#colaboração)
- [Conclusão](#conclusão)

## Visão geral

O domínio é uma oficina mecânica. O sistema cobre clientes, veículos, serviços, peças e insumos (estoque), ordens de serviço (OS) e orçamentos. O fluxo principal vai do cadastro do cliente e do veículo até a abertura da OS com serviços e peças, a geração do orçamento, a aprovação, a execução, a finalização e a cobrança.

A base de código parte de uma aplicação Node.js com Express 5, Prisma e PostgreSQL, organizada em contextos (`identity`, `workshop`, `inventory`) com camadas `application`, `domain`, `infra` e `presentation`. Nas fases seguintes, esse código foi evoluído, dividido em repositórios e, na Fase 4, separado em três serviços com banco próprio.

## Linha do tempo

As datas são as dos primeiros e últimos commits de cada fase nos repositórios.

| Fase | Período | Foco | Arquitetura | Deploy | Comunicação | Dados |
|---|---|---|---|---|---|---|
| 1 | set/2025 a nov/2025 | MVP do back-end: OS, clientes, veículos, serviços, peças, orçamentos e autenticação JWT | Monólito em camadas, organizado por contextos | Dockerfile e docker-compose | Chamadas dentro do processo e API REST externa | PostgreSQL via Prisma |
| 2 | dez/2025 a jan/2026 | Refatoração, testes, notificações por e-mail, Kubernetes, Terraform e CI/CD | Monólito refatorado, com separação por camadas | Manifests Kubernetes com HPA, Terraform, GitHub Actions | API REST e eventos internos (EventEmitter) para e-mail | PostgreSQL |
| 3 | fev/2026 a mar/2026 | Autenticação por CPF, cloud, observabilidade e separação em quatro repositórios | Aplicação em Kubernetes mais uma Lambda de autenticação atrás de API Gateway | EKS e RDS provisionados com Terraform, GitHub Actions | API Gateway, Lambda e HTTP para o backend | RDS PostgreSQL 16 |
| 4 | abr/2026 a mai/2026 | Microsserviços com saga coreografada e mensageria | Três serviços, cada um com banco próprio | Imagens no Docker Hub, manifests e Terraform por serviço | REST síncrono em um ponto e RabbitMQ para eventos | PostgreSQL (Identity e Order) e MongoDB Atlas (Billing) |

## Fase 1: MVP monolítico

Vídeo de demonstração: https://youtu.be/TT4g2X-X5QE

```mermaid
flowchart LR
    Cliente["Cliente da oficina"] -->|"REST"| API
    Equipe["Atendente e mecânicos"] -->|"REST com JWT"| API
    subgraph APP["Monólito (Node.js e Express 5)"]
        API["Rotas REST e Swagger"] --> SRV["Services por contexto"]
        SRV --> REP["Repositórios Prisma"]
    end
    REP --> DB[("PostgreSQL")]
    DC["docker-compose"] -.->|"sobe aplicação e migração"| APP
```

### O que o desafio pedia

- Back-end monolítico em camadas, com DDD, para gestão de OS, clientes e peças.
- Criação de OS com identificação do cliente por CPF ou CNPJ, cadastro de veículo, serviços, peças e orçamento gerado automaticamente, com envio ao cliente para aprovação.
- Status da OS: recebida, em diagnóstico, aguardando aprovação, em execução, finalizada e entregue.
- CRUD de clientes, veículos, serviços e peças com controle de estoque; listagem e detalhamento de OS; monitoramento do tempo médio de execução.
- Autenticação JWT nas APIs administrativas e validação de CPF/CNPJ e placa.
- APIs documentadas (Swagger), Dockerfile, docker-compose, README e testes com cobertura mínima de 80% nos domínios críticos.
- Entregáveis de documentação: Event Storming, diagramas DDD, linguagem ubíqua e relatório de vulnerabilidades.

### O que foi implementado

- Contextos `identity`, `workshop` e `inventory`, com camadas `application`, `domain`, `infra` e `presentation`. Express 5, Prisma 6, PostgreSQL, Swagger em `/api-docs` e Jest.
- OS: criação, listagem, detalhamento, atualização, exclusão lógica e restauração. Consulta das OS de um cliente (`GET /service-orders/client/:clientId`) e tempo médio de execução dos últimos 30 dias (`GET /service-orders/details/average_execution`).
- Orçamentos (`proposals`) com status `PENDING`, `ACCEPTED` e `REFUSED`.
- Cadastros com CRUD e exclusão lógica: clientes, veículos, serviços, mecânicos, recursos (peças e insumos), inventário e movimentações de estoque (`IN` e `OUT`).
- Baixa de estoque quando a OS é finalizada (commit de 25/10/2025).
- Autenticação com login, cadastro e refresh token; middleware JWT e controle por perfil (`ADMIN`, `MECHANIC`, `CLIENT`).
- Value objects para CPF, CNPJ e placa.
- Dockerfile em dois estágios e docker-compose com serviço da aplicação e serviço de migração.
- Análise com SonarQube em outubro e novembro de 2025 (commits).
- Testes com Jest. Medição de dezembro de 2026, na cópia atual do repositório, que já inclui fases posteriores: 783 de 783 testes, com 74% de cobertura de linhas.

### Sem evidência de entrega

- Relatório de vulnerabilidades e artefatos de Event Storming não estão no repositório. O modelo relacional está documentado com link para um diagrama ER no Miro.
- Envio do orçamento por e-mail só aparece na Fase 2 (commit de 16/12/2025).
- A cobertura de 74% foi medida em dezembro de 2026, para o sistema inteiro e não por domínio crítico. Ela não representa o estado da Fase 1 isoladamente.

## Fase 2: refatoração, Kubernetes e automação

Vídeo de demonstração: https://youtu.be/Mt2KoIdG_48

```mermaid
flowchart LR
    Cliente["Cliente e atendente"] -->|"HTTP"| SVC
    TF["Terraform (provider kind)"] -->|"provisiona"| KIND
    subgraph KIND["Cluster local (kind), criado pelo Terraform"]
        KSVC["Service"] --> KDEP["Deployment da API"]
        KHPA["HPA de 1 a 10 réplicas, CPU 30%"] -.-> KDEP
        KDEP --> KCFG["ConfigMap e Secret"]
        KJOB["Job de migração Prisma"] --> DBPOD[("PostgreSQL em Pod")]
        KDEP --> DBPOD
    end
    GHA["GitHub Actions: testes, build e imagem"] -->|"publica imagem"| IMG["Docker Hub"]
    GHA -->|"kubectl apply de service e deployment (kubeconfig de secret)"| EKS["Cluster remoto AWS Academy (sem provisionamento por código no repositório)"]
    IMG -.->|"imagem puxada pelo cluster remoto"| EKS
    SVC["Service do cluster remoto"] --> EKS
    KDEP -->|"SMTP via Nodemailer"| SMTP["SMTP (Mailpit em desenvolvimento)"]
```

### O que o desafio pedia

- Refatoração com Clean Code e Clean Architecture ou arquitetura hexagonal, com testes unitários e de integração nos fluxos críticos.
- Abertura de OS retornando o identificador; consulta do status da OS; endpoint para receber aprovação ou recusa do orçamento.
- Listagem de OS ordenada por status (em execução, aguardando aprovação, diagnóstico, recebida), com as mais antigas primeiro e sem as finalizadas e entregues.
- Atualização de status da OS por e-mail.
- Dockerfile e docker-compose; manifests Kubernetes com Deployments, Services, ConfigMaps, Secrets e HPA por CPU ou memória.
- Terraform para o cluster (local ou em nuvem) e para o banco, com documentação dos recursos.
- Pipeline de CI/CD com build, testes, imagem Docker, deploy do banco, deploy do cluster e aplicação dos manifests.

### O que foi implementado

- Separação por contextos e camadas, mantida como monólito.
- Endpoints `GET /health/live` e `GET /health/ready`, usados nas sondas de liveness e readiness (commit de 17/12/2025).
- Aprovação de orçamento por `PATCH /proposals/:id/updateStatus`. A rota exige JWT de perfil `ADMIN` ou `MECHANIC`: a aprovação é registrada pela equipe da oficina, e não é um webhook público.
- Listagem de OS com `sortBy=priority`, que ordena por status na ordem pedida (em execução, aguardando aprovação, diagnóstico, recebida). Por padrão, OS com status `FINISHED`, `DELIVERED` ou `CANCELLED` ficam fora da listagem.
- Notificações por e-mail: eventos internos (`EventEmitter`) disparam envio via Nodemailer para mudança de status da OS e para criação de orçamento (commits de 14 a 16/12/2025). O README indica Mailpit para desenvolvimento.
- Criação completa em `POST /service-orders/full` (cliente, veículo e OS). Em caso de falha, a criação é desfeita por exclusão dos registros já criados.
- Manifests em `k8s/apply`: Deployment com sondas, Service, ConfigMap, HPA de 1 a 10 réplicas com alvo de 30% de CPU e Job de migração Prisma. Templates de Secret e de imagePullSecret em `k8s/templates`.
- Dockerfile e `dockerfile.dev`, docker-compose e docker-compose de desenvolvimento.
- Terraform: o Terraform versionado criava apenas um cluster local, pelo recurso `kind_cluster` (provider `tehcyx/kind`, commit `0d7d45d`). O PostgreSQL rodava em um Pod no cluster (commits `feat: add terraform`, 10/01/2026, e `feat: add database k8s`, 11/01/2026).
- CI com `npm ci`, `prisma db push` e `npm test`. CD no workflow `main.yml` (commits de 23/12/2025 a 17/01/2026), que fazia build, push da imagem e `kubectl apply` de service e deployment. O workflow usava credenciais do AWS Academy e um kubeconfig vindo de secret.

### Sem evidência de entrega

- O cluster remoto usado pelo CD não era provisionado por código no repositório. O Terraform desta fase criava somente o cluster local, e o deploy remoto dependia de um cluster já existente.
- Não há no repositório testes de carga ou simulação de escalabilidade automática. A demonstração em vídeo não foi verificada nesta documentação.
- O Terraform desta fase é local (kind). A documentação de infraestrutura em `docs/iac.md` descreve a configuração da Fase 3, com EKS e RDS.
- Os arquivos de Terraform desta fase não estão mais na árvore atual do repositório. A descrição acima se apoia no histórico de commits.

## Fase 3: autenticação por CPF, cloud e observabilidade

A Fase 3 separa a aplicação em quatro repositórios: a aplicação principal, a Lambda de autenticação, o Terraform do cluster EKS e o Terraform do banco RDS.

```mermaid
flowchart LR
    Cliente["Cliente"] -->|"POST /auth com CPF"| GW["API Gateway HTTP"]
    GW --> LBD["Lambda Node 18: valida CPF e assina JWT"]
    LBD -->|"POST /auth/validate-user com x-internal-token"| BE["Backend (BACKEND_URL)"]
    Cliente -->|"Bearer JWT"| LB["Service LoadBalancer"]
    subgraph EKS["Cluster EKS (2 nós t3.small)"]
        LB --> APP["API oficina-tech-challenge (1 a 10 pods)"]
        INIT["initContainer: prisma migrate deploy"] -.-> APP
    end
    BE -.-> APP
    APP -->|"Prisma"| RDS[("RDS PostgreSQL 16")]
    APP -->|"agente New Relic via Instrumentation"| NR["New Relic"]
```

### O que o desafio pedia

- API Gateway para controle e roteamento, com rotas sensíveis protegidas por autenticação via CPF.
- Function serverless que valide o CPF, consulte existência e status do cliente na base e devolva um JWT.
- Quatro repositórios separados (Lambda, Terraform do Kubernetes, Terraform do banco e aplicação), cada um com CI/CD e deploy automático, branch `main` protegida e uso obrigatório de pull request.
- Infraestrutura em nuvem: API Gateway, Function, banco gerenciado, cluster Kubernetes com escalabilidade e Terraform.
- Monitoramento com Datadog ou New Relic: latência das APIs, recursos do Kubernetes, healthchecks, alertas para falhas no processamento de OS, logs JSON com correlação e dashboards (volume diário de OS, tempo médio por status e erros de integração).
- Documentação: diagrama de componentes, diagrama de sequência da autenticação e da abertura de OS, RFCs, ADRs e justificativa do banco com diagrama ER.

### O que foi implementado

- Quatro repositórios, cada um com workflows de GitHub Actions.
- API Gateway HTTP com a rota `POST /auth`, integrada à Lambda (runtime `nodejs18.x`).
- Lambda que valida os dígitos verificadores do CPF, chama `POST /auth/validate-user` no backend com o header `x-internal-token`, exige status `ACTIVE` e assina um JWT de 1 hora com `id`, `type`, `cpf` e `status`. A Lambda não acessa o banco diretamente.
- No backend, a rota `/auth/validate-user` é protegida pelo middleware `internalAuth`, que compara o header com um token interno.
- EKS provisionado com Terraform, usando a VPC padrão e a role `LabRole` do AWS Academy, com grupo de nós de 2 instâncias `t3.small` (mínimo 1 e máximo 3).
- RDS PostgreSQL 16.10 em `db.t3.micro`, com 20 GB, em repositório próprio de Terraform.
- Aplicação em Kubernetes com Service do tipo LoadBalancer, HPA de 1 a 10 réplicas com alvo de 30% de CPU (ADR 004), migrações por `initContainer` (ADR 005, introduzido em 11/03/2026) e imagens no Docker Hub.
- Monitoramento com o New Relic, introduzido no commit de 12/03/2026. O agente é injetado nos deployments por Instrumentation (operator), e os eventos personalizados `ServiceOrderSuccess`, `ServiceOrderFailed` e `ServiceOrderStatusChange` são registrados pela aplicação. Logs em JSON com pino e pino-http, introduzidos no commit `e5f7467` (12/03/2026), junto com o New Relic. Endpoints de health em `/health/live` e `/health/ready`.
- Cinco ADRs em `docs/adr.md`: segregação em múltiplos repositórios, RDS em vez de banco em pod, autenticação serverless, HPA e migrações por initContainer. A justificativa do PostgreSQL, o modelo relacional e as decisões de modelagem (UUID, exclusão lógica e movimentações de estoque em formato de razão) estão em `docs/database-design.md`.

### Sem evidência de entrega

- Dashboards e alertas não estão versionados. O agente do New Relic coleta métricas, mas a configuração de painéis e alertas não está no repositório.
- RFCs e diagramas de sequência por fluxo não estão nos repositórios analisados.
- O API Gateway define apenas a rota de autenticação. As rotas da aplicação são protegidas pelo middleware JWT da própria aplicação, e não pelo gateway.
- A configuração do RDS libera a porta 5432 para `0.0.0.0/0` e define `publicly_accessible = true`. É um ponto de atenção de segurança, e não uma prática recomendada.
- As regras de branch protegida e de pull request obrigatório dependem de configuração no GitHub, que não aparece nos arquivos do repositório.

## Fase 4: microsserviços com saga coreografada

A Fase 4 divide o sistema em três serviços. Cada um tem repositório, pipeline, banco próprio e manifests Kubernetes.

| Serviço | Porta | Banco | Responsabilidade |
|---|---|---|---|
| Identity Auth | 3001 | PostgreSQL (RDS) | Usuários, clientes, mecânicos e JWT |
| Order Service | 3000 | PostgreSQL | OS, veículos, serviços, estoque e execução |
| Billing Service | 3002 | MongoDB Atlas | Orçamentos, pagamentos e integração com Mercado Pago |

```mermaid
flowchart LR
    Equipe["Atendente, mecânico ou cliente"] -->|"REST com JWT"| OS
    Equipe -->|"REST com JWT"| ID
    Equipe -->|"REST com JWT"| BI
    MP["Mercado Pago"] -->|"webhook /payments/callback"| BI
    BI -->|"criação de pagamento"| MP

    subgraph ORDER["Order Service (porta 3000)"]
        OS["API de OS, estoque e execução"]
        OSDB[("PostgreSQL")]
        OS --> OSDB
    end

    subgraph IDENTITY["Identity Auth (porta 3001)"]
        ID["Usuários, clientes, mecânicos e JWT"]
        IDDB[("PostgreSQL (RDS)")]
        ID --> IDDB
    end

    subgraph BILLING["Billing Service (porta 3002)"]
        BI["Orçamentos e pagamentos"]
        BIDB[("MongoDB Atlas")]
        BI --> BIDB
    end

    OS -->|"POST /clients (síncrono, desfeito por DELETE)"| ID
    ID -.->|"identity.events: client_created, client_updated, mechanic_created, mechanic_updated"| OS
    ID -.->|"identity.events: client_created, client_updated"| BI
    OS -.->|"order_service.events: os_status_waiting_approval, os_status_finished, service_order_created_queue"| BI
    BI -.->|"billing.events: proposal_status_update_event"| OS
```

### O que o desafio pedia

- No mínimo três microsserviços, cada um com repositório, infraestrutura e banco próprio, com ao menos um banco SQL e um NoSQL.
- Serviço de OS (abertura, status, histórico), serviço de orçamento e pagamento (com Mercado Pago) e serviço de execução (fila de execução e comunicação da finalização).
- Comunicação síncrona por REST quando necessária e assíncrona por mensageria para eventos.
- Saga para coordenar abertura de OS, orçamento, aprovação e execução, com rollback e compensação em qualquer etapa. A escolha (orquestração ou coreografia) deveria estar justificada no README.
- Testes unitários em todos os serviços, pelo menos um fluxo completo com BDD, cobertura mínima de 80% por serviço e SonarQube ou similar no CI.
- Pipeline independente por serviço (build, testes, qualidade, deploy em Kubernetes), com branch `main` protegida.
- Vídeo de até 15 minutos com o fluxo completo, a saga e o tratamento de falhas, o deploy com testes e o monitoramento.

### O que foi implementado

- Três repositórios, um para cada serviço, com Dockerfile, manifests Kubernetes e workflows de CI/CD.
- Saga coreografada: não há orquestrador central. Cada serviço reage a eventos publicados em exchanges do tipo `topic` no RabbitMQ.
- Criação de cliente pelo Order Service com chamada síncrona `POST /clients` ao Identity. Se a réplica do cliente não sincronizar no tempo limite, ou se o veículo, os serviços ou a validação da OS falharem, o cliente é removido com `DELETE /clients/:id`. Uma falha na gravação final da OS não passa por essa compensação.
- Réplicas locais de cliente e mecânico: o Order consome `client_created`, `client_updated`, `mechanic_created` e `mechanic_updated`; o Billing consome `client_created` e `client_updated`.
- Transactional outbox no Order Service: a tabela `outboxEvent` guarda os eventos com status `PENDING` ou `SENT`, e um worker os publica por polling. O intervalo padrão é de 60 segundos (`OUTBOX_POLL_INTERVAL_MS`) e o lote é de 10 eventos.
- Retentativas e filas de falha: o Billing reprocessa mensagens até 4 vezes com `x-retry-count` e depois as envia para filas de falha. O Order consome `service_order_sync_failed_queue` e `os_status_finished_event_failed` e reinsere os eventos no outbox. O Identity executa um cron a cada 30 minutos que lê três DLQs (`identity_client_update_failed_queue`, `identity_client_sync_failed_queue` e `order_service_client_sync_failed_queue`) e devolve as mensagens às filas de origem, até 3 vezes. Duas filas de falha ficam fora dessa recuperação: `client_sync_failed_queue`, para a qual o Billing envia falhas de `client_created`, não é lida pelo cron, que espera `identity_client_sync_failed_queue`; e `os_status_waiting_approval_event_failed` não tem consumidor nos repositórios de Billing e Order.
- Billing com caches locais de cliente e de OS (`ClientCache`, `ServiceOrderCache`).
- Orçamentos: ao receber `os_status_waiting_approval`, o Billing cria o `Proposal` com status `PENDING`. A aprovação ou recusa é feita por `PATCH /proposals/:id/updateStatus`, que publica `proposal_status_update_event`.
- Reserva de estoque ao colocar a OS em `WAITING_APPROVAL`, com movimentação `OUT`. Se o orçamento for recusado, o estoque é devolvido com movimentação `IN`.
- Link de pagamento do Mercado Pago gerado quando a OS é `FINISHED`, consumindo `os_status_finished`. O webhook `POST /payments/callback` consulta o pagamento no Mercado Pago e grava o registro em `Payment`.
- Recursos de Terraform por serviço: RDS PostgreSQL no Identity, EKS no Order e cluster MongoDB Atlas no Billing. RabbitMQ em manifest no repositório do Identity.
- New Relic nos três serviços: cada deployment tem a anotação de injeção do agente, e o recurso Instrumentation existe no Identity e no Billing (o Order Service tem apenas a anotação no deployment). Os eventos personalizados `ServiceOrderSuccess`, `ServiceOrderFailed` e `ServiceOrderStatusChange` são exclusivos do Order Service.

### Fluxo de aprovação e recusa

Os nomes das filas e exchanges abaixo são os do código. A passagem de `WAITING_APPROVAL` para a decisão do orçamento acontece no mesmo fluxo; a finalização da OS segue depois, pelo evento `os_status_finished`.

```mermaid
sequenceDiagram
    autonumber
    actor C as Atendente ou mecânico
    participant O as Order Service
    participant B as Billing Service

    O->>O: Define WAITING_APPROVAL, reserva estoque (OUT) e grava outbox
    Note over O: Worker do outbox publica em até 60 s por padrão
    O-)B: os_status_waiting_approval (order_service.events)
    B->>B: Atualiza cache da OS e cria Proposal PENDING
    C->>B: PATCH /proposals/:id/updateStatus
    alt Orçamento ACCEPTED
        B-)O: proposal_status_update_event (billing.events)
        O->>O: Consome o evento e define a OS como IN_PROGRESS
    else Orçamento REFUSED
        B-)O: proposal_status_update_event (billing.events)
        O->>O: Consome o evento, devolve o estoque (IN) e define a OS como CANCELED
    end
```

### Qualidade e testes

Os números abaixo foram medidos em dezembro de 2026, em cópias dos repositórios. Os READMEs da época informavam valores diferentes.

| Serviço | Testes que passaram | Cobertura de linhas | README da época |
|---|---|---|---|
| Order Service | 637 de 637 | 96% | 80% |
| Billing Service | 130 de 133 (3 falhas) | 92% | 95% |
| Identity Auth | 291 de 324 (33 falhas) | 71% | 83% |

Identity Auth não atinge o mínimo de 80%, e o Billing e o Identity têm falhas de teste nessa medição.

### Pendências e pontos de atenção

- O Order Service chama `POST /clients` e `DELETE /clients/:id` no Identity sem header `Authorization`. Essas rotas exigem JWT com perfil `ADMIN` ou `CLIENT` (`client.routes.js`), então, pelo código, a chamada seria recusada com 401.
- Não há serviço de execução separado. A fila de execução, a mudança de status durante diagnóstico e reparo e a reserva de estoque estão no Order Service.
- O pagamento é registrado pelo webhook, mas não atualiza o status da OS. A saga não fecha com a OS pós-pagamento.
- Os e-mails do Billing são simulados: o `EmailService` apenas escreve no log.
- Falhas ao gerar o link de pagamento são retornadas como erro e não lançadas, então o consumidor de `os_status_finished` confirma a mensagem mesmo assim.
- No Order Service, `defineStatus` grava status, reserva de estoque e outbox em operações separadas, sem `$transaction`. Se uma falhar depois de outra, o estado fica parcial.
- No Identity, a publicação no RabbitMQ acontece dentro da transação de banco (`$transaction`) na criação de cliente e mecânico e na atualização de cliente, sem outbox. Como o broker não participa da transação, a publicação e o commit podem divergir.
- O Order Service grava o status `CANCELED` ao recusar um orçamento, mas a lista de status finalizados usa `CANCELLED`. A divergência está no código.
- Não há testes BDD (cucumber ou equivalente) em nenhum dos três repositórios.
- Não há configuração de SonarQube nos workflows atuais. O histórico do Identity tem commits de SonarQube de 17/05/2026.
- Não há vídeo de demonstração da Fase 4 referenciado nesta documentação.

## Stack por fase

| Área | Fase 1 | Fase 2 | Fase 3 | Fase 4 |
|---|---|---|---|---|
| Linguagem e runtime | JavaScript, Node.js | Igual à Fase 1 | Node.js; Lambda em `nodejs18.x` | Node.js |
| HTTP | Express 5 | Express 5 | Express 5; API Gateway HTTP | Express 5 |
| Persistência | Prisma 6 e PostgreSQL | Prisma e PostgreSQL | Prisma e RDS PostgreSQL 16 | Prisma e PostgreSQL (Identity e Order); MongoDB Atlas (Billing) |
| Autenticação | JWT (login, refresh e perfis) | JWT | JWT assinado pela Lambda após validação de CPF | JWT no Identity; JWT validado nos demais serviços |
| Documentação de API | Swagger (`/api-docs`) | Swagger | Swagger | Swagger no Identity e no Order |
| Testes | Jest | Jest; testes em CI | Jest | Jest |
| Qualidade | SonarQube (out e nov/2025) | SonarQube (commits de dez/2025) | Não identificada | Histórico de SonarQube no Identity (mai/2026) |
| Contêineres | Dockerfile e docker-compose | Dockerfile, docker-compose e manifests | Imagens no Docker Hub | Imagens no Docker Hub |
| Orquestração | Não se aplica | Kubernetes com HPA | EKS com HPA | Kubernetes (EKS no Order) |
| Infraestrutura como código | Não se aplica | Terraform (cluster local com kind) | Terraform para EKS e RDS | Terraform por serviço (RDS, EKS e MongoDB Atlas) |
| CI/CD | Não se aplica | GitHub Actions | GitHub Actions em cada repositório | GitHub Actions em cada repositório |
| Mensageria | Não se aplica | Não se aplica | Não se aplica | RabbitMQ (exchanges `topic`) |
| E-mail | Não se aplica | Nodemailer (Mailpit em desenvolvimento) | Nodemailer (código mantido da Fase 2) | Simulado em log no Billing |
| Pagamento | Não se aplica | Não se aplica | Não se aplica | Mercado Pago |
| Observabilidade | Logs | Health checks | New Relic e pino (logs em JSON) | New Relic (agente nos três serviços; eventos no Order); pino nos três |

## Repositórios

| Repositório | Fase | Responsabilidade |
|---|---|---|
| [Thiteago/oficina-tech-challenge](https://github.com/Thiteago/oficina-tech-challenge) | 1 a 3 | Aplicação principal: monólito modular por contextos, Kubernetes, Terraform (Fase 2), New Relic e endpoint de validação para a Lambda (Fase 3) |
| [Thiteago/lambda-oficina-techchallenge](https://github.com/Thiteago/lambda-oficina-techchallenge) | 3 | Lambda de autenticação por CPF, atrás do API Gateway |
| [pedrosrc/infra-terraform-tech-challenge](https://github.com/pedrosrc/infra-terraform-tech-challenge) | 3 | Terraform do cluster EKS |
| [pedrosrc/database-terraform-soat](https://github.com/pedrosrc/database-terraform-soat) | 3 | Terraform do banco RDS PostgreSQL |
| [Thiteago/identity-auth](https://github.com/Thiteago/identity-auth) | 4 | Identity Auth: usuários, clientes, mecânicos e JWT |
| [pedrosrc/order-service-oficina-tech-challenge](https://github.com/pedrosrc/order-service-oficina-tech-challenge) | 4 | Order Service: OS, veículos, serviços, estoque e execução |
| [Thiteago/billing-service-oficina-tech-challenge](https://github.com/Thiteago/billing-service-oficina-tech-challenge) | 4 | Billing Service: orçamentos, pagamentos e integração com Mercado Pago |

Os repositórios de Identity Auth, Order Service, Billing Service e da Lambda responderam 404 para acesso anônimo em dezembro de 2026, ou seja, têm acesso restrito. O código consolidado do sistema está neste repositório, em `oficina-soat-monolito/` (ver [Monólito consolidado](#monólito-consolidado)).

## Evolução das decisões

| Decisão | Início (Fase 1) | Evolução | Trade-offs observados |
|---|---|---|---|
| Autenticação | Login, refresh token e perfis dentro da aplicação, com JWT | Fase 3: Lambda valida o CPF, consulta o backend e assina o JWT; a aplicação verifica o token com o mesmo segredo. Fase 4: o Identity Auth concentra usuários, clientes, mecânicos e JWT, com login, cadastro e refresh | A Lambda adiciona um salto de rede no login e exige compartilhar o segredo do JWT (ADR 003). Na Fase 4, o fluxo de CPF não aparece nas rotas do Identity |
| Dados | Um PostgreSQL com Prisma, modelo relacional com UUID, exclusão lógica e movimentações de estoque em formato de razão | Fase 3: RDS PostgreSQL fora do cluster (ADR 002). Fase 4: um banco por serviço, com PostgreSQL para Identity e Order e MongoDB Atlas para Billing, e réplicas locais de cliente e mecânico | Banco fora do cluster reduz a administração de volumes e backups, mas aumenta o custo e exige regras de rede (ADR 002). Réplicas evitam consultas síncronas, mas podem ficar defasadas |
| Comunicação | Chamadas em memória dentro do processo | Fase 3: API Gateway, Lambda e HTTP para o backend. Fase 4: REST síncrono apenas para criar cliente, e RabbitMQ com exchanges `topic` para eventos | Mensageria desacopla os serviços, mas torna o fluxo mais difícil de seguir e de depurar. A chamada síncrona de criação de cliente depende de compensação por DELETE |
| Consistência | Transação de banco apenas no cadastro de cliente e mecânico. A criação completa de OS (Fase 2) usava exclusões compensatórias | Fase 4: saga coreografada, outbox com polling no Order, retentativas, filas de falha e DLQs com cron | Consistência eventual: o outbox publica a cada 60 segundos por padrão. No Order, status, estoque e outbox não são atômicos; no Identity, a publicação ocorre dentro da transação, sem outbox (ver pendências) |
| Deploy | docker-compose | Fase 2: manifests Kubernetes, HPA de 1 a 10 réplicas por CPU, Terraform e CI/CD. Fase 3: EKS e RDS com Terraform, em repositórios separados (ADR 001). Fase 4: um pipeline e um Terraform por serviço | Repositórios separados reduzem o raio de impacto e aceleram os pipelines, mas exigem gerenciar secrets e URLs entre eles (ADR 001). Migrações por initContainer impedem que a aplicação suba com schema desatualizado, mas aumentam o tempo de subida (ADR 005) |

## Monólito consolidado

A implementação em `oficina-soat-monolito/` é posterior às fases e não é uma entrega da FIAP. Ela consolida o sistema como um monólito modular, reaproveitando o código da aplicação principal: um processo, um deploy e um PostgreSQL. Os contextos são `identity` (auth, client e mechanic), `inventory` (inventory, resources e stock_transaction), `workshop` (vehicle, services e service_order) e `billing` (proposal e payment).

Em relação às fases distribuídas:

- A saga virou transação de banco. A reserva de estoque, a geração do orçamento e o histórico da OS são gravados na mesma transação, e a recusa do orçamento devolve o estoque na mesma transação.
- A mensageria virou chamadas de serviço e eventos dentro do processo.
- A Lambda de autenticação virou parte da própria aplicação: o cliente entra em `POST /auth/login` com CPF e senha.

Os manifests Kubernetes estão em `oficina-soat-monolito/k8s`, o Terraform (cluster EKS e RDS) e os workflows desativados da versão em AWS estão em `oficina-soat-monolito/infra`, e os workflows ativos estão em `.github/workflows`, na raiz do repositório. Consulte o [README do monólito](oficina-soat-monolito/README.md) e o [README de infraestrutura](oficina-soat-monolito/infra/README.md).

### Produção: VPS da Hostinger

O monólito roda em produção em uma VPS Ubuntu da Hostinger. Docker Hub, Terraform e EKS não fazem parte desse caminho: a API atende no máximo dois usuários simultâneos.

```mermaid
flowchart LR
    Cliente["Cliente"] -->|"HTTPS 443"| Nginx["Nginx + Certbot"]
    subgraph VPS["VPS Ubuntu"]
        Nginx --> API["soat-api: Node.js 22 no PM2"]
        API -->|"127.0.0.1:5432"| PG[("PostgreSQL 17 em Docker")]
    end
    GHA["GitHub Actions"] -->|"SSH"| VPS
```

| Item | Configuração |
| --- | --- |
| Diretório | `/var/www/software-architecture-fiap/oficina-soat-monolito` |
| Runtime | Node.js 22 instalado na máquina |
| Banco | PostgreSQL 17 no container `postgresql-exhl-postgresql-1`, exposto em `127.0.0.1:5432` |
| ORM | Prisma 6.19.3 |
| Processo | PM2, nome `soat-api`, definido em [`ecosystem.config.cjs`](oficina-soat-monolito/ecosystem.config.cjs) |
| Proxy e SSL | Nginx nas portas 80 e 443, com certificado do Certbot, encaminhando para a porta da API |
| Variáveis de ambiente | `.env` na pasta do monólito, fora do versionamento |

Nginx, Certbot, o container do banco e o `.env` são configurados manualmente na VPS.

#### Deploy automático

O workflow [`deploy-vps.yml`](.github/workflows/deploy-vps.yml) roda a cada push na `main` que altere `oficina-soat-monolito/` ou o próprio workflow. Mudanças apenas em arquivos `.md`, em `k8s/` ou em `infra/` não disparam o deploy. Ele também pode ser executado manualmente pela aba Actions.

Pela conexão SSH, o workflow executa:

1. `git pull --ff-only origin main`
2. `npm ci --omit=dev` (o projeto é JavaScript, sem etapa de build)
3. `npx prisma@6.19.3 generate`
4. `npx prisma@6.19.3 migrate deploy`
5. `pm2 restart soat-api --update-env`
6. Consulta a `/health/ready`, que faz o job falhar se a API não voltar

Dois deploys nunca rodam ao mesmo tempo. A API pode ficar indisponível por alguns instantes durante a instalação das dependências e o reinício. O deploy não espera o resultado do workflow de CI e não há rollback automático.

Secrets necessários no repositório: `VPS_HOST`, `VPS_USER` e `VPS_SSH_KEY` (chave privada cuja chave pública está no `authorized_keys` desse usuário).

O `pm2 restart` mantém a definição do processo já registrada no PM2. Para aplicar uma mudança feita em `ecosystem.config.cjs`, rode uma vez na VPS:

```bash
pm2 delete soat-api
pm2 start ecosystem.config.cjs
pm2 save
```

Os workflows [`monolito-deploy.yml`](oficina-soat-monolito/infra/workflows/monolito-deploy.yml) e [`monolito-destroy.yml`](oficina-soat-monolito/infra/workflows/monolito-destroy.yml), da versão em AWS, ficam apenas como referência histórica. Por estarem fora de `.github/workflows`, o GitHub Actions não os executa.

## Colaboração

O projeto foi desenvolvido em parceria, em todas as fases, por [Pedro Leonardo](https://github.com/pedrosrc) e [Thiago](https://github.com/Thiteago).

## Conclusão

As quatro fases evoluíram uma aplicação de um monólito com Docker (Fase 1) para um conjunto de microsserviços com mensageria e saga coreografada (Fase 4). Na prática, o projeto exercitou:

- modelagem com DDD e separação em camadas (Fases 1 e 2);
- contêineres e Kubernetes, com manifests, HPA e pipelines de CI/CD (Fases 2 a 4);
- infraestrutura como código com Terraform para cluster e banco (Fases 2 a 4);
- serverless, com API Gateway e Lambda para autenticação por CPF (Fase 3);
- observabilidade, com New Relic, healthchecks e logs em JSON (Fases 3 e 4);
- mensageria com RabbitMQ, saga coreografada, outbox, retentativas e DLQs (Fase 4).

A comparação entre as fases mostrou custos concretos. No monólito, a criação completa de OS usava exclusões compensatórias quando havia falha (Fase 2), e a regra de negócio dependia de transações de banco. Nos microsserviços, o mesmo fluxo passou a depender de eventos, retentativas, filas de falha e cron de reprocessamento, com consistência eventual e pontos sem atomicidade comprovada. Em troca, cada serviço ganhou banco e pipeline próprios e pode evoluir separadamente. O monólito consolidado, posterior às fases, voltou a tratar a saga como transação de banco, o que deixa essa diferença de custo visível.

Os pontos em aberto estão listados em cada fase: o pagamento que não atualiza a OS, a chamada sem autenticação do Order ao Identity, o serviço de execução que não é separado, a cobertura do Identity abaixo do mínimo, a ausência de testes BDD e de dashboards versionados, e a configuração de rede do RDS.
