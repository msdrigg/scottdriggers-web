# infra

Terraform for the blog newsletter's dependencies. The Worker code is in
`../newsletter` and deploys with wrangler.

| Where | What | Managed by |
| --- | --- | --- |
| AWS 219535923645, us-east-1 | SES domain identity, MAIL FROM, suppression list | Terraform |
| AWS | IAM user `scottdriggers-newsletter` (may only send as blog@) + access key | Terraform |
| AWS | Resource group `scottdriggers-web` (lists everything tagged `project=scottdriggers-web`) | Terraform |
| AWS | S3 `msdrigg-tfstate-219535923645`: this stack's state | API (bootstrap, below) |
| Cloudflare zone scottdriggers.com | SES DKIM CNAMEs, `bounce.` MX/SPF, `_dmarc` | Terraform |
| Cloudflare account Scotts Personal | D1 `newsletter` (subscribers). Schema: `../newsletter/schema.sql` | Terraform |
| Cloudflare | Worker `scottdriggers-newsletter`, route `scottdriggers.com/newsletter/*`, cron | wrangler |

## Use

Credentials come from two places, never from files on disk:

- **AWS**: the personal SSO profile. Log in once per 12 hours.
- **Cloudflare**: the 1Password item **Cloudflare Terraform scottdriggers-web**
  (API Credential, field `credential`; DNS Edit on scottdriggers.com, D1 Edit
  on Scotts Personal). `.env.op` points at it, and `op run` injects it into
  the one command (1Password asks for Touch ID).

```sh
aws sso login --profile personal

cd infra
op run --env-file=.env.op -- terraform init
op run --env-file=.env.op -- terraform plan
op run --env-file=.env.op -- terraform apply
```

Without `op run`, export the same values by hand:

```sh
export AWS_PROFILE=personal
export CLOUDFLARE_API_TOKEN="$(op read 'op://Personal/Cloudflare Terraform scottdriggers-web/credential')"
terraform apply
```

After the first apply, or whenever the IAM key is replaced, hand the SES key
to the Worker:

```sh
cd newsletter
op run --env-file=../infra/.env.op -- terraform -chdir=../infra output -raw newsletter_aws_access_key_id | npx wrangler secret put AWS_ACCESS_KEY_ID
op run --env-file=../infra/.env.op -- terraform -chdir=../infra output -raw newsletter_aws_secret_access_key | npx wrangler secret put AWS_SECRET_ACCESS_KEY
```

## Delete or move off

1. `cd newsletter && npx wrangler delete` (Worker, route, cron).
2. Export subscribers first if you want them:
   `npx wrangler d1 export newsletter --remote --output subscribers.sql`
3. `terraform destroy` here (SES, IAM, DNS, D1, resource group).
4. Delete the state bucket:
   `aws s3 rb s3://msdrigg-tfstate-219535923645 --force` (versioned: empty all versions first, or use the console's "Empty").

## State bucket bootstrap

Made once by API: versioning on, AES256, public access blocked, noncurrent
versions expire after 90 days, tagged `project=scottdriggers-web`,
`purpose=terraform-state`, `repo=scottdriggers-web/infra`.
