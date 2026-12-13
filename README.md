# notablia

A learning app for people who learn with an agent: it teaches the courses your agent writes in short lessons, and brings them and your Markdown notes back at the right time and in the right form: memorized with spaced repetition, resurfaced now and then, or kept for reference.
Content is written once, in git or by your agent, and the app subscribes to it.

This project is at an early stage. The documentation lives in [`docs/`](docs/index.md), an [Open Knowledge Format](https://github.com/open-knowledge-format/open-knowledge-format) bundle: start with the [vision](docs/vision.md).

## Development

```bash
pnpm install   # dependencies and git hooks
pnpm check     # lint, markdownlint and type-check
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the branching strategy, commit conventions and environments.
Agents start at [AGENTS.md](AGENTS.md).

## License

[MIT](LICENSE)
