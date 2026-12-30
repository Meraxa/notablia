import { isDirection } from "@notablia/scheduler";
import type { StatusLine } from "@/components/search-result";
import { vocabContent } from "@/kinds";
import { messages } from "@/messages/en";
import type { ItemRow } from "./db";
import type { ItemStatus, SkillStatus } from "./search";

function skillText(status: SkillStatus): string {
  const m = messages.search.status;
  if (status.state === "new") return m.new;
  if (status.state === "due") return m.due;
  return m.later(status.next);
}

/** An item's status, one line, or one for each direction of a word (SEARCH-13). */
export function statusLines(status: ItemStatus, item: ItemRow): StatusLine[] {
  const m = messages.search.status;
  const line = (text: string) => [{ id: "item", text }];
  if ("gatedBy" in status) return line(m.gated(status.gatedBy));
  if ("marked" in status) return line(m.marked);
  switch (status.policy) {
    case "study":
      return line(
        m.lesson(status.lesson.number, status.total, messages.lessons.states[status.lesson.state]),
      );
    case "reference":
      return line(m.reference);
    case "resurface":
      return line(status.daysAgo === null ? m.notBack : m.cameBack(status.daysAgo));
    case "memorize": {
      const word = vocabContent(item);
      return status.skills.map((skill) => {
        const id = skill.skillId;
        const name = id.slice(id.lastIndexOf("/") + 1);
        const text = skillText(skill);
        return word && isDirection(name)
          ? { id, text: m.direction(messages.word.direction(name, word), text) }
          : { id, text };
      });
    }
  }
}
