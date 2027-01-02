# Oficina SOAT — monólito modular

API de gestão de oficina mecânica: clientes, veículos, estoque, serviços, ordens de serviço (OS), orçamentos e pagamentos. É a consolidação, em um único processo com um único banco, do que na fase 4 estava distribuído em serviços separados.

Stack: Node.js 22, ES modules, Express 5, Prisma 6, PostgreSQL 16, Jest.

Infraestrutura (Terraform, Kubernetes e pipelines): [infra/README.md](infra/README.md).

## Arquitetura

```mermaid
flowchart LR
    Cliente([Cliente / equipe]) --> HTTP[Express]
    MP([Mercado Pago]) -- webhook --> HTTP

    subgraph Monolito[Um processo, um deploy]
        HTTP --> identity
        HTTP --> inventory
        HTTP --> workshop
        HTTP --> billing
        HTTP --> knowledge

        subgraph identity
            auth[auth]
            client[client]
            mechanic[mechanic]
        end
        subgraph inventory
            inv[inventory]
            res[resources]
            stock[stock_transaction]
        end
        subgraph workshop
            vehicle[vehicle]
            services[services]
            so[service_order]
        end
        subgraph knowledge
            faq[faq]
        end
        subgraph billing
            proposal[proposal]
            payment[payment]
        end

        so -- reserva e devolve --> stock
        so -- emite orçamento --> proposal
        proposal -- aplica decisão --> so
        workshop -. eventos pós-commit .-> bus[[event bus em processo]]
        proposal -. eventos pós-commit .-> bus
        bus -.-> payment
        bus -.-> mail[notification]
    end

    identity & inventory & workshop & billing & knowledge --> DB[(PostgreSQL)]
    payment --> MP
    mail --> SMTP([SMTP])
    payment --> SMTP
```

Cada contexto em `src/contexts` é dividido em `domain`, `application`, `infra` e `presentation`. Os módulos se chamam diretamente, em memória. O que antes era saga com mensageria virou transação de banco: `runInTransaction` (`src/shared/database/transaction.js`) propaga a transação do Prisma por `AsyncLocalStorage`, de modo que os repositórios existentes participam dela sem receber parâmetro extra. Eventos publicados dentro de uma transação só são emitidos depois do commit.

```
app.js          monta o Express (testável)
bootstrap.js    liga os listeners de e-mail e de pagamento
index.js        valida o ambiente, abre a porta e encerra de forma graciosa
routes.js       rotas HTTP
src/contexts    identity, inventory, workshop, billing, knowledge
src/shared      auth, database, domain, errors, events, http, notification, observability
prisma          schema, migrations e seed
tests           unit e integration
```

## Fluxo da ordem de serviço

```mermaid
stateDiagram-v2
    [*] --> RECEIVED
    RECEIVED --> IN_DIAGNOSIS
    IN_DIAGNOSIS --> WAITING_APPROVAL: reserva estoque e gera orçamento
    WAITING_APPROVAL --> IN_PROGRESS: orçamento ACCEPTED
    WAITING_APPROVAL --> CANCELLED: orçamento REFUSED, devolve estoque
    IN_PROGRESS --> FINISHED: baixa o estoque se não houve reserva
    FINISHED --> DELIVERED
    DELIVERED --> [*]
    CANCELLED --> [*]
```

O diagrama mostra o caminho principal. Os status abertos (`RECEIVED`, `IN_DIAGNOSIS`, `WAITING_APPROVAL`, `IN_PROGRESS`) podem ser trocados entre si e ir direto para `FINISHED` ou `CANCELLED`.

