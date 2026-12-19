# Personal AWS account (219535923645, org management account) and the
# scottdriggers.com Cloudflare zone.
#
# Credentials:
#   AWS:        the personal SSO profile, AWS_PROFILE=personal (aws sso login --profile personal)
#   Cloudflare: CLOUDFLARE_API_TOKEN from 1Password "Cloudflare Terraform scottdriggers-web"
#               (Zone DNS Edit on scottdriggers.com
#               and Account D1 Edit (Scotts Personal)
#
# State is in s3://msdrigg-tfstate-219535923645 (see versions.tf). It holds the
# newsletter IAM user's secret key.

provider "aws" {
  region              = "us-east-1"
  allowed_account_ids = [local.aws_account_id]
}

provider "cloudflare" {}

locals {
  aws_account_id        = "219535923645"
  cloudflare_account_id = "074203f30baff7f2cf732f13e8e5da58"
  zone_id               = "6b1ce88b64856d7ce59b84eca2d86be6"
  domain                = "scottdriggers.com"
}

# One place in the console listing every AWS resource tagged for this project,
# including the state bucket: Resource Groups > scottdriggers-web.
resource "aws_resourcegroups_group" "project" {
  name        = "scottdriggers-web"
  description = "Everything for scottdriggers.com - repo scottdriggers-web infra"
  resource_query {
    query = jsonencode({
      ResourceTypeFilters = ["AWS::AllSupported"]
      TagFilters          = [{ Key = "project", Values = ["scottdriggers-web"] }]
    })
  }
}
