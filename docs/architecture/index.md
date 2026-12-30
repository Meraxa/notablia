# Architecture

* [Technology stack](./stack.md) - What notablia is built on, why, and the trade-offs that come with it.
* [Docs site](./docs-site.md) - How the docs/ bundle becomes the public docs site at docs.notablia.dev, and the rules the site follows.
* [Accounts](./accounts.md) - How people sign in with Google, how long a session lasts, what signing out removes, and how each environment's sign-in is set up.
* [App shell](./app-shell.md) - How the web app installs, opens without a connection, updates itself, and limits what its page may load.
* [Design system](./design-system.md) - notablia's look and the rules that keep the UI consistent - themes, tokens, type, components, accessibility, and the checks that enforce them.
* [Infrastructure](./infrastructure.md) - How notablia's infrastructure is managed: Amplify Gen 3 config and CLI settings, plus a CDK stack.
* [Item kinds](./item-kinds.md) - How an item is made of shared fields and the content of its kind, how each kind is defined once for the whole of notablia, and what adding a kind takes.
* [Media](./media.md) - How items carry images and sounds - the media object in a feed, how each file gets into notablia's own storage, and how the app keeps them for learning offline.
* [Feed format](./feed-format.md) - The learn.json format a source publishes, how notablia checks it, how item revisions are computed, the published schema, and the sample feed.
* [Common feeds](./common-feeds.md) - The public feeds notablia publishes for anyone - where they live, how the app's catalog lists them, and how an agent writes them with the write-feed skill.
* [Hosted sources](./hosted-sources.md) - Sources whose feed notablia keeps itself because they have no address - how one is added from a file or written by an agent, updated, exported and removed for good, the limits that bound them, and the notablia-feed skill that writes them.
* [Uploads](./uploads.md) - How a private repository uploads its feed and its sounds by itself - the upload tool, the access token, the two steps of an upload, which source it updates, and what the user sees in the app.
* [MCP server](./mcp-server.md) - How coding agents write sources into notablia - access tokens in the panel Agents and repositories, the MCP server at mcp.notablia.dev and its tools, how each write becomes a version the user reviews, and the limits that bound it.
* [Sources](./sources.md) - How a source is added by URL - the source function that fetches and checks the feed, the preview, the subscription and the errors a user can see - and how a source is paused and removed.
* [Content updates](./content-updates.md) - How notablia finds new versions of a user's sources, compares them with the accepted copy, flags big changes, and accepts updates by hand or automatically.
* [Data model](./data-model.md) - The PostgreSQL tables behind sources and subscriptions, who can read and write them, and how long they are kept.
* [Courses and lessons](./courses.md) - How a source with lessons becomes a course - the order of its lessons, how a lesson hands its items to spaced repetition, the lesson screen, finished and updated lessons, and where courses show in the app.
* [Scheduling](./scheduling.md) - How FSRS schedules memorize items, how quotes resurface, what a rating does, when a learning day starts, how a session is put together, and how an item is set aside as never asked again.
* [Home page](./home.md) - The one page of the signed-in app, made for a laptop - the bar at the top, Today, the lessons, the library and the progress, and the panel that everything else opens in.
* [Exercises](./exercises.md) - How concepts, commands, lists and comparisons are practised - a flip card first, then naming, typing, ordering and choosing, how answers are compared, and how notablia rates them.
* [Diagrams](./diagrams.md) - How a diagram is described as boxes and arrows, how the app draws it, and how its hidden labels are asked for and rated.
* [Quotes](./quotes.md) - The ways a book or podcast quote comes back - to read, to guess where it is from, or to fill in its key phrase - and how its clip plays.
* [Vocabulary](./vocabulary.md) - How words are learned in both directions - two skills per word, never both on one day, flip cards, typing, listening and speaking in turn, how an answer is compared and rated, and the tables a vocabulary repository keeps.
* [Statistics](./statistics.md) - How Progress and Library count what was remembered, the history, the forecast, known items and quotes from the events and cards on the device.
* [Settings](./settings.md) - The settings a user can change, their limits, and how they are kept on the account and on every device, also offline.
* [Search](./search.md) - How the app searches the items on the device - what matches, in which order results come, what an opened result shows, and the history of recently opened items.
* [Device data](./device-data.md) - What the app keeps on the device so learning works offline, how it gets there, and how the app starts from it.
* [Progress file](./progress-file.md) - What the file with a copy of the user's progress holds, how the app makes it on the device, and how its answers can be stored in an account again.
* [Sync](./sync.md) - How reviews, feedback on quotes, resets and marks reach the account and every other device, how a new device loads them, what happens to events an app can't read, and what the user sees of it.