```mermaid
sequenceDiagram
    participant E as Equipe
    participant OS as service_order
    participant S as stock_transaction
    participant P as proposal
    participant Pay as payment
    participant MP as Mercado Pago

    E->>OS: PUT defineStatus WAITING_APPROVAL
    rect rgb(235, 235, 235)
        OS->>S: baixa condicional (quantity >= n)
        OS->>P: cria ou reaproveita o orçamento
        OS->>OS: grava o histórico
    end
    E->>P: PATCH updateStatus ACCEPTED ou REFUSED
    rect rgb(235, 235, 235)
        P->>OS: IN_PROGRESS, ou CANCELLED com devolução
    end
    E->>OS: PUT defineStatus FINISHED
    OS-->>Pay: evento após o commit
    Pay->>MP: cria a preferência
    Pay-->>E: e-mail ao cliente com o link
    MP->>Pay: POST /payments/callback
    Pay->>MP: consulta o pagamento
```

### Regras consolidadas

Ordem de serviço e estoque:

- O estoque sai uma única vez por OS (`Service_Order.stockReservedAt`). A transação de baixa fica vinculada à OS e não pode ser excluída pela API.
- Falta de estoque responde 400 e nada é persistido. Quantidades de estoque e de insumo por serviço são inteiros positivos.
- Cancelar a OS, ou recusar o orçamento, devolve exatamente o que foi baixado.
- OS com orçamento só vai para `IN_PROGRESS`, `FINISHED` ou `DELIVERED` se o orçamento estiver `ACCEPTED`. OS sem orçamento segue o fluxo da fase 3.
- `FINISHED` só avança para `DELIVERED`, e `DELIVERED` só é alcançado a partir de `FINISHED`. `DELIVERED` e `CANCELLED` são terminais.
- Com estoque reservado, os serviços da OS não podem ser alterados, e a OS precisa ser cancelada antes de ser excluída.
- OS com orçamento decidido não muda de serviços nem de veículo; com orçamento pendente, só muda para outro veículo do mesmo cliente.
- Não se abre OS com veículo ou serviço excluído, nem com serviço repetido. OS excluídas não aparecem nas listagens.

Orçamento:

- O preço de cada OS é gravado em `Service_Order.quotedAmount` quando ela entra no orçamento. Mudar o preço no catálogo não altera o que já foi cotado; mudar os serviços de uma OS com orçamento pendente refaz a cotação dela.
- `totalAmount` é sempre a soma das OS cobráveis: as não canceladas. Uma OS excluída antes de ser finalizada também sai; uma já finalizada continua cobrada. O total é recalculado na mesma transação que vincula, desvincula, cancela, exclui ou restaura uma OS.
- Um orçamento `REFUSED` mantém o valor que foi apresentado, mesmo com as OS canceladas pela recusa.
- `PATCH /proposals/:id` não aceita `status`, `totalAmount` nem `clientId` (400), e não altera orçamento decidido.
- Um orçamento é decidido uma única vez, e não pode ser decidido se todas as OS dele foram canceladas. A decisão move as OS não finalizadas.
- Com alguma OS já finalizada, o orçamento ainda pode ser aceito, mas não recusado (400). O aceite não altera o status das finalizadas; depois dele, a entrega é liberada e o link de pagamento é enviado com `POST /payments/proposals/:proposalId/link`, sem disparo automático.
- Uma OS excluída não é restaurada se o orçamento dela estiver `ACCEPTED` ou `REFUSED` (400), para não mudar um valor já decidido.
- O link de pagamento só é enviado para orçamento `ACCEPTED`, ainda não pago, com valor maior que zero e com todas as OS não canceladas em `FINISHED` ou `DELIVERED`.

FAQ:

- `status` é derivado de `answer` e não pode ser enviado (400). Resposta preenchida grava `ANSWERED`; ausente, `null` ou só com espaços grava `answer` nula e `PENDING`.
- No `PATCH`, omitir `answer` mantém a resposta e o status; enviá-la vazia devolve a pergunta à fila `PENDING`.
- `GET /faqs?status=PENDING|ANSWERED` filtra a lista, ordenada da mais antiga para a mais nova.
- Com o agente configurado, FAQ respondida é indexada no assistente ao ser criada ou editada e sai do índice ao voltar a `PENDING`. Se a indexação falhar, a resposta traz `indexed: false`. A exclusão só acontece depois que o assistente a remove; sem isso, responde 503.

