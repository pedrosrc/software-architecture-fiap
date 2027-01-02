# Infraestrutura do monólito

Infraestrutura como código do `oficina-soat-monolito`: Terraform para a AWS (`infra/terraform`), manifests Kubernetes (`k8s/`) e workflows do GitHub Actions (`infra/workflows/`, desativados).

> **Estado da validação:** nada aqui foi aplicado na AWS. Não houve `terraform plan`, `apply` ou `destroy`, e os workflows não foram executados no GitHub. A validação foi somente estática: `terraform fmt` e `validate`, kubeconform, renderização dos templates com valores fictícios e actionlint. O recurso `Instrumentation` não teve o schema validado, por ser um CRD.

Os comandos abaixo partem do diretório `oficina-soat-monolito/`.

## Recursos criados

| Recurso | Detalhes |
| --- | --- |
| Cluster EKS | `soat-k8s-cluster`, autenticação `API_AND_CONFIG_MAP`, role `LabRole` |
| Node group | `tech-challenge-nodes`, `t3.small` on-demand, 2 nós (mínimo 1, máximo 3) |
| Add-on `metrics-server` | Necessário para o HPA |
| RDS PostgreSQL | 16.10, `db.t3.micro`, 20 GB gp2, criptografado, privado |
| Subnet group e security group do RDS | Porta 5432 liberada somente para o security group do cluster |

A VPC padrão, as subnets e a `LabRole` já existem na conta e são apenas consultadas. As subnets são filtradas pelas zonas `a`, `b`, `c`, `d` e `f` de `us-east-1`. A `us-east-1e` fica de fora de propósito, porque o EKS não aceita o control plane nela.

```
infra/terraform/
├── versions.tf               provider e backend s3 parcial
├── main.tf                   rede, role e chamada dos módulos
├── variables.tf
├── outputs.tf
├── terraform.tfvars.example
├── .terraform.lock.hcl       hashes linux_amd64 e darwin_arm64
└── modules/
    ├── cluster/              EKS, node group, metrics-server
    └── database/             RDS e security group
```

## Origem de cada parte

| Parte | Repositório original |
| --- | --- |
| `modules/cluster` | `infra-terraform-tech-challenge` |
| `modules/database` | `database-terraform-soat` |
| `k8s/` e pipelines | `oficina-tech-challenge`, com referências dos serviços `order-service`, `identity-auth` e `billing-service` |

## O que mudou e por quê

| Antes | Agora | Motivo |
| --- | --- | --- |
| Dois repositórios, dois states | Uma raiz, um state | Um único ciclo de vida, e o banco depende do security group do cluster |
| Cada projeto consultava a rede | Rede resolvida uma vez na raiz | Cluster e banco usam as mesmas subnets |
| RDS público, 5432 aberto para `0.0.0.0/0` | RDS privado, acessível só pelo cluster | Só a aplicação acessa o banco, e a migration roda em initContainer |
| Armazenamento sem criptografia declarada | `storage_encrypted = true` | Proteção dos dados em repouso |
| Bucket de state fixo | Backend parcial | O bucket pertence a quem implanta |
| `.terraform.lock.hcl` ignorado | Versionado | Mesma versão de provider em todas as execuções |
| `apply` automático a cada push na `main` | Deploy somente manual | Evitar custo e execução sem os segredos configurados |
| Nome do cluster diferente entre pipeline e Terraform | Lido de `terraform output` | Fonte única |
| `kubectl set image` só no container principal | Imagem renderizada nos dois containers | O initContainer ficava em `latest` |
| ConfigMap não referenciado | Referenciado nos dois containers | A configuração não chegava à aplicação |
| Container como root | `runAsUser: 1000` (`node`) e sem capabilities | Menor privilégio |
| Memória 128Mi/256Mi | 256Mi/512Mi, CPU 200m/1000m | Node mais o agente New Relic |

`skip_final_snapshot` continua `true` por padrão, porque o AWS Academy costuma bloquear o snapshot final. **Com isso, o `destroy` apaga os dados sem backup.** Em outra conta, use `false`.

### O que não veio

- **Lambda e API Gateway:** a autenticação por CPF virou parte do próprio monólito, em `POST /auth/login`, com senha. Com isso não há `LAMBDA_INTERNAL_TOKEN` nem segredo JWT compartilhado entre deploys. Também deixam de existir a borda gerenciada e a escala independente do login.
- **MongoDB Atlas e RabbitMQ:** o monólito usa um só banco PostgreSQL e eventos em processo.

## Credenciais

Nenhuma credencial fica em arquivo versionado.

