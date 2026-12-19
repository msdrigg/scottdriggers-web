terraform {
  required_version = ">= 1.10"
  required_providers {
    aws        = { source = "hashicorp/aws", version = "~> 6.0" }
    cloudflare = { source = "cloudflare/cloudflare", version = "~> 5.0" }
  }

  # Bucket made by API (see README.md), not by this config, so destroying this
  # stack never deletes its own state. S3-native locking; no DynamoDB table.
  backend "s3" {
    bucket       = "msdrigg-tfstate-219535923645"
    key          = "scottdriggers-web/infra.tfstate"
    region       = "us-east-1"
    encrypt      = true
    use_lockfile = true
  }
}