Entrada de dados:

- Toda rota de escrita com corpo exige um objeto JSON e confere o tipo de cada campo; corpo ausente, malformado ou com tipo errado responde 400.
- E-mails são gravados e comparados sem espaços e em minúsculas. Placas são gravadas sem separadores e em maiúsculas.
- Login com e-mail ou senha errados responde a mesma mensagem. Cada refresh token vale uma única vez.

### Pagamento

| Mercado Pago | Registrado |
|---|---|
| `approved` com valor igual ao devido | `APPROVED` |
| `approved` com valor diferente do devido | `PENDING`, com o valor recebido e um aviso no log |
| `pending`, `in_process`, `in_mediation`, `authorized` | `PENDING` |
| `rejected`, `cancelled`, `refunded`, `charged_back` | `REJECTED` |
| qualquer outro | ignorado (200, com aviso no log) |

Há um pagamento por orçamento. O estado é consultado de novo no gateway com o orçamento bloqueado, e um `APPROVED` só é rebaixado por `refunded` ou `charged_back` do mesmo pagamento. Um valor divergente precisa de conferência manual no Mercado Pago; ele aparece em `GET /payments` como `PENDING`.

| Resposta do webhook | Quando |
|---|---|
| 201 | pagamento registrado ou já registrado |
| 200 | outro tópico, sem id, id não numérico ou status não tratado |
| 400 | dados do pagamento inválidos |
| 404 | pagamento inexistente no gateway |
| 503 | `MP_ACCESS_TOKEN` não configurado, gateway lento ou indisponível, ou conflito de concorrência persistente |
| 500 | outra falha ao consultar o gateway ou ao persistir |

Cada chamada ao Mercado Pago tem limite de 5 segundos e não é repetida pelo SDK; o webhook faz duas, bem abaixo dos 20 segundos da transação. Uma chamada lenta ou indisponível responde 503, e o Mercado Pago reenvia a notificação.

### Concorrência

Uma transação desfeita por deadlock ou falha de serialização é repetida até quatro vezes no total, com espera curta. Os eventos pós-commit (e-mails) são emitidos apenas pela tentativa que confirmou. Se o conflito persistir, a resposta é 503.

## Atualização de um banco existente

A migration `consolidate_billing_and_stock_reservation` cota as OS que já pertencem a um orçamento pelo preço atual dos serviços, e normaliza e-mails e placas. O `totalAmount` de orçamentos antigos só é recalculado quando uma OS deles muda.

Orçamentos `PENDING` com OS já `FINISHED` ou `DELIVERED` não são marcados como aceitos pela migration, que não inventa um aceite. Depois de confirmar com o cliente, um `ADMIN` ou `MECHANIC` registra o `ACCEPTED` em `PATCH /proposals/:id/updateStatus`.

### E-mails e placas duplicados

Registros que ficariam duplicados depois da normalização (e-mails que só diferem por maiúsculas ou espaços, placas que só diferem pela formatação) são mantidos como estão. A migration emite um `WARNING` com as duas contagens no log do PostgreSQL.

O efeito nos e-mails: o login procura primeiro o e-mail exatamente como foi digitado e só depois a forma normalizada. A conta já normalizada entra com qualquer variação de maiúsculas; a outra conta do par só entra digitando o e-mail exatamente como está gravado. Se nenhuma das duas estiver normalizada, ambas exigem a grafia exata. A senha é sempre conferida contra a conta encontrada, e nenhum cadastro novo aceita outra variação do mesmo endereço.

Para listar os casos:

```sql
SELECT LOWER(REGEXP_REPLACE("email", '^\s+|\s+$', '', 'g')) AS email, ARRAY_AGG("id") FROM "User" GROUP BY 1 HAVING COUNT(*) > 1;
SELECT UPPER(REGEXP_REPLACE("licensePlate", '[^a-zA-Z0-9]', '', 'g')) AS placa, ARRAY_AGG("id") FROM "Vehicle" GROUP BY 1 HAVING COUNT(*) > 1;
```

