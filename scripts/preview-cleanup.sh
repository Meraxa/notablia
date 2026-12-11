#!/usr/bin/env bash
# Removes what the preview environment keeps of branches and pull requests
# that are gone (docs/development/environments.md):
#
# - preview URLs (routing aliases) of git branches that no longer exist and of
#   pull requests that are closed, so the environment stays below Amplify's
#   limit of 48 such URLs;
# - backend branches, each with its own database and users, of git branches
#   that no longer exist.
#
# It sweeps everything, not only the branch just deleted: a preview build that
# finishes after its branch was deleted creates these again.
#
# Usage: scripts/preview-cleanup.sh [--dry-run]
# Needs `aws` with access to the app (AWS_PROFILE, or the workflow's role),
# `gh` with read access to the repository, and `jq`.
set -euo pipefail

APP=notablia
ENV=preview
DRY_RUN=false
[[ "${1:-}" == "--dry-run" ]] && DRY_RUN=true

amp() { aws amplifygen3 "$@" --app "$APP" --env "$ENV" --output json; }

# The alias name Amplify gives a git branch: lower case, every other
# character than a letter or a digit a hyphen (feat/m3-feed → feat-m3-feed).
slug() { tr '[:upper:]' '[:lower:]' <<<"$1" | sed 's/[^a-z0-9]/-/g'; }

run() {
  if $DRY_RUN; then
    echo "  would run: $*"
  else
    "$@"
  fi
}

repo="${GITHUB_REPOSITORY:-$(gh repo view --json nameWithOwner -q .nameWithOwner)}"
# Read into variables first: a failure inside `< <(...)` wouldn't stop the script.
branch_list=$(gh api --paginate "repos/$repo/branches" -q '.[].name')
pr_list=$(gh pr list --repo "$repo" --state open --limit 500 --json number -q '.[].number')
mapfile -t branches <<<"$branch_list"
mapfile -t prs < <(grep . <<<"$pr_list" || true)
if [[ -z "$branch_list" ]]; then
  echo "No git branches found; refusing to treat every preview as gone." >&2
  exit 1
fi

declare -A keep=()
for branch in "${branches[@]}"; do keep["branch-$(slug "$branch")"]=1; done
for pr in "${prs[@]}"; do keep["pr-$pr"]=1; done
echo "Open: ${#branches[@]} git branches, ${#prs[@]} pull requests."

echo "Preview URLs:"
deployment_list=$(amp deployment list | jq -r '.deployments[] | select(.Status == "SUCCEEDED") | .DeploymentId')
mapfile -t deployments < <(grep . <<<"$deployment_list" || true)
urls=0
for id in "${deployments[@]}"; do
  alias_list=$(amp deployment get --id "$id" | jq -r '.Aliases[]? | "\(.Type) \(.AliasName)"')
  mapfile -t aliases < <(grep . <<<"$alias_list" || true)
  [[ ${#aliases[@]} -eq 0 ]] && continue
  urls=$((urls + ${#aliases[@]}))
  stale=()
  current=()
  for alias in "${aliases[@]}"; do
    type=${alias%% *}
    name=${alias#* }
    if [[ "$type" == "ENVIRONMENT" || -n "${keep[$name]:-}" ]]; then
      current+=("$name")
    else
      stale+=("$name")
    fi
  done
  [[ ${#stale[@]} -eq 0 ]] && continue
  # Disabling removes every URL of a deployment, so one that still serves a
  # current URL keeps its stale ones until a newer build takes them over.
  if [[ ${#current[@]} -gt 0 ]]; then
    echo "  $id: keeps ${stale[*]}, because it also serves ${current[*]}"
    continue
  fi
  echo "  $id: ${stale[*]}"
  run aws amplifygen3 deployment disable --id "$id" --app "$APP" --env "$ENV"
done
echo "  ($urls URLs on ${#deployments[@]} deployments checked)"

echo "Backend branches:"
declare -A open_branches=()
for branch in "${branches[@]}"; do open_branches["$branch"]=1; done
backend_list=$(amp branch list | jq -r '.branches[] | "\(.BranchName) \(.GitBranchName // "")"')
grep . <<<"$backend_list" |
  while read -r name git; do
    # A branch without a git branch, such as source-upload, isn't a preview's.
    [[ -z "$git" || -n "${open_branches[$git]:-}" ]] && continue
    echo "  $name ($git)"
    # The git branch is gone, so its backend goes too, even when the preview
    # environment's active deployment still uses it.
    run aws amplifygen3 branch delete --app "$APP" --env "$ENV" --name "$name" \
      --yes --allow-deployed-branch
  done
