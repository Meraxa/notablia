---
type: How-to
title: Write lists, comparisons and commands
description: Turn notes with lists, tables and commands into items that get the right exercises, with your agent or by hand.
status: draft
tags: [guide, authors]
---

# Write lists, comparisons and commands

notablia picks the exercises from what an item is.
A table pasted into a concept only gets a flip card. As a list or a comparison, the same content is practised.

## Let your agent do it

Give your agent the note, and say what you want to know by heart:

> Turn my note on the OWASP Top 10 into notablia items. I want to know the order and what each risk is.

With notablia's [skill or MCP server](./write-with-your-agent.md), it knows the kinds below and picks the right ones.
Read what it wrote before you add it, or look it up in the search field at the top of the home page afterwards.

## Which kind for what

| Your note holds | Kind | You practise |
| --- | --- | --- |
| A term and what it means | `concept` | recalling and naming it |
| A command and what it does | `command` | typing it |
| Things in an order, or each with an explanation | `list` | ordering and matching them |
| Two or three things that are easily mixed up | `comparison` | telling them apart |
| How parts work together, or a Mermaid diagram | `diagram` ([Draw diagrams](./draw-diagrams.md)) | filling in its labels |
| A table you only look things up in | `concept` with the policy `reference` | nothing; use the search field to find it |

## A command

```json
{
  "id": "git/undo-commit",
  "kind": "command",
  "policy": "memorize",
  "task": "Undo the last commit, but keep its changes staged",
  "command": "git reset --soft HEAD~1",
  "accept": ["git reset --soft HEAD^"]
}
```

- Say in `task` what the command achieves, clearly enough that only one command fits.
- List other ways to write it in `accept`.
- Put what the user fills in between `<` and `>`, such as `git restore <file>`. Any name then counts as right. Write a redirection with a space, `sort < names.txt`, so it isn't taken for one.

## A list

```json
{
  "id": "grpc-call",
  "kind": "list",
  "policy": "memorize",
  "title": "The steps of a gRPC call",
  "ordered": true,
  "entries": [
    { "text": "Service definition", "detail": "The methods and their types are written in a .proto file" },
    { "text": "Code generation", "detail": "protoc makes the stubs for client and server" },
    { "text": "Implementation", "detail": "The server fills in the logic, the client calls its stub" },
    { "text": "Communication", "detail": "The call travels over HTTP/2 in a compact binary form" }
  ]
}
```

- Set `ordered` only when the order is worth knowing.
- Give every entry a `detail`, or none. Only then can they be matched.
- A `detail` must fit one entry only, and not name it.
- 3 to 10 entries are a good size, 20 the most.

## A comparison

```json
{
  "id": "entity-value-object",
  "kind": "comparison",
  "policy": "memorize",
  "title": "Entity or value object?",
  "sides": ["Entity", "Value object"],
  "statements": [
    { "text": "Two with the same attributes are still different", "side": "Entity" },
    { "text": "Can't be changed once it is created", "side": "Value object" },
    { "text": "An order in a shop", "side": "Entity" },
    { "text": "A date range", "side": "Value object" }
  ]
}
```

- Each statement is true for one side only. Leave out what is true for both.
- Mix properties and examples, about as many for each side and at least two. 4 to 12 statements are allowed.
- Don't name a side in a statement.

Every field is described in [Feed format](../../architecture/feed-format.md#kinds), and what learners see in [Commands](../content/commands.md) and [Lists and comparisons](../content/lists-and-comparisons.md).