Para resolver um e-mail, decida com a pessoa qual conta fica e troque o e-mail da outra por um endereço diferente (`PATCH /users/:id`), ou inative-a depois da troca; em seguida grave na conta mantida o endereço em minúsculas e sem espaços. Para placas, confira o documento do veículo, corrija ou exclua o registro errado e mova as OS se necessário.

## De onde veio cada parte

| Origem | Destino no monólito |
|---|---|
| Aplicação principal (fase 3) | base de todo o código, rotas e migrations |
| Order Service | `contexts/workshop`, `contexts/inventory` e as correções de validação de veículo e de OS |
| Identity Auth | `contexts/identity` (`auth`, `client`, `mechanic`) e as correções do value object de CNPJ |
| Billing Service | `contexts/billing` (`proposal`, `payment`, gateway Mercado Pago) |
| Lambda de autenticação | `POST /auth/login`, com CPF e senha |
| Saga de aprovação e estoque | transações de banco |
| Consumidor de OS finalizada | listener em processo `Order:Closed` |

## O que foi removido e por quê

| Removido | Motivo |
|---|---|
| RabbitMQ, publishers, consumers e outbox | não há comunicação entre processos |
| MongoDB do Billing | um único banco; `Payment` virou tabela no PostgreSQL |
| Réplicas e caches de clientes, mecânicos, orçamentos e OS | os módulos leem a fonte diretamente |
| HTTP interno entre serviços, `/auth/validate-user`, `LAMBDA_INTERNAL_TOKEN` | a autenticação por CPF é local |
| E-mail simulado por `console.log` | usa o `NodemailerAdapter` |
| Deleções compensatórias do `POST /service-orders/full` | a operação é uma transação |
| `winston`, `@newrelic/winston-enricher`, `morgan`, `nodemon` | um único logger (pino) e `node --watch` |

## Como executar

### Docker Compose

```bash
cp .env.example .env
docker compose up --build
```

Sobe PostgreSQL 16, Mailpit, um job que aplica as migrations e cria o administrador, e a aplicação. Troque os valores de exemplo do `.env` antes de usar fora da sua máquina. A senha do banco entra em uma URL; use apenas caracteres que não precisem de codificação.

| Serviço | Endereço |
|---|---|
| API | http://localhost:3000 |
| Swagger | http://localhost:3000/api-docs |
| E-mails (Mailpit) | http://localhost:8025 |
| PostgreSQL | localhost:5432 (`POSTGRES_PORT`) |

Para encerrar: `docker compose down` (com `-v` para apagar os dados).

As portas publicadas podem ser trocadas no `.env`. `APP_PORT`, `POSTGRES_PORT`, `MAILPIT_UI_PORT` e `MAILPIT_SMTP_PORT` valem só para o compose.

### Local, sem container para a aplicação

```bash
cp .env.example .env
docker compose up -d postgres mailpit
npm ci
npx prisma generate
npm run migrate
npm run seed
npm run dev
```

No uso local, `DATABASE_URL` e `SMTP_PORT` precisam apontar para as portas publicadas: ao mudar `POSTGRES_PORT`, mude também a porta em `DATABASE_URL`; ao mudar `MAILPIT_SMTP_PORT`, mude `SMTP_PORT`.

### Primeiro administrador

`POST /auth/register` cria somente usuários `CLIENT`. O primeiro administrador é criado por `prisma/seed.js`, a partir de `ADMIN_EMAIL`, `ADMIN_PASSWORD` (mínimo de 8 caracteres) e, opcionalmente, `ADMIN_NAME`. O seed é idempotente e não altera um usuário existente.

