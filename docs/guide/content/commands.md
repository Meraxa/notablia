---
type: Explanation
title: Commands
description: You see what a command should do and type it, and notablia checks what you typed.
status: draft
tags: [guide, content]
---

# Commands

Reading a command is easy, remembering it at the terminal is not.
So notablia has you type it.

## Type a command

The first time, a command comes as a flip card: what it does, then the command.
After that, you type it:

![A command card: "Undo the last commit, but keep its changes staged", a field "Type the command", I don't know and Check](./images/command-type.png)

1. Read what the command should do, such as "Undo the last commit, but keep its changes staged".
2. Type it and select **Check**, or press Enter. If you can't think of it, select **I don't know**.
3. notablia compares:
   - **It is the same:** notablia rates it **Good**.
   - **It differs:** the card shows what you typed above the right command, and you rate yourself. Often there is more than one way to write a command.
   - **I don't know** counts as **Again**.

| You type | Counts as |
| --- | --- |
| More spaces, or a leading `$` | The same |
| `"` instead of `'` | The same, unless the text between them has a `$`, `` ` ``, `\` or `!`, which a shell treats differently |
| `git restore notes.md` for `git restore <file>` | The same: `<file>` stands for any name |
| Another command that your source accepts | The same |
| Other capitals, such as `-D` for `-d` | Different, because they mean something else |

![A command card: "Undo the last commit, but keep its changes staged", the typed command "git reset HEAD~1" above the right one, "Is it the same? Rate yourself." and the four ratings](./images/command-differs.png)

notablia only compares the text. It never runs a command.

How commands are written for notablia is described in [Write lists, comparisons and commands](../authors/write-lists-comparisons-commands.md).
