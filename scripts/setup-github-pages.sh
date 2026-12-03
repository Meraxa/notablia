#!/usr/bin/env bash
# Records the GitHub Pages settings for the docs site at docs.notablia.dev
# (see docs/architecture/docs-site.md). Each step checks the current state
# first, so running the script again is safe.
#
# Usage: scripts/setup-github-pages.sh
#
# Requires the GitHub CLI, signed in as an admin of the repository.
# The DNS record (docs CNAME meraxa.github.io) and the domain verification of
# notablia.dev live outside this script; docs-site.md describes them.
set -euo pipefail

REPO=Meraxa/notablia
DOMAIN=docs.notablia.dev

step() { printf '\n==> %s\n' "$*"; }
pages() { gh api "repos/$REPO/pages" "$@"; }

step "GitHub Pages for $REPO, built by GitHub Actions"
if pages --silent 2>/dev/null; then
  echo "enabled"
else
  gh api --method POST "repos/$REPO/pages" -f build_type=workflow --silent
  echo "enabled now"
fi
if [ "$(pages --jq .build_type)" != "workflow" ]; then
  gh api --method PUT "repos/$REPO/pages" -f build_type=workflow --silent
  echo "source switched to GitHub Actions"
fi

step "Custom domain $DOMAIN"
if [ "$(pages --jq '.cname // ""')" = "$DOMAIN" ]; then
  echo "set"
else
  gh api --method PUT "repos/$REPO/pages" -f cname="$DOMAIN" --silent
  echo "set now; GitHub checks the DNS record and then requests a certificate"
fi

step "HTTPS enforced"
# .dev domains only work over HTTPS. GitHub can enforce it only once the
# certificate for the custom domain is issued, which takes a few minutes.
if [ "$(pages --jq .https_enforced)" = "true" ]; then
  echo "enforced"
else
  state=$(pages --jq '.https_certificate.state // "none"')
  if [ "$state" = "approved" ]; then
    gh api --method PUT "repos/$REPO/pages" -F https_enforced=true --silent
    echo "enforced now"
  else
    echo "certificate state: $state; run this script again in a few minutes" >&2
    exit 1
  fi
fi
