output "aws_region" {
  description = "Região AWS"
  value       = var.aws_region
}

output "cluster_name" {
  description = "Nome do cluster EKS"
  value       = module.cluster.cluster_name
}

output "cluster_endpoint" {
  description = "Endpoint da API do Kubernetes"
  value       = module.cluster.cluster_endpoint
}

output "db_endpoint" {
  description = "Endpoint do banco (host:porta)"
  value       = module.database.endpoint
}

output "db_name" {
  description = "Nome do banco de dados"
  value       = var.db_name
}

output "db_user" {
  description = "Usuário do banco"
  value       = var.db_user
}
