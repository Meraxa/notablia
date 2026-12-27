import { describe, expect, it } from "vitest";
import { isCommand } from "./answers";

describe("EX-6: comparing a typed command", () => {
  it.each([
    ["the same", "git status", "git status"],
    ["spaces around it and more between", "  git   status ", "git status"],
    ["the prompt in front", "$ git status", "git status"],
    ["the prompt in the item", "git status", "$ git status"],
    ["single quotation marks for double ones", "grep 'a b' f", 'grep "a b" f'],
    ["curly quotation marks, as phones type them", "grep “a b” f", "grep 'a b' f"],
    ["a file for a placeholder", "git restore notes.md", "git restore <file>"],
    ["a text in quotation marks for one", 'git restore "my notes.md"', "git restore <file>"],
    [
      "a message inside the quotation marks",
      "git commit -m 'Fix it now'",
      'git commit -m "<message>"',
    ],
    ["a single word without them", "git commit -m Fix", 'git commit -m "<commit message>"'],
    ["two placeholders", "cp a.txt b.txt", "cp <from> <to>"],
    ["a placeholder within a word", "ssh -p 22 tim@host", "ssh -p <port> <user>@<host>"],
    ["the placeholder as it stands there", "git switch <branch name>", "git switch <branch name>"],
    ["a placeholder in another language", "cat a.txt", "cat <schlüssel>"],
    ["placeholders without anything between them", "cat ab", "cat <a><b>"],
    ["signs that mean something in a pattern", "ls *.md | wc -l", "ls *.md | wc -l"],
    [
      "quotation marks inside a message",
      `git commit -m "Rename 'a' to 'b'"`,
      'git commit -m "<message>"',
    ],
    ["apostrophes in a message", `git commit -m "Don't, you can't"`, 'git commit -m "<message>"'],
    [
      "one text in other marks, after one that keeps its own",
      `awk '{print $1}' "my file"`,
      "awk '{print $1}' 'my file'",
    ],
  ])("counts %s as right", (_, typed, command) => {
    expect(isCommand(typed, [command])).toBe(true);
  });

  it.each([
    ["other capitals", "git branch -D x", "git branch -d x"],
    ["a missing option", "git reset HEAD~1", "git reset --soft HEAD~1"],
    ["a space in a placeholder", "git restore my notes.md", "git restore <file>"],
    ["nothing for a placeholder", "ssh -p 22 @host", "ssh -p 22 <user>@host"],
    [
      "other marks inside a text in quotation marks",
      `psql -c "name = "Tim""`,
      `psql -c "name = 'Tim'"`,
    ],
    ["half of a pipe", "ls *.md", "ls *.md | wc -l"],
    ["more after the command", "git status -s", "git status"],
    ["double quotation marks around a variable", 'awk "{print $1}" f', "awk '{print $1}' f"],
    ["a sign that means something in a pattern", "ls xmd", "ls .md"],
    ["a redirection, which is no placeholder", "sort names out", "sort < in > out"],
  ])("counts %s as different", (_, typed, command) => {
    expect(isCommand(typed, [command])).toBe(false);
  });

  it("knows every command the item accepts", () => {
    expect(isCommand("git switch -c x", ["git checkout -b <name>", "git switch -c <name>"])).toBe(
      true,
    );
  });

  it("answers at once, whatever a source's command looks like", () => {
    const command = `x ${"<a>".repeat(100)} y`;
    const started = performance.now();
    expect(isCommand(`x ${"b".repeat(60)}`, [command])).toBe(false);
    expect(performance.now() - started).toBeLessThan(200);
  });
});
