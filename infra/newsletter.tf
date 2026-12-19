# Blog email subscriptions. The Worker itself (../newsletter) is deployed with
# wrangler; this file owns everything it depends on.

# ------------------------------------------------------------ Cloudflare D1

resource "cloudflare_d1_database" "newsletter" {
  account_id       = local.cloudflare_account_id
  name             = "newsletter"
  read_replication = { mode = "disabled" }
  # Schema lives in ../newsletter/schema.sql. Created in ENAM; the API doesn't
  # return the location hint, so setting it here would force a replacement.

  # Holds the subscriber list: never let a plan replace it.
  lifecycle {
    prevent_destroy = true
  }
}

import {
  to = cloudflare_d1_database.newsletter
  id = "074203f30baff7f2cf732f13e8e5da58/1d54babc-0a90-4910-a292-5abac507b8ec"
}

# ------------------------------------------------------------ SES

resource "aws_sesv2_email_identity" "domain" {
  email_identity = local.domain
}

import {
  to = aws_sesv2_email_identity.domain
  id = "scottdriggers.com"
}

# Bounces return to bounce.scottdriggers.com so SPF aligns with the From domain.
resource "aws_sesv2_email_identity_mail_from_attributes" "domain" {
  email_identity         = aws_sesv2_email_identity.domain.email_identity
  mail_from_domain       = "bounce.${local.domain}"
  behavior_on_mx_failure = "USE_DEFAULT_VALUE"
}

import {
  to = aws_sesv2_email_identity_mail_from_attributes.domain
  id = "scottdriggers.com"
}

# Never send again to addresses that hard-bounced or complained.
resource "aws_sesv2_account_suppression_attributes" "this" {
  suppressed_reasons = ["BOUNCE", "COMPLAINT"]
}

import {
  to = aws_sesv2_account_suppression_attributes.this
  id = "219535923645"
}

# ------------------------------------------------------------ DNS for SES

# Easy DKIM tokens are fixed once the identity exists, so these records are
# keyed by position rather than by token.
resource "cloudflare_dns_record" "ses_dkim" {
  count   = 3
  zone_id = local.zone_id
  type    = "CNAME"
  name    = "${aws_sesv2_email_identity.domain.dkim_signing_attributes[0].tokens[count.index]}._domainkey.${local.domain}"
  content = "${aws_sesv2_email_identity.domain.dkim_signing_attributes[0].tokens[count.index]}.dkim.amazonses.com"
  proxied = false
  ttl     = 1
  comment = "AWS SES DKIM (blog newsletter)"
}

import {
  to = cloudflare_dns_record.ses_dkim[0]
  id = "6b1ce88b64856d7ce59b84eca2d86be6/307352b5e551b4e1b46c7fee401f4898"
}
import {
  to = cloudflare_dns_record.ses_dkim[1]
  id = "6b1ce88b64856d7ce59b84eca2d86be6/3dc43a687d81184ae976d08ae2c942a8"
}
import {
  to = cloudflare_dns_record.ses_dkim[2]
  id = "6b1ce88b64856d7ce59b84eca2d86be6/35ca70355848cc1c916241603735487d"
}

resource "cloudflare_dns_record" "ses_mail_from_mx" {
  zone_id  = local.zone_id
  type     = "MX"
  name     = "bounce.${local.domain}"
  content  = "feedback-smtp.us-east-1.amazonses.com"
  priority = 10
  ttl      = 1
  comment  = "AWS SES MAIL FROM"
}

import {
  to = cloudflare_dns_record.ses_mail_from_mx
  id = "6b1ce88b64856d7ce59b84eca2d86be6/13ccd951755568bc2fa86b4d2ceb5b6c"
}

resource "cloudflare_dns_record" "ses_mail_from_spf" {
  zone_id = local.zone_id
  type    = "TXT"
  name    = "bounce.${local.domain}"
  content = "\"v=spf1 include:amazonses.com ~all\""
  ttl     = 1
  comment = "AWS SES MAIL FROM SPF"
}

import {
  to = cloudflare_dns_record.ses_mail_from_spf
  id = "6b1ce88b64856d7ce59b84eca2d86be6/607ee8fdc4276880b921187aa7479326"
}

# Fastmail (fm1-3._domainkey) and SES both sign with d=scottdriggers.com, so
# both pass DMARC under p=reject.
resource "cloudflare_dns_record" "dmarc" {
  zone_id = local.zone_id
  type    = "TXT"
  name    = "_dmarc.${local.domain}"
  content = "\"v=DMARC1; p=reject;\""
  ttl     = 1
}

import {
  to = cloudflare_dns_record.dmarc
  id = "6b1ce88b64856d7ce59b84eca2d86be6/72fde99d486d4ec989712de3be87fd36"
}

# ------------------------------------------------------------ IAM sender

# The Worker's only AWS identity: it can send mail as blog@, nothing else.
resource "aws_iam_user" "newsletter" {
  name = "scottdriggers-newsletter"
  tags = { purpose = "scottdriggers.com blog newsletter - Cloudflare Worker" }
}

resource "aws_iam_user_policy" "newsletter_send" {
  name = "send-as-blog"
  user = aws_iam_user.newsletter.name
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = ["ses:SendEmail"]
      Resource  = "*"
      Condition = { StringEquals = { "ses:FromAddress" = "blog@${local.domain}" } }
    }]
  })
}

resource "aws_iam_access_key" "newsletter" {
  user = aws_iam_user.newsletter.name
}

output "newsletter_aws_access_key_id" {
  value = aws_iam_access_key.newsletter.id
}

output "newsletter_aws_secret_access_key" {
  value     = aws_iam_access_key.newsletter.secret
  sensitive = true
}
