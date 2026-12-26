variable "aws_region" {
  description = "Região AWS"
  type        = string
  default     = "us-east-1"
}

variable "availability_zones" {
  description = "Zonas usadas pelo EKS e pelo RDS. A us-east-1e fica de fora porque o control plane do EKS não a aceita"
  type        = list(string)
  default     = ["us-east-1a", "us-east-1b", "us-east-1c", "us-east-1d", "us-east-1f"]
}

variable "lab_role_name" {
  description = "Role IAM existente usada pelo cluster e pelos nós (AWS Academy)"
  type        = string
  default     = "LabRole"
}

variable "cluster_name" {
  description = "Nome do cluster EKS"
  type        = string
  default     = "soat-k8s-cluster"
}

variable "kubernetes_version" {
  description = "Versão do Kubernetes. Nulo usa a versão padrão do EKS"
  type        = string
  default     = null
}

variable "node_group_name" {
  description = "Nome do node group"
  type        = string
  default     = "tech-challenge-nodes"
}

variable "node_instance_types" {
  description = "Tipos de instância dos nós"
  type        = list(string)
  default     = ["t3.small"]
}

variable "node_desired_size" {
  description = "Quantidade desejada de nós"
  type        = number
  default     = 2
}

variable "node_min_size" {
  description = "Quantidade mínima de nós"
  type        = number
  default     = 1
}

variable "node_max_size" {
  description = "Quantidade máxima de nós"
  type        = number
  default     = 3
}

variable "install_metrics_server" {
  description = "Instala o add-on metrics-server do EKS, exigido pelo HPA"
  type        = bool
  default     = true
}

variable "db_identifier" {
  description = "Identificador da instância RDS"
  type        = string
  default     = "oficina-soat-monolito-db"
}

variable "db_engine_version" {
  description = "Versão do PostgreSQL"
  type        = string
  default     = "16.10"
}

variable "db_parameter_group_name" {
  description = "Parameter group do RDS"
  type        = string
  default     = "default.postgres16"
}

variable "db_instance_class" {
  description = "Classe da instância RDS"
  type        = string
  default     = "db.t3.micro"
}

variable "db_allocated_storage" {
  description = "Armazenamento do RDS em GB"
  type        = number
  default     = 20
}

variable "db_name" {
  description = "Nome do banco de dados"
  type        = string
  default     = "oficinadb"
}

variable "db_user" {
  description = "Usuário do banco"
  type        = string
  default     = "postgres"
}

variable "db_password" {
  description = "Senha do banco (mínimo de 8 caracteres, sem /, @, aspas duplas ou espaço)"
  type        = string
  sensitive   = true

  validation {
    condition     = length(var.db_password) >= 8 && length(regexall("[/@\" ]", var.db_password)) == 0
    error_message = "A senha precisa ter ao menos 8 caracteres e não pode conter /, @, aspas duplas ou espaço."
  }
}

variable "skip_final_snapshot" {
  description = "Destrói o banco sem snapshot final (o AWS Academy costuma bloquear a criação)"
  type        = bool
  default     = true
}
