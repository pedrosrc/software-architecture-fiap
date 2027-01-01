# oficina-soat-ai-agent

Assistente de IA de suporte da oficina (Google ADK + FastAPI + pgvector), integrado ao `oficina-soat-monolito`.

## Preparação

```bash
python3 -m venv .venv && source .venv/bin/activate
pip install -e '.[dev]'
cp .env.example .env          # se ainda não existir; preencha as variáveis
docker compose up -d --wait   # Postgres com pgvector na porta 5434
python -m app.core.database   # opcional: a API também executa o script ao iniciar
```

O banco é separado do monolito de propósito: a imagem `postgres:16-alpine` dele não tem o
`pgvector`, e uma tabela fora do Prisma no mesmo schema seria acusada como *drift* pelo
`prisma migrate dev`.

### Token do monolito

`POST /faqs` exige um usuário ADMIN. Com o monolito no ar, copie o `access_token` para `NODE_API_TOKEN`:

```bash
curl -s -X POST http://localhost:3000/auth/login -H 'Content-Type: application/json' \
  -d '{"email":"<ADMIN_EMAIL>","password":"<ADMIN_PASSWORD>"}'
```

O token expira em 1h. Depois disso o agente avisa o usuário que não conseguiu registrar a dúvida.

## 1. API

```bash
uvicorn app.main:app --reload --port 8000
```

| Método | Rota | Autenticação |
| --- | --- | --- |
| `GET` | `/health` | não |
| `POST` | `/api/chat` | `X-Internal-API-Key` |
| `POST` | `/api/faq/index` | `X-Internal-API-Key` |
| `DELETE` | `/api/faq/index/{faq_id}` | `X-Internal-API-Key` |

```bash
curl -X POST localhost:8000/api/faq/index -H "X-Internal-API-Key: $INTERNAL_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"faq_id":"1","question":"Qual o horário de funcionamento?","answer":"De segunda a sexta, das 8h às 18h."}'

curl -X POST localhost:8000/api/chat -H "X-Internal-API-Key: $INTERNAL_API_KEY" \
  -H 'Content-Type: application/json' \
  -d '{"session_id":"s1","user_id":"u1","message":"Que horas vocês abrem?"}'
```

O histórico das sessões fica em memória: é perdido ao reiniciar e exige um único worker.

### Canal do cliente

O cliente conversa pelo monolito (`POST /assistant/chat`), que o autentica e chama `/api/chat`
com um `delegation_token` de 2 minutos. As tools de conta usam apenas esse token, nunca um
identificador informado na conversa, e ele não entra no contexto do modelo. Sem o token (como
no `curl` abaixo ou no playground), elas respondem que os dados da conta não estão disponíveis.

| Tool | O que faz |
| --- | --- |
| `listar_meus_agendamentos` | consulta os agendamentos do cliente |
| `cancelar_agendamento` | propõe o cancelamento; só o botão do cliente executa |
| `listar_meus_veiculos` | consulta os veículos do cliente |
| `consultar_meus_dados` | consulta o cadastro, com o documento mascarado |
| `alterar_meus_dados`, `solicitar_troca_de_email` | propõem a mudança; a troca de e-mail pede a senha fora do chat |
| `listar_meus_orcamentos` | consulta os orçamentos, com veículos, serviços e total |
| `aprovar_orcamento`, `recusar_orcamento` | propõem a decisão; só o botão do cliente executa |
| `listar_minhas_ordens`, `detalhar_ordem` | consultam as ordens, a situação em linguagem simples e o orçamento |
| `cadastrar_veiculo`, `alterar_veiculo`, `excluir_veiculo` | propõem a mudança; só o botão do cliente executa |

No monolito, configure `AI_AGENT_URL` e `AI_AGENT_API_KEY` (o mesmo valor de `INTERNAL_API_KEY`).

Quando o agente registra uma dúvida, a sessão guarda o id dela. Antes de responder cada nova mensagem do mesmo
cliente, o agente procura a resposta da equipe e, se ainda não houver, pergunta ao modelo qual das FAQs
parecidas responde à dúvida. A resposta encontrada abre a mensagem seguinte, uma única vez. Reiniciar a API
perde esse acompanhamento, como o restante do histórico.

O monolito indexa a FAQ no agente ao respondê-la ou editá-la e a remove ao excluí-la ou reabri-la. As FAQs
criadas pela seed não passam pela API: salve-as de novo no painel para indexá-las.

## 2. Playground do ADK

```bash
adk web app/agent
```

Abra http://127.0.0.1:8000 e selecione `support_agent`. Se a API já estiver na porta 8000, use `--port 8001`.
O playground não tem autenticação e usa o banco e o monolito reais do `.env`.

## Testes

```bash
pytest
```

`tests/test_api_contract.py` usa as ferramentas de conta contra uma API de verdade e fica de fora do `pytest` comum. Para rodar, suba o monólito com `npm run seed:dev` num banco recém-criado (o teste altera os dados) e informe `CONTRACT_API_URL` e `CONTRACT_JWT_SECRET`, o mesmo `JWT_SECRET` da API. O CI faz isso a cada mudança no agente ou no monólito.
