# Dados de desenvolvimento

Dados fictícios para testar o sistema localmente. Nomes, documentos, telefones e placas são inventados.

```bash
npm run migrate
npm run seed:dev
```

Rodar de novo não duplica nada: o que já existe é mantido como está, inclusive o que você alterou pela aplicação. Para voltar ao estado inicial, recrie o banco com `npx prisma migrate reset`, que **apaga todos os dados**.

A seed se recusa a rodar com `NODE_ENV=production` ou contra um banco que não seja local. Ela não entra na imagem Docker.

## Credenciais

Todas as contas usam a senha `oficina-dev-123`. O login aceita o e-mail ou, para clientes com CPF, o documento.

| E-mail | CPF | Cenário |
|---|---|---|
| `admin@dev.oficina` | | administração |
| `marcos@dev.oficina`, `paula@dev.oficina` | | mecânica |
| `ana@dev.oficina` | 100.200.301-69 | orçamento aguardando decisão e serviço entregue e pago |
| `bruno@dev.oficina` | 100.200.302-40 | um orçamento pendente com duas ordens |
| `carla@dev.oficina` | 100.200.303-20 | ordem recebida, ordem em diagnóstico, veículo excluído, sem endereço |
| `daniel@dev.oficina` | 100.200.304-01 | ordem em execução com pagamento pendente e ordem finalizada |
| `elisa@dev.oficina` | 100.200.305-92 | orçamento recusado |
| `fabio@dev.oficina` | 100.200.306-73 | cliente sem veículos |
| `gabriela@dev.oficina` | 100.200.307-54 | cadastro excluído: a entrada é recusada |
| `frota@dev.oficina` | CNPJ, entra por e-mail | pessoa jurídica com ordem cancelada |
| `hugo@dev.oficina` | | conta sem cadastro de cliente |

O catálogo inclui um insumo sem estoque (correia dentada) e um com estoque baixo (filtro de ar). Também há duas FAQs respondidas e uma pendente.

## Agendamentos

Criados a partir do próximo dia útil: um confirmado para o `DEV1A02` (Ana), um solicitado para o `DEV5E01` (Elisa) e um cancelado para o `DEV8H02` (frota).