| Ambiente | Como executar |
|---|---|
| Docker Compose | preencha `ADMIN_*` no `.env`; o serviço `migrate` roda o seed a cada `docker compose up` |
| Local | com `DATABASE_URL` e `ADMIN_*` no ambiente e as migrations aplicadas, `npm run seed` |
| Kubernetes | Job de execução única `k8s/jobs/create-admin-job.yaml`, seguindo o [passo "Primeiro administrador" do guia de infraestrutura](infra/README.md#8-primeiro-administrador) |

Outros administradores são promovidos por um `ADMIN` em `PATCH /users/:id`.

## Dados de desenvolvimento

`npm run seed:dev` popula um banco local com clientes, veículos, ordens em todas as etapas, orçamentos, pagamentos, estoque e FAQs. Cenários e credenciais em [`prisma/dev-seed/README.md`](prisma/dev-seed/README.md).

## Testes

```bash
npm test
npm run test:coverage
DATABASE_URL=postgresql://USUARIO:SENHA@localhost:5432/oficina_test npm run test:integration
```

- `tests/unit`: repositórios e serviços externos dublados. Cobertura mínima de 80% em `test:coverage`.
- `tests/integration`: PostgreSQL real e supertest; Mercado Pago e SMTP dublados. **Apaga os dados do banco** e por isso só roda se o nome do banco contiver `test`. Aplique as migrations antes (`npm run migrate` com a mesma `DATABASE_URL`).

## Variáveis de ambiente

Variável opcional vazia é tratada como ausente.

| Variável | Obrigatória | Descrição |
|---|---|---|
| `DATABASE_URL` | sim | conexão PostgreSQL |
| `JWT_SECRET` | sim | assinatura dos tokens |
| `PORT` | não | padrão 3000 |
| `NODE_ENV` | não | `production` mantém a verificação TLS padrão do SMTP sem autenticação e libera CORS somente para `https://soat.pedroleo.dev` |
| `LOG_LEVEL` | não | nível do pino, padrão `info` |
| `SMTP_HOST`, `SMTP_PORT` | não | padrão `localhost:1025` |
| `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | não | TLS e autenticação |
| `MP_ACCESS_TOKEN` | não | sem ele o link de pagamento não é gerado |
| `MP_WEBHOOK_URL` | não | URL pública de `/payments/callback` |
| `PAYMENT_RETURN_URL` | não | retorno do checkout; o retorno automático exige `https` |
| `PORTAL_URL` | não | endereço do portal usado nos links de redefinição de senha; padrão `http://localhost:3001` |
| `NEW_RELIC_ENABLED`, `NEW_RELIC_APP_NAME`, `NEW_RELIC_LICENSE_KEY` | não | o agente só é carregado com `true` e licença |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` | seed | primeiro administrador |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | compose | credenciais do banco local |
| `POSTGRES_PORT`, `APP_PORT`, `MAILPIT_UI_PORT`, `MAILPIT_SMTP_PORT` | não | portas publicadas pelo compose |

## Rotas principais

| Rota | Acesso | Função |
|---|---|---|
| `POST /auth/login` | público | entrada por CPF ou e-mail com senha |
| `POST /auth/register`, `/auth/refresh` | público | auto-registro e renovação de token |
| `POST /auth/password/forgot`, `/auth/password/reset` | público | recuperação de acesso |
| `POST /auth/password/change` | autenticado | troca de senha |
| `GET`, `POST /clients/me` | CLIENT | consulta e criação do próprio cadastro |
| `/users`, `/clients`, `/mechanics` | ver Swagger | cadastro |
| `/resources`, `/stock-transactions`, `/inventory` | ADMIN, MECHANIC | insumos e estoque |
| `/vehicles` | autenticado; `restore` só ADMIN, MECHANIC | veículos |
| `/services` | ADMIN, MECHANIC | catálogo de serviços |
| `/appointments` | ver [Agendamento](#agendamento) | agenda da oficina |
| `/assistant` | ver [Assistente](#assistente) | chat do cliente com o agente |
| `POST /service-orders`, `POST /service-orders/full` | ADMIN, MECHANIC | abertura de OS |
| `PUT /service-orders/:id/defineStatus` | ADMIN, MECHANIC | mudança de status |
| `GET /service-orders/client/:clientId` | ADMIN, MECHANIC, CLIENT (só o próprio) | OS de um cliente |
| `GET /service-orders/details/average_execution` | ADMIN | tempo médio de execução |
| `/proposals`, `PATCH /proposals/:id/updateStatus` | ADMIN, MECHANIC | orçamentos e decisão |
| `GET /proposals/:id` | ADMIN, MECHANIC, CLIENT (só o próprio) | consulta de um orçamento |
| `POST /proposals/:id/decision` | CLIENT (só o próprio) | aprovação ou recusa pelo portal, com o total e as ordens apresentados |
| `/faqs` | ADMIN | base de conhecimento do assistente de IA |
| `POST /payments/callback` | público | webhook do Mercado Pago |
| `GET /payments` | ADMIN | pagamentos |
| `POST /payments/proposals/:proposalId/link` | ADMIN, MECHANIC | reenvio do link |
| `GET /health/live`, `/health/ready` | público | probes |

Respostas nunca incluem o campo `password`.

## Entrada com senha

`POST /auth/login` recebe `identifier` e `password`. Com `@` o identificador é tratado como e-mail; caso contrário precisa ser um CPF válido, com ou sem pontuação. CNPJ não é aceito: clientes pessoa jurídica entram por e-mail. O campo `email` continua aceito como sinônimo de `identifier`.

| Resposta | Quando |
|---|---|
| `400` | campo ausente ou identificador que não é CPF nem e-mail |
| `401` | conta inexistente ou senha errada, com a mesma mensagem |
| `403` | senha correta de um usuário inativo ou cadastro excluído |
| `429` | mais de 5 tentativas no mesmo identificador em 15 minutos; `Retry-After` informa a espera |

A contagem fica no banco, vale para todas as réplicas e é zerada por um acesso correto. O identificador é guardado apenas como hash SHA-256.

## Cadastro e senha

`POST /auth/register` recebe `name`, `email`, `password`, `role` (somente `CLIENT`), `document` (CPF), `phone` e, opcionalmente, `address`, e cria o usuário e o cadastro de cliente na mesma transação. Contas antigas sem cadastro o completam em `POST /clients/me`. Um CPF já cadastrado nunca é vinculado a outra conta: quem foi cadastrado pela oficina define a própria senha pela recuperação de acesso.

| Rota | Corpo | Comportamento |
|---|---|---|
| `POST /auth/password/forgot` | `identifier` | responde `202` com a mesma mensagem exista ou não a conta; até 3 pedidos por identificador em 15 minutos |
| `POST /auth/password/reset` | `token`, `password` | link de 30 minutos e uso único; libera o login bloqueado |
| `POST /auth/password/change` | `currentPassword`, `newPassword` | devolve um novo par de tokens |

Qualquer troca de senha, inclusive por um `ADMIN`, invalida os refresh tokens e os tokens de acesso já emitidos. No banco fica apenas o hash do token de redefinição. O link é `<PORTAL_URL>/redefinir-senha?token=...`, e em desenvolvimento o e-mail aparece no Mailpit.

## Agendamento

O cliente escolhe o veículo, os serviços e um horário. O pedido nasce `REQUESTED`, a equipe confirma (`CONFIRMED`) e, na chegada do veículo, abre a ordem de serviço (`COMPLETED`). Agendamentos feitos pela equipe já nascem confirmados. Cliente e equipe podem cancelar o que ainda está ativo (`CANCELLED`).

| Rota | Acesso | Função |
|---|---|---|
| `GET /appointments/services` | autenticado | serviços que podem ser agendados, sem insumos |
| `GET /appointments/availability?date=AAAA-MM-DD` | autenticado | horários com vaga |
| `GET`, `POST /appointments` | autenticado | lista (filtros `status` e `date`) e agendamento |
| `GET /appointments/:id`, `PATCH /appointments/:id/cancel` | autenticado | consulta e cancelamento |
| `PATCH /appointments/:id/confirm`, `POST /appointments/:id/check-in` | ADMIN, MECHANIC | confirmação e abertura da OS |

Regras:

- Horas cheias, de segunda a sexta, das 8h às 18h, no fuso `America/Sao_Paulo`, até 60 dias à frente. `scheduledAt` é ISO 8601 com fuso.
- 2 vagas por hora. Cancelar libera a vaga.
- Um agendamento ativo por veículo, o que também torna a repetição do mesmo pedido inofensiva.
- O `CLIENT` só vê e altera agendamentos dos próprios veículos; os de outros respondem 404.
- Agendamentos de veículo ou cliente excluído deixam de aparecer e de ocupar vaga.

`SCHEDULE_OPEN_HOUR`, `SCHEDULE_CLOSE_HOUR`, `SCHEDULE_SLOTS_PER_HOUR` e `SCHEDULE_HORIZON_DAYS` ajustam esses valores. Feriados não são considerados.

## Veículos

- A exclusão é lógica e recusada enquanto houver ordem de serviço em andamento. Agendamentos do veículo excluído deixam de valer.
- O cliente não vê nem altera veículos excluídos; a equipe continua vendo, para poder restaurar.
- Placa e chassi são únicos entre veículos ativos, por índice parcial (o Prisma não o declara no schema). Restaurar é recusado se outro veículo ativo já os usa.

## Assistente

O cliente conversa com o agente (`../oficina-soat-ai-agent`) somente por esta API, que define quem ele é.

| Rota | Acesso | Função |
|---|---|---|
| `POST /assistant/chat` | CLIENT | envia a mensagem; devolve a resposta e as ações a confirmar |
| `POST /assistant/actions/:id/confirm`, `/discard` | CLIENT | executa ou descarta uma ação proposta |
| `GET /assistant/tools/appointments` | token delegado | agendamentos do cliente, para o agente |
| `POST /assistant/tools/appointments/:id/cancellation` | token delegado | propõe um cancelamento |
| `GET /assistant/tools/vehicles` | token delegado | veículos do cliente |
| `GET /assistant/tools/profile` | token delegado | cadastro do cliente, com o documento mascarado |
| `POST /assistant/tools/profile/changes`, `/email` | token delegado | propõe alterar o cadastro ou o e-mail |
| `POST /auth/email/confirm` | público, com o token do e-mail | conclui a troca de e-mail |
| `GET /assistant/tools/budgets` | token delegado | orçamentos do cliente, com veículos e serviços |
| `POST /assistant/tools/budgets/:id/approval`, `/refusal` | token delegado | propõe aprovar ou recusar um orçamento |
| `GET /assistant/tools/orders`, `/:id` | token delegado | ordens do cliente, sem mecânico, insumos nem observações internas |
| `POST /assistant/tools/vehicles`, `/:id/changes`, `/:id/removal` | token delegado | propõe cadastro, alteração ou exclusão de veículo |

- O cliente só decide o próprio orçamento, pendente e com todas as ordens cobradas aguardando aprovação. Se total, ordens ou serviços mudarem antes do clique, a decisão é recusada.
- Pedir a decisão contrária descarta a proposta anterior: nunca há botões de aprovar e recusar o mesmo orçamento ao mesmo tempo.
- A troca de e-mail exige a senha, digitada fora do chat (`confirm` com `password`, no máximo 5 tentativas em 15 minutos). O endereço só muda pelo link enviado ao novo e-mail, válido por 30 minutos; o endereço atual é avisado. CPF e CNPJ não são alterados pelo assistente.
- O agente recebe um token de 2 minutos que não vale nas demais rotas e não confirma ações.
- O modelo apenas propõe alterações. A execução depende do botão do cliente, em até 10 minutos, revalida posse e regras e acontece uma única vez.
- Toda ação proposta fica registrada em `AssistantAction`, com situação e horário da decisão. O conteúdo das mensagens não é gravado.
- Cada cliente pode enviar 15 mensagens por minuto, de até 1000 caracteres.

`AI_AGENT_URL` e `AI_AGENT_API_KEY` ligam o canal; sem elas o chat responde 503.

## Política de acesso do perfil CLIENT

`ADMIN` e `MECHANIC` acessam registros de qualquer cliente, conforme a tabela acima. O `CLIENT` acessa somente o que pertence ao cadastro de cliente ativo vinculado ao usuário autenticado. A posse é resolvida no banco, na própria consulta ou na mesma transação da escrita (`src/shared/auth/ownership.js`); nada do corpo, da query ou do token a define.

| Rota | `CLIENT` |
|---|---|
| `GET`, `PATCH`, `DELETE /clients/:id`, `POST /clients/findByDocument` | somente o próprio cadastro; no `PATCH`, só `phone` e `address` |
| `GET /clients`, `POST /clients`, `PATCH /clients/:id/restore` | 403 |
| `GET /vehicles` | somente os próprios |
| `POST /vehicles` | cria no próprio cadastro; `clientId` do corpo é ignorado |
| `GET`, `PATCH`, `DELETE /vehicles/:id` | somente os próprios; não transfere para outro cliente |
| `PATCH /vehicles/:id/restore` | 403 |
| `GET /service-orders/client/:clientId`, `GET /proposals/:id` | somente os próprios |

`document` e `documentType` identificam o cliente na entrada por CPF: só o `ADMIN` os altera, e um `CLIENT` que os envie recebe 400.

Registro de terceiro responde 404, igual ao inexistente. Um `CLIENT` sem cadastro de cliente recebe 404, ou lista vazia em `GET /vehicles`.

`POST /clients` é restrito a `ADMIN` porque sempre cria um usuário novo junto com o cadastro, e por isso não serviria para um `CLIENT` autenticado cadastrar a si mesmo, o que é feito em `POST /clients/me`. A equipe também cadastra clientes: `ADMIN` em `POST /clients`, `ADMIN` ou `MECHANIC` em `POST /service-orders/full`.

As escritas em clientes, veículos, mecânicos, serviços, insumos, ordens de serviço, orçamentos e usuários aceitam apenas campos de uma lista por operação; os demais são ignorados.

## Limitações conhecidas

Segurança:

- O auto-cadastro não comprova a posse do CPF nem do e-mail: quem se cadastrar com o CPF de outra pessoa, antes de a oficina cadastrá-la, ocupa o documento.
- O limite de tentativas do login é por identificador, não por origem: não contém a tentativa de uma mesma senha em muitas contas, e quem conhece um CPF ou e-mail consegue bloquear a entrada daquela conta por 15 minutos.
- `/auth/register` e `/auth/refresh` não têm limitação de taxa.
- Trocar a senha não invalida um token emitido no mesmo segundo da troca.
- Erros de unicidade (CPF, VIN, placa e e-mail) revelam que o valor já está em uso.
- O webhook não valida assinatura; ele confia apenas na consulta ao gateway.

Consistência e operação:

- **Os eventos não têm entrega durável.** Se o processo cair entre o commit e o envio, o e-mail ou o link se perde; não há nova tentativa. O link pode ser reenviado manualmente.
- Se duas OS do mesmo orçamento terminarem ao mesmo tempo, o cliente pode receber o link duas vezes.
- A consulta ao gateway no webhook é feita com o orçamento bloqueado no banco; um gateway lento segura o bloqueio por até cerca de 5,5 segundos.
- Mover uma OS para outro orçamento pode deixar o anterior sem nenhuma OS e com valor zero.
- A relação entre cliente e endereço é obrigatória no banco: criar cliente sem `address` responde 400 com mensagem genérica.
- Parte das rotas herdadas ainda responde 400 com mensagem genérica para erros de integridade.
- A integração com o Mercado Pago e o envio por um SMTP autenticado não foram exercitados contra os serviços reais.
