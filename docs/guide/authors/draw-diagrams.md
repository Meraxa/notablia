---
type: How-to
title: Draw diagrams
description: Describe a diagram as boxes and arrows, from a Mermaid diagram or from scratch, and choose the labels it hides.
status: draft
tags: [guide, authors]
x-notablia-planned: M11c
---

# Draw diagrams

You don't draw anything: you describe the boxes and the arrows between them, and notablia draws the diagram for each screen.

## Let your agent do it

Give your agent the note, or the Mermaid diagram in it, and say what you want to remember:

> Turn the diagram in this note into a notablia diagram. I want to know what each part does on the way of a request.

With notablia's [skill or MCP server](./write-with-your-agent.md), it knows the fields below.

## A flow

```json
{
  "id": "web-request",
  "kind": "diagram",
  "policy": "memorize",
  "title": "A request to a web application",
  "type": "flow",
  "boxes": ["Browser", "CDN", "Reverse proxy", "App server 1", "App server 2", "Database"],
  "arrows": [
    { "from": "Browser", "to": "CDN", "text": "HTTPS" },
    { "from": "CDN", "to": "Reverse proxy", "text": "only what it doesn't have" },
    { "from": "Reverse proxy", "to": "App server 1" },
    { "from": "Reverse proxy", "to": "App server 2" },
    { "from": "App server 1", "to": "Database" },
    { "from": "App server 2", "to": "Database" }
  ],
  "hide": ["CDN", "Reverse proxy", "Database"]
}
```

- Each box stands below the ones that lead to it. An arrow back to an earlier box makes a circle.
- Keep it small: at most 3 boxes next to each other, 6 rows, and 3 arrows that go back or skip a row. Split a bigger diagram into two.
- Name the box where it starts first.
- Keep the names short, two or three words, and long words out of rows with three boxes.

## An exchange

```json
{
  "id": "tcp-handshake",
  "kind": "diagram",
  "policy": "memorize",
  "title": "TCP three-way handshake",
  "type": "sequence",
  "boxes": ["Client", "Server"],
  "arrows": [
    { "from": "Client", "to": "Server", "text": "SYN" },
    { "from": "Server", "to": "Client", "text": "SYN-ACK" },
    { "from": "Client", "to": "Server", "text": "ACK" }
  ]
}
```

- `boxes` are the two to four sides.
- `arrows` stand in the order they happen, at most 8, and each has a text.

## Choose what it hides

Without `hide`, notablia asks for all boxes of a flow and all texts of an exchange.
Name at least 3 labels in `hide` when only some are worth knowing.

- A hidden label must have one right place. Of "App server 1" and "App server 2", nobody can say which is left and which is right, so leave them out of `hide`. notablia refuses a diagram that asks for such labels.
- In a circle, give the arrows texts, or leave one box visible. Otherwise it could start anywhere.
- A label to hide may stand only once in the diagram.
- Don't name a hidden label in the title.

## From Mermaid

| Mermaid | notablia |
| --- | --- |
| `flowchart` or `graph` | `"type": "flow"`, always from top to bottom |
| `sequenceDiagram` | `"type": "sequence"` |
| `A["Browser"]` | a name in `boxes` |
| `A -->\|HTTPS\| B` | an arrow with `text` |
| An arrow from a box to itself | nothing, or a sentence in `note` |
| Two arrows from one box to the same other one, in a flow | one arrow with both texts |
| A long text in a box | a short name in `boxes`, the rest in `note` or in a concept of its own |
| `mindmap` | a `list` with details fits better ([Write lists, comparisons and commands](./write-lists-comparisons-commands.md)) |

Colors, shapes and groups are left out.

Every field is described in [Feed format](../../architecture/feed-format.md#diagram), and what learners see in [Diagrams](../content/diagrams.md).