| Onde | Como é lida |
| --- | --- |
| Terraform | `TF_VAR_db_password` e variáveis `AWS_*` |
| Secret da aplicação | `envsubst` sobre `k8s/templates/secret.template.yaml`, enviado direto ao `kubectl` |
| imagePullSecret `regcred` | `kubectl create secret docker-registry` a partir de variáveis |
| GitHub Actions | Secrets e variables do repositório |

O state do Terraform contém a senha do banco. Mantenha o bucket privado.

## Passo a passo na AWS

Requisitos: Terraform 1.10 ou superior, AWS CLI, `kubectl`, `envsubst`, `jq`, Docker e, para o New Relic, Helm.

### 1. Credenciais e bucket de state

```bash
export AWS_ACCESS_KEY_ID="..."
export AWS_SECRET_ACCESS_KEY="..."
export AWS_SESSION_TOKEN="..."
export AWS_REGION="us-east-1"
export TF_STATE_BUCKET="nome-unico-do-seu-bucket"

aws s3api create-bucket --bucket "$TF_STATE_BUCKET" --region us-east-1
aws s3api put-bucket-versioning --bucket "$TF_STATE_BUCKET" \
  --versioning-configuration Status=Enabled
```

### 2. Init e apply

```bash
read -rs TF_VAR_db_password && export TF_VAR_db_password

terraform -chdir=infra/terraform init \
  -backend-config="bucket=$TF_STATE_BUCKET" \
  -backend-config="key=oficina-soat-monolito/terraform.tfstate" \
  -backend-config="region=$AWS_REGION"
terraform -chdir=infra/terraform plan -out=tfplan
terraform -chdir=infra/terraform apply tfplan
```

A senha precisa de ao menos 8 caracteres, sem `/`, `@`, aspas duplas ou espaço. Para ajustar outros valores, copie `terraform.tfvars.example` para `terraform.tfvars`, que é ignorado pelo git. A criação do EKS leva cerca de 15 a 20 minutos.

### 3. Kubeconfig

```bash
aws eks update-kubeconfig --region "$AWS_REGION" \
  --name "$(terraform -chdir=infra/terraform output -raw cluster_name)"
kubectl get nodes
```

### 4. metrics-server

O EKS não traz o `metrics-server` por padrão, então o módulo `cluster` o instala como add-on. Se a conta bloquear add-ons, aplique com `-var install_metrics_server=false` e instale manualmente:

```bash
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml
kubectl top nodes
```

### 5. Imagem

```bash
export IMAGE="seu-usuario/oficina-soat-monolito:$(git rev-parse --short HEAD)"
docker build -t "$IMAGE" .
docker push "$IMAGE"
```

### 6. Secrets

```bash
export JWT_SECRET="$(openssl rand -hex 32)"
export SMTP_HOST="" SMTP_PORT="587" SMTP_SECURE="false" SMTP_USER="" SMTP_PASS=""
export MP_ACCESS_TOKEN="" MP_WEBHOOK_URL="" PAYMENT_RETURN_URL="" PORTAL_URL=""
export NEW_RELIC_LICENSE_KEY=""
export DATABASE_URL="postgresql://$(terraform -chdir=infra/terraform output -raw db_user):$(jq -rn --arg v "$TF_VAR_db_password" '$v|@uri')@$(terraform -chdir=infra/terraform output -raw db_endpoint)/$(terraform -chdir=infra/terraform output -raw db_name)?sslmode=require"

envsubst '$DATABASE_URL $JWT_SECRET $SMTP_HOST $SMTP_PORT $SMTP_SECURE $SMTP_USER $SMTP_PASS $MP_ACCESS_TOKEN $MP_WEBHOOK_URL $PAYMENT_RETURN_URL $PORTAL_URL $NEW_RELIC_LICENSE_KEY' \
  < k8s/templates/secret.template.yaml | kubectl apply -f -

kubectl create secret docker-registry regcred \
  --docker-server=https://index.docker.io/v1/ \
  --docker-username="$DOCKER_USERNAME" \
  --docker-password="$DOCKER_PASSWORD" \
  --dry-run=client -o yaml | kubectl apply -f -
```

O template usa blocos literais, então aspas, barras invertidas, `#` e `:` não precisam de escape. Os valores devem ter uma única linha.

### 7. Deploy

`k8s/deployment.yaml` contém `${IMAGE}` e precisa passar pelo `envsubst`. Por isso, não use `kubectl apply -f k8s/`.

```bash
kubectl apply -f k8s/configmap.yaml
envsubst '$IMAGE' < k8s/deployment.yaml | kubectl apply -f -
kubectl apply -f k8s/service.yaml -f k8s/hpa.yaml
kubectl rollout status deployment/oficina-soat-monolito
kubectl get svc svc-oficina-soat-monolito
```

