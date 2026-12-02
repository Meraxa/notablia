# Contributing

## Setup

1. Install Node 24 or later (`nvm use` reads `.nvmrc`) and pnpm (`npm install -g pnpm`; the version is pinned in `package.json`).
2. Run `pnpm install`. This also installs the git hooks.
3. For backend work, install the AWS CLI v2 (a version with `aws amplifygen3`) and Docker for the local stack.

## How we work

The rules live in the documentation:

- [Branching](docs/development/branching.md): trunk-based, a protected `main`, squash-merged pull requests.
- [Commit messages](docs/development/commit-messages.md): Conventional Commits for every commit and pull request title.
- [Environments](docs/development/environments.md): how branches map to Amplify environments, and the local backend.
- [Tooling](docs/development/tooling.md): linters, hooks, CI and the agent setup.
- [Documentation](docs/development/documentation.md): docs first, in the Open Knowledge Format.
