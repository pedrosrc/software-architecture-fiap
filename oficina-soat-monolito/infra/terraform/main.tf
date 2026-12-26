data "aws_vpc" "default" {
  default = true
}

data "aws_subnets" "selected" {
  filter {
    name   = "vpc-id"
    values = [data.aws_vpc.default.id]
  }

  filter {
    name   = "availability-zone"
    values = var.availability_zones
  }
}

data "aws_iam_role" "lab_role" {
  name = var.lab_role_name
}

module "cluster" {
  source = "./modules/cluster"

  cluster_name           = var.cluster_name
  kubernetes_version     = var.kubernetes_version
  role_arn               = data.aws_iam_role.lab_role.arn
  subnet_ids             = data.aws_subnets.selected.ids
  node_group_name        = var.node_group_name
  node_instance_types    = var.node_instance_types
  node_desired_size      = var.node_desired_size
  node_min_size          = var.node_min_size
  node_max_size          = var.node_max_size
  install_metrics_server = var.install_metrics_server
}

module "database" {
  source = "./modules/database"

  identifier                = var.db_identifier
  vpc_id                    = data.aws_vpc.default.id
  subnet_ids                = data.aws_subnets.selected.ids
  allowed_security_group_id = module.cluster.cluster_security_group_id
  engine_version            = var.db_engine_version
  parameter_group_name      = var.db_parameter_group_name
  instance_class            = var.db_instance_class
  allocated_storage         = var.db_allocated_storage
  db_name                   = var.db_name
  db_user                   = var.db_user
  db_password               = var.db_password
  skip_final_snapshot       = var.skip_final_snapshot
}