A aplicação responde na porta 80 do endereço do Load Balancer. Depois de conhecer esse endereço, preencha `MP_WEBHOOK_URL` com `http://<endereco>/payments/callback`, reaplique o secret e rode `kubectl rollout restart deployment/oficina-soat-monolito`. Mudanças em Secret ou ConfigMap não reiniciam os pods sozinhas.

**Migrations:** o initContainer roda `npx prisma migrate deploy` em cada pod novo. Com várias réplicas, o Prisma serializa as execuções com um [advisory lock](https://www.prisma.io/docs/orm/prisma-migrate/workflows/development-and-production) no PostgreSQL. O timeout do lock é de 10 segundos e não é configurável: se uma migration demorar mais, os outros initContainers falham, o Kubernetes os reinicia e eles passam quando o lock é liberado.

### 8. Primeiro administrador

`/auth/register` cria somente usuários `CLIENT`. O primeiro `ADMIN` é criado pelo seed (`prisma/seed.js`), em um Job de execução única. As variáveis `ADMIN_*` ficam em um Secret temporário, nunca no Secret da aplicação. Rode depois do deploy, com `IMAGE` apontando para a mesma imagem implantada.

```bash
read -r -p "E-mail do administrador: " ADMIN_EMAIL
read -r -s -p "Senha (mínimo de 8 caracteres): " ADMIN_PASSWORD && echo
ADMIN_NAME="Administrador"

kubectl delete job oficina-soat-monolito-create-admin --ignore-not-found
kubectl delete secret oficina-soat-monolito-admin --ignore-not-found

printf 'ADMIN_EMAIL=%s\nADMIN_PASSWORD=%s\nADMIN_NAME=%s\n' \
  "${ADMIN_EMAIL:?}" "${ADMIN_PASSWORD:?}" "$ADMIN_NAME" \
  | kubectl create secret generic oficina-soat-monolito-admin --from-env-file=/dev/stdin

envsubst '$IMAGE' < k8s/jobs/create-admin-job.yaml | kubectl apply -f -
kubectl wait --for=condition=complete job/oficina-soat-monolito-create-admin --timeout=5m
kubectl logs job/oficina-soat-monolito-create-admin

kubectl delete secret oficina-soat-monolito-admin
unset ADMIN_EMAIL ADMIN_PASSWORD ADMIN_NAME
```

A senha chega ao `kubectl` pela entrada padrão, portanto não aparece na lista de processos nem no histórico do shell. O log deve mostrar `Administrador criado.`. Se o e-mail já existir, o seed não altera o usuário e informa o perfil atual. Se o `wait` falhar, consulte o log e apague o Secret temporário antes de tentar de novo. O Kubernetes remove o Job 5 minutos após o término.

Nenhum workflow executa esse Job.

### 9. Destroy

Remova o Service antes. Caso contrário, o Load Balancer criado pelo Kubernetes, que não está no state, continua gerando custo e pode travar a remoção da rede.

```bash
kubectl delete -f k8s/service.yaml
terraform -chdir=infra/terraform destroy
```

## GitHub Actions

O deploy em produção é feito na VPS, como descrito no [README da raiz](../../README.md#produção-vps-da-hostinger). Os workflows de deploy e destroy na AWS ficam em [`infra/workflows/`](workflows/) como referência histórica. Para voltar a usá-los, mova-os para `.github/workflows/`.

| Workflow | Disparo | O que faz |
| --- | --- | --- |
| `monolito-ci.yml` | push e pull request no monólito | testes unitários, testes de integração com PostgreSQL 16, build da imagem sem push, `terraform fmt` e `validate` |
| `monolito-deploy.yml` | desativado (era manual) | build e push da imagem, `plan` e `apply` (opção `infra-e-aplicacao`), secrets e rollout |
| `monolito-destroy.yml` | desativado (era manual, digitando `destruir`) | remove o Load Balancer e roda `terraform destroy` |

| Tipo | Nomes |
| --- | --- |
| Secrets obrigatórios | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN`, `DB_PASSWORD`, `JWT_SECRET`, `DOCKER_USERNAME`, `DOCKER_PASSWORD` |
| Secrets opcionais | `SMTP_USER`, `SMTP_PASS`, `MP_ACCESS_TOKEN`, `NEW_RELIC_LICENSE_KEY` |
| Variables | `TF_STATE_BUCKET` (obrigatória), `AWS_REGION`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `MP_WEBHOOK_URL`, `PAYMENT_RETURN_URL`, `PORTAL_URL` |

As credenciais do AWS Academy expiram e precisam ser atualizadas a cada sessão. Os valores padrão de `availability_zones` só valem para `us-east-1`.

## Execução em cluster local

Exemplo com kind (também funciona com minikube ou Docker Desktop):

```bash
kind create cluster --name monolito-local
docker build -t oficina-soat-monolito:local .
kind load docker-image oficina-soat-monolito:local --name monolito-local

export LOCAL_DB_PASSWORD="$(openssl rand -hex 16)"
kubectl run postgres-local --image=postgres:16 --port=5432 \
  --env="POSTGRES_PASSWORD=$LOCAL_DB_PASSWORD" --env="POSTGRES_DB=oficinadb"
kubectl expose pod postgres-local --port=5432

export DATABASE_URL="postgresql://postgres:$LOCAL_DB_PASSWORD@postgres-local:5432/oficinadb"
export JWT_SECRET="$(openssl rand -hex 32)"
export SMTP_HOST="" SMTP_PORT="587" SMTP_SECURE="false" SMTP_USER="" SMTP_PASS=""
export MP_ACCESS_TOKEN="" MP_WEBHOOK_URL="" PAYMENT_RETURN_URL="" PORTAL_URL="" NEW_RELIC_LICENSE_KEY=""
envsubst '$DATABASE_URL $JWT_SECRET $SMTP_HOST $SMTP_PORT $SMTP_SECURE $SMTP_USER $SMTP_PASS $MP_ACCESS_TOKEN $MP_WEBHOOK_URL $PAYMENT_RETURN_URL $PORTAL_URL $NEW_RELIC_LICENSE_KEY' \
  < k8s/templates/secret.template.yaml | kubectl apply -f -

kubectl apply -f k8s/configmap.yaml
IMAGE=oficina-soat-monolito:local envsubst '$IMAGE' < k8s/deployment.yaml | kubectl apply -f -
kubectl apply -f k8s/service.yaml -f k8s/hpa.yaml
kubectl port-forward svc/svc-oficina-soat-monolito 3000:80
```

Para criar o administrador, use os comandos do [passo 8](#8-primeiro-administrador) com `IMAGE=oficina-soat-monolito:local` exportada.

O `regcred` não é necessário para uma imagem carregada localmente. O Service fica com IP externo pendente, o que é esperado. Para o HPA funcionar localmente, instale o `metrics-server` (no kind, acrescente o argumento `--kubelet-insecure-tls`). Para remover tudo: `kind delete cluster --name monolito-local`.

## Observabilidade

- A aplicação expõe `/health/live` (liveness e startup) e `/health/ready` (readiness).
- O agente New Relic é injetado pelo [k8s-agents-operator](https://docs.newrelic.com/docs/kubernetes-pixie/kubernetes-integration/installation/k8s-agent-operator/), que instala o CRD `Instrumentation`. Por isso `k8s/newrelic/instrumentation.yaml` é aplicado à parte.

```bash
helm repo add k8s-agents-operator https://newrelic.github.io/k8s-agents-operator
helm upgrade --install k8s-agents-operator k8s-agents-operator/k8s-agents-operator \
  --namespace newrelic --create-namespace \
  --set licenseKey="$NEW_RELIC_LICENSE_KEY"
kubectl apply -f k8s/newrelic/instrumentation.yaml
kubectl rollout restart deployment/oficina-soat-monolito
```

A seleção dos pods é feita por `podLabelSelector`. O workflow de deploy aplica a `Instrumentation` somente se o CRD já existir.

Sem `NEW_RELIC_LICENSE_KEY`, o agente registra o erro no log e não envia dados. Para desligá-lo, defina `NEW_RELIC_ENABLED: "false"` no ConfigMap. A injeção pelo operator não foi testada em cluster.

## Custos e limitações

- Ordem de grandeza mensal em `us-east-1`, ligado o tempo todo (confira a tabela atual da AWS): control plane do EKS em torno de US$ 73, dois `t3.small` em torno de US$ 30, `db.t3.micro` em torno de US$ 15 e Load Balancer a partir de US$ 18, além de discos e tráfego. Destrua o ambiente quando não estiver usando.
- O HPA vai de 1 a 10 réplicas com alvo de 30% de CPU (decisão registrada no ADR 004). Dois `t3.small` provavelmente não comportam 10 réplicas por memória e pelo limite de pods por nó, e não há Cluster Autoscaler: réplicas excedentes ficam `Pending`.
- O tráfego externo é HTTP, sem TLS.
- O RDS é Single-AZ. A conexão usa TLS (`sslmode=require`), sem validar o certificado do servidor.
- As subnets são as da VPC padrão, portanto os nós têm IP público.
- A `LabRole` é específica do AWS Academy. Em outra conta, informe `lab_role_name` com uma role que tenha as permissões de cluster e de nó.
