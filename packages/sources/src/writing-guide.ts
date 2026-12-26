// What get_writing_guide returns (docs/architecture/mcp-server.md, "The
// tools"): the notablia-feed skill without its frontmatter (HOST-16), the
// published schema and every kind's description (feed-format.md).
import { feedSchema, KINDS, SCHEMA_URL } from "@notablia/feed";

/** The skill's text without the frontmatter between its first two `---` lines. */
export function skillBody(skill: string): string {
  return skill.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "").trim();
}

/** The guide for `skill`, the text of .agents/skills/notablia-feed/SKILL.md. */
export function writingGuide(skill: string): string {
  const kinds = KINDS.map(
    (kind) => `### ${kind.kind}\n\n${kind.description}\n\nPolicies: ${kind.policies.join(", ")}.`,
  );
  return [
    skillBody(skill),
    "## The kinds",
    ...kinds,
    "## The published schema",
    `The JSON Schema of format 1, as ${SCHEMA_URL} publishes it:`,
    `\`\`\`json\n${JSON.stringify(feedSchema(), null, 2)}\n\`\`\``,
  ].join("\n\n");
}
