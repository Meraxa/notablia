# Architecture

* [Technology stack](./stack.md) - What notablia is built on, why, and the trade-offs that come with it.
* [Docs site](./docs-site.md) - How the docs/ bundle becomes the public docs site at docs.notablia.dev, and the rules the site follows.
* [Accounts](./accounts.md) - How people sign in with Google, how long a session lasts, what signing out removes, and how each environment's sign-in is set up.
* [App shell](./app-shell.md) - How the web app installs, opens without a connection, updates itself, and limits what its page may load.
* [Design system](./design-system.md) - notablia's look and the rules that keep the UI consistent - themes, tokens, type, components, accessibility, and the checks that enforce them.
* [Infrastructure](./infrastructure.md) - How notablia's infrastructure is managed: Amplify Gen 3 config and CLI settings, plus a CDK stack.
* [Feed format](./feed-format.md) - The learn.json format a source publishes, how notablia checks it, how item revisions are computed, and the sample feed.
* [Sources](./sources.md) - How a source is added by URL - the source function that fetches and checks the feed, the preview, the subscription, and the errors a user can see.
* [Data model](./data-model.md) - The PostgreSQL tables behind sources and subscriptions, who can read and write them, and how long they are kept.
* [Scheduling](./scheduling.md) - How FSRS schedules memorize items, what a rating does, when a learning day starts, and how a session is put together.
* [Device data](./device-data.md) - What the app keeps on the device so learning works offline, how it gets there, and how the app starts from it.
