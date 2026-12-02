// Conventional Commits: https://www.conventionalcommits.org
// The allowed types are documented in docs/development/commit-messages.md.
const types = ["feat", "fix", "docs", "style", "refactor", "perf", "test", "build", "ci", "chore"];

export default {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "type-enum": [2, "always", types],
  },
};
