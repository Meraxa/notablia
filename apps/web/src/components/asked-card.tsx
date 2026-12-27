import type { Interval } from "@notablia/scheduler";
import { Check, X } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { Answered } from "@/components/answer-form";
import { DiagramWith } from "@/components/diagram";
import { ExternalLink } from "@/components/external-link";
import { Heading } from "@/components/heading";
import { LearningCard } from "@/components/learning-card";
import { httpsHref, Markdown } from "@/components/markdown";
import { Entries, Sides } from "@/components/note-content";
import { Notice } from "@/components/notice";
import { Text } from "@/components/text";
import type { ComparisonShown } from "@/kinds/comparison";
import type { DiagramShown } from "@/kinds/diagram";
import type { ListShown } from "@/kinds/list";
import type { Asked } from "@/kinds/parts";
import { messages } from "@/messages/en";

/** What can be asked for part by part (EX-9, DIA-7). */
export type AskedContent = ListShown | ComparisonShown | DiagramShown;

export type AskedCardProps<Content extends AskedContent> = {
  /** The source's title. */
  source: string;
  /** The title of the list, the comparison or the diagram. */
  headline: string;
  content: Content;
  /** The page the item comes from; shown only when it uses https (FEED-7). */
  url: string | null;
  /** The part that is asked for (EX-9). */
  asked: Asked;
  /** The places that went wrong and when the card comes back; null while it is asked. */
  outcome: { mistakes: ReadonlySet<number>; comesBack: Interval } | null;
  /** The answer is being stored. */
  busy: boolean;
  /** A note at the end of the card, such as that the answer couldn't be stored (DEV-15). */
  notice?: string | null;
  /** Everything is answered: the places that went wrong (EX-12). */
  onAnswered: (mistakes: ReadonlySet<number>) => void;
  onContinue: () => void;
  /** The first choice, which takes focus for each card. */
  choiceRef: RefObject<HTMLButtonElement | null>;
  /** **Continue**, which takes focus once notablia has rated the card. */
  continueRef: RefObject<HTMLButtonElement | null>;
};

/** "Places 6 to 10 of 10", "Part 2 of 2", or nothing when everything is asked at once (EX-9). */
function partOf(content: AskedContent, { part, parts, places }: Asked) {
  if (parts === 1) return null;
  const m = messages.exercise;
  const [first] = places;
  if (content.kind !== "list" || !content.ordered || first === undefined)
    return m.part(part, parts);
  return m.places(first + 1, first + places.length, content.entries.length);
}

/** How it went: the number of mistakes, and the part with each of them marked (EX-12). */
function Result({
  content,
  asked,
  mistakes,
}: {
  content: AskedContent;
  asked: Asked;
  mistakes: ReadonlySet<number>;
}) {
  const right = mistakes.size === 0;
  const Icon = right ? Check : X;
  // The card's status says the same to screen readers.
  const howItWent = (
    <p
      aria-hidden="true"
      className={`flex items-center gap-1.5 font-semibold ${right ? "text-success" : "text-danger"}`}
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      {messages.exercise.mistakes(mistakes.size)}
    </p>
  );
  if (content.kind === "diagram") {
    // The whole diagram, where it stood before, with its note (DIA-11, DIA-13).
    const missed = content.asked.filter((_, place) => mistakes.has(place));
    return (
      <DiagramWith diagram={content} looks={new Map(missed.map((label) => [label, "missed"]))}>
        {howItWent}
        {content.note && <Markdown>{content.note}</Markdown>}
      </DiagramWith>
    );
  }
  const pick = <Row extends { text: string }>(rows: readonly Row[]) => ({
    rows: rows.filter((_, place) => asked.places.includes(place)),
    wrong: new Set(rows.flatMap(({ text }, place) => (mistakes.has(place) ? [text] : []))),
  });
  let part: ReactNode;
  if (content.kind === "list") {
    const { rows, wrong } = pick(content.entries);
    const start = (asked.places[0] ?? 0) + 1;
    part = <Entries ordered={content.ordered} entries={rows} start={start} wrong={wrong} />;
  } else {
    const { rows, wrong } = pick(content.statements);
    part = <Sides sides={content.sides} statements={rows} wrong={wrong} />;
  }
  return (
    <>
      {howItWent}
      {part}
    </>
  );
}

/**
 * What `OrderCard`, `MatchCard` and `FillCard` share, built on `LearningCard`: the source, the
 * title and which part is asked (EX-9), then the questions, and at the end how
 * it went, when the card comes back and **Continue** (EX-12). `status` is what
 * screen readers hear after each answer (EX-13).
 */
export function AskedCard({
  source,
  headline,
  content,
  url,
  asked,
  outcome,
  notice = null,
  status,
  headerId,
  actions = null,
  onContinue,
  continueRef,
  children,
}: Omit<AskedCardProps<AskedContent>, "busy" | "onAnswered" | "choiceRef"> & {
  status: string;
  /** The ID of the title and the part, which describe the first question. */
  headerId?: string;
  /** What stands below the card while it is asked, such as **Continue** after a wrong choice. */
  actions?: ReactNode;
  children: ReactNode;
}) {
  const href = url ? httpsHref(url) : null;
  const part = partOf(content, asked);
  return (
    <>
      <LearningCard>
        <div id={headerId} className="grid gap-3">
          <Text tone="muted" size="sm">
            {source}
          </Text>
          <Heading level={1} variant="display">
            {headline}
          </Heading>
          {part && (
            <Text tone="muted" size="sm">
              {part}
            </Text>
          )}
        </div>
        {outcome ? (
          <div className="grid gap-3 border-t border-line pt-3">
            <Result content={content} asked={asked} mistakes={outcome.mistakes} />
            {href && <ExternalLink href={href}>{messages.session.openInSource}</ExternalLink>}
          </div>
        ) : (
          children
        )}
        {notice && <Notice>{notice}</Notice>}
        <p role="status" className="sr-only">
          {outcome ? messages.exercise.mistakes(outcome.mistakes.size) : status}
        </p>
      </LearningCard>
      {outcome ? (
        <Answered comesBack={outcome.comesBack} onContinue={onContinue} continueRef={continueRef} />
      ) : (
        actions
      )}
    </>
  );
}
