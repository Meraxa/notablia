#!/usr/bin/env bash
# Records the Amplify Gen 3 settings that live outside amplify.jsonc
# (see docs/architecture/infrastructure.md). Each step checks the current state
# first, so running the script again is safe.
#
# Usage: scripts/setup-amplify.sh [step...]
#   steps: app git backend auth access-control domain sources mcp   (default: all, in that order)
#   sources needs the NotabliaSources stack deployed from infra/ first,
#   mcp the NotabliaMcp stack and its DNS records too.
#   AUTH_ENVS="preview" scripts/setup-amplify.sh auth  stores the auth config on preview only
#   The auth config takes effect with the next deployment: store it before
#   merging the pull request that needs it.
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
MCP_DOMAIN=mcp.notablia.dev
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
  step "Git connection: $PRODUCTION_BRANCH -> production, pull requests -> preview"
  if amp app get --app "$APP" --output json | grep -q "$REPO_URL"; then
    echo "connected"
  else
    # The first connection asks you to install the Amplify GitHub App in a browser.
    amp app edit --app "$APP" --git "$REPO_URL" --git-branch "$PRODUCTION_BRANCH"
  fi
  # With both triggers, each push to a pull request is built twice, and builds
  # use up the plan's monthly compute.
  amp env edit --app "$APP" --env preview --deploy-on-push disable --deploy-on-pull-request enable
}

setup_backend() {
  step "Backend (PostgreSQL, sign-in, Data API)"
  # A backend app never deploys fork pull requests; Amplify requires this off first.
  amp env edit --app "$APP" --env preview --deploy-on-fork-pull-request disable
  if amp app get --app "$APP" --output json | grep -q '"Backend": null'; then
    # A git push doesn't create the backend; this does, once.
    amp app edit --app "$APP" --backend add
  else
    echo "exists"
  fi
  # A deploy from git reads migrations from this folder, relative to the
  # repository root; the default, migrations/, doesn't exist in this monorepo.
  # The CLI has no flag for it, so the API sets it.
  (cd infra && AWS_PROFILE="$PROFILE" AWS_REGION="$REGION" \
    node scripts/migrations-directory.ts "$APP" apps/web/migrations)
}

setup_auth() {
  local envs="${AUTH_ENVS:-production preview}"
  step "Auth config from apps/web/amplify.jsonc stored on: $envs"
  # Deployments from git use the settings stored on the environment, not the
  # repository's amplify.jsonc, so store each environment's auth block on it:
  # env.<env>.backend.auth where there is one, the root backend.auth otherwise.
  # It takes effect with the environment's next deployment.
  local env file
  for env in $envs; do
    file=$(mktemp --suffix=.json)
    python3 - "$ROOT/apps/web/amplify.jsonc" "$env" "$file" <<'PY'
import json, re, sys
text = open(sys.argv[1]).read()
# Drop // comments outside strings; amplify.jsonc has no trailing commas.
text = re.sub(r'("(?:\\.|[^"\\])*")|//[^\n]*', lambda m: m.group(1) or "", text)
config = json.loads(text)
own = config.get("env", {}).get(sys.argv[2], {}).get("backend", {}).get("auth")
json.dump(own if own is not None else config["backend"]["auth"], open(sys.argv[3], "w"))
PY
    echo "$env: $(python3 -c 'import json,sys; a=json.load(open(sys.argv[1])); print("google" if "socialProviders" in a else "no google", "+ password" if a.get("emailAndPassword",{}).get("enabled") else "")' "$file")"
    amp env edit --app "$APP" --env "$env" --auth-config "$file"
    rm -f "$file"
    # The stored config applies from the next deployment; a running one keeps its old config.
    if amp deployment list --app "$APP" --env "$env" --output json 2>/dev/null |
      python3 -c 'import json,sys; d=json.load(sys.stdin)["deployments"]; sys.exit(0 if d and d[0]["Status"] in ("PENDING","QUEUED","IN_PROGRESS") else 1)'; then
      echo "$env: a deployment is running and keeps the old auth config; the next one applies this one." >&2
    fi
  done
  echo "The auth config takes effect with each environment's next deployment. Store it before merging the pull request that needs it."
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
  if amp access-control get --app "$APP" --output json | grep -q '"IamIdentityCenter"'; then
    echo "identity provider already configured"
  else
    amp access-control edit --app "$APP" --type team --instance-arn "$instance" --group-id "$group"
  fi
  # Amplify enables access control only on an environment that has a deployment.
  if amp access-control get --app "$APP" --output json | grep -q '"Status": "ENABLED"'; then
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

# An output of a CDK stack: stack_output <stack> <region> <output>
stack_output() {
  local value
  value=$(aws cloudformation describe-stacks --profile "$PROFILE" --region "$2" \
    --stack-name "$1" \
    --query "Stacks[0].Outputs[?OutputKey=='$3'].OutputValue" --output text) || value=""
  if [ -z "$value" ] || [ "$value" = "None" ]; then
    echo "Deploy the $1 stack first: cd infra && AWS_PROFILE=$PROFILE pnpm exec cdk deploy $1" >&2
    return 1
  fi
  echo "$value"
}

setup_sources() {
  step "VITE_SOURCES_URL from the NotabliaSources stack, on production and preview"
  # The function URL is the stack's output (infra/lib/sources-stack.ts). Vite
  # inlines it at build time, so it takes effect with the next deployment.
  local url
  url=$(stack_output NotabliaSources "$REGION" SourcesUrl)
  # The output ends in a slash; the app adds paths such as /preview itself.
  url="${url%/}"
  echo "$url"
  amp var set VITE_SOURCES_URL "$url" --app "$APP" -e production -e preview
  echo "Takes effect with each environment's next deployment."
}

setup_mcp() {
  step "VITE_MCP_URL, the MCP server's address, on production and preview (MCP-9)"
  local target url
  # Agents keep production's address, so it must work before the app shows it.
  target=$(stack_output NotabliaMcp us-east-1 McpDistributionDomain)
  if ! getent hosts "$MCP_DOMAIN" >/dev/null; then
    echo "$MCP_DOMAIN doesn't resolve yet. Add the DNS record: $MCP_DOMAIN CNAME $target" >&2
    exit 1
  fi
  url=$(stack_output NotabliaSources "$REGION" SourcesUrl)
  amp var set VITE_MCP_URL "https://$MCP_DOMAIN/mcp" --app "$APP" -e production
  # The app fills in {branch}, its own backend's (apps/web/src/lib/access-tokens.ts).
  amp var set VITE_MCP_URL "${url%/}/mcp/{branch}" --app "$APP" -e preview
  echo "Takes effect with each environment's next deployment."
}

steps=("$@")
[ ${#steps[@]} -eq 0 ] && steps=(app git backend auth access-control domain sources mcp)
for s in "${steps[@]}"; do
  case "$s" in
    app) setup_app ;;
    git) setup_git ;;
    backend) setup_backend ;;
    auth) setup_auth ;;
    access-control) setup_access_control ;;
    domain) setup_domain ;;
    sources) setup_sources ;;
    mcp) setup_mcp ;;
    *) echo "unknown step: $s" >&2; exit 2 ;;
  esac
done
