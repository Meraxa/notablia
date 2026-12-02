#!/usr/bin/env bash
# Records the Amplify Gen 3 settings that live outside amplify.jsonc
# (see docs/architecture/infrastructure.md). Each step checks the current state
# first, so running the script again is safe.
#
# Usage: scripts/setup-amplify.sh [step...]
#   steps: app git access-control domain   (default: all, in that order)
#
# Requires an AWS CLI profile for the target account (default: notablia),
# for example set up with `aws configure sso --profile notablia`.
set -euo pipefail

APP=notablia
REGION=eu-west-1
PROFILE="${AWS_PROFILE:-notablia}"
REPO_URL=https://github.com/Meraxa/notablia
PRODUCTION_BRANCH=main
DOMAIN=notablia.dev
PREVIEW_GROUP=notablia-preview

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

amp() { aws amplifygen3 --profile "$PROFILE" --region "$REGION" "$@"; }
step() { printf '\n==> %s\n' "$*"; }

setup_app() {
  step "App '$APP' in $REGION"
  if amp app get --app "$APP" >/dev/null 2>&1; then
    echo "exists"
  else
    # --filter resolves amplify.jsonc inside apps/web.
    amp create --name "$APP" --filter apps/web
  fi
}

setup_git() {
  step "Git connection: $PRODUCTION_BRANCH -> production, other branches -> preview"
  if amp app get --app "$APP" --output json | grep -q "$REPO_URL"; then
    echo "connected"
  else
    # The first connection asks you to install the Amplify GitHub App in a browser.
    amp app edit --app "$APP" --git "$REPO_URL" --git-branch "$PRODUCTION_BRANCH"
  fi
}

setup_access_control() {
  step "Access control: preview gated with IAM Identity Center group '$PREVIEW_GROUP'"
  # Amplify's automatic instance lookup can miss an account instance, so pass
  # the instance and the group explicitly (both are needed to skip the lookup).
  local instance store group
  read -r instance store < <(aws sso-admin list-instances --profile "$PROFILE" --region "$REGION" \
    --query 'Instances[0].[InstanceArn,IdentityStoreId]' --output text)
  group=$(aws identitystore list-groups --profile "$PROFILE" --region "$REGION" \
    --identity-store-id "$store" \
    --filters "AttributePath=DisplayName,AttributeValue=$PREVIEW_GROUP" \
    --query 'Groups[0].GroupId' --output text)
  if [ "$group" = "None" ]; then
    echo "Create the Identity Center group '$PREVIEW_GROUP' and add yourself to it first." >&2
    exit 1
  fi
  amp access-control edit --app "$APP" --type team --instance-arn "$instance" --group-id "$group"
  if amp access-control get --app "$APP" --env preview --output json | grep -q '"enabled": *true'; then
    echo "preview already gated"
  else
    amp access-control enable --app "$APP" --env preview
  fi
}

setup_domain() {
  step "Domain $DOMAIN -> production"
  if amp domain list --app "$APP" --output json 2>/dev/null | grep -q "$DOMAIN"; then
    echo "connected"
  else
    amp domain add "$DOMAIN" --app "$APP" --env production
  fi
}

steps=("$@")
[ ${#steps[@]} -eq 0 ] && steps=(app git access-control domain)
for s in "${steps[@]}"; do
  case "$s" in
    app) setup_app ;;
    git) setup_git ;;
    access-control) setup_access_control ;;
    domain) setup_domain ;;
    *) echo "unknown step: $s" >&2; exit 2 ;;
  esac
done
