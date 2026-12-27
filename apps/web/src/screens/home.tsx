import { Bot, FileUp, RefreshCw } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Card } from "@/components/card";
import { Heading } from "@/components/heading";
import { DoneCard, LearnCard } from "@/components/learn-card";
import { LessonPath } from "@/components/lesson-path";
import { NextLessonCard } from "@/components/next-lesson-card";
import { Notice } from "@/components/notice";
import { ProgressFigures } from "@/components/progress-figures";
import { useFocusOnOpen } from "@/components/screen";
import { Section } from "@/components/section";
import { AddCard, SourceCard } from "@/components/source-card";
import { Text } from "@/components/text";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { WaitingLine } from "@/components/waiting-line";
import type { CatalogFeed } from "@/lib/catalog";
import type { WaitingSourceRow } from "@/lib/db";
import type { Problem } from "@/lib/failures";
import { SOURCE_SORTS, type SourceSort } from "@/lib/library";
import type { LoadedPicture } from "@/lib/pictures";
import type { StartData, StartSource } from "@/lib/start";
import type { StatisticsData } from "@/lib/statistics";
import { messages } from "@/messages/en";

export type HomeProps = {
  data: StartData;
  /** Read after everything above it (HOME-16): undefined until then, null before the first rating. */
  statistics: StatisticsData | null | undefined;
  now: Date;
  /** The next lesson's picture (CRS-14); null without one, or while it isn't on the device. */
  picture: LoadedPicture | null;
  /** What has failed for more than a day, above everything (SYNC-14). */
  problem?: Problem | null;
  /** What just happened in the panel, above the library, such as a removed source (HOME-6). */
  notice?: string | null;
  /** Something stands over the page, so its keys are off. */
  covered?: boolean;
  onLearn: () => void;
  onOpenLesson: (feedId: string, itemId: string) => void;
  onOpenSource: (feedId: string) => void;
  onAdd: () => void;
  /** Opens the updates (UPD-21). */
  onReview: () => void;
  /** Puts off the updates on the line (UPD-20). */
  onLater: () => void;
  /** Opens the preview of a new source from an agent (HOST-20). */
  onOpenWaiting: (feedId: string) => void;
  /** Puts off the line of new sources (HOST-19). */
  onLaterNew: () => void;
  /** notablia's own feeds, for the first day (HOME-17). */
  catalog: readonly CatalogFeed[];
  onOpenFeed: (url: string) => void;
  onConnectAgent: () => void;
};

/** The home page (docs/architecture/home.md): Today, the lessons, the library and the progress. */
export function Home(props: HomeProps) {
  const page = useRef<HTMLDivElement>(null);
  useFocusOnOpen(page);
  return (
    <div
      ref={page}
      className="mx-auto grid w-full max-w-page content-start gap-12 px-4 pt-7 pb-20 lg:px-8"
    >
      {props.data.sources.length === 0 ? <FirstDay {...props} /> : <Page {...props} />}
    </div>
  );
}

function Page(props: HomeProps) {
  const { data, statistics } = props;
  return (
    <>
      <Today {...props} />
      {data.courses.length > 0 && <Lessons data={data} onOpenLesson={props.onOpenLesson} />}
      <Library {...props} />
      {statistics && (
        <Section id="progress" title={messages.home.sections.progress}>
          <ProgressFigures statistics={statistics} states={allStates(data.sources)} />
        </Section>
      )}
    </>
  );
}

/** Every source's items together, by how far they are (STAT-11). */
function allStates(sources: readonly StartSource[]) {
  const all = { known: 0, learning: 0, notStarted: 0 };
  for (const { states } of sources) {
    all.known += states?.known ?? 0;
    all.learning += states?.learning ?? 0;
    all.notStarted += states?.notStarted ?? 0;
  }
  return all.known + all.learning + all.notStarted > 0 ? all : null;
}

function Problems({ problem }: { problem: Problem | null | undefined }) {
  const m = messages.today;
  if (!problem) return null;
  return (
    <Notice>
      {problem.what === "saving"
        ? m.savingFails(problem.since, problem.count)
        : m.sourcesFail(problem.since)}
    </Notice>
  );
}

/** The new sources from agents that wait and weren't put off, in one line (HOST-19). */
function NewSources({ data, onOpenWaiting, onLaterNew }: HomeProps) {
  const fresh = data.waiting.filter((source) => !source.putOff);
  const [first] = fresh;
  if (!first) return null;
  return (
    <WaitingLine
      icon={Bot}
      onReview={() => {
        if (fresh.length === 1) onOpenWaiting(first.feedId);
        else document.getElementById("new-from-agent")?.focus();
      }}
      onLater={onLaterNew}
    >
      {messages.today.newSources(fresh.map((source) => source.title))}
    </WaitingLine>
  );
}

function Today(props: HomeProps) {
  const { data, now, picture, problem, covered = false, onLearn, onOpenLesson } = props;
  const m = messages.home;
  const { due, newToday, quotes, course } = data;
  const nothingLeft = due + newToday + (quotes ?? 0) === 0;
  const next = course?.next ?? null;

  // Enter starts learning while no control has the focus (HOME-8).
  useEffect(() => {
    if (nothingLeft || covered) return;
    const onKey = (event: KeyboardEvent) => {
      const at = event.target as HTMLElement;
      if (event.key !== "Enter" || !(at === document.body || at.matches("h1, h2"))) return;
      event.preventDefault();
      onLearn();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [nothingLeft, covered, onLearn]);

  return (
    <section id="today" aria-labelledby="today-title" className="grid scroll-mt-24 gap-4">
      <div className="flex flex-wrap items-baseline gap-x-4">
        <Heading level={1} variant="display" id="today-title">
          {m.sections.today}
        </Heading>
        <Text tone="muted">{m.date(now)}</Text>
      </div>
      <Problems problem={problem} />
      <div className={next ? "grid gap-4 lg:grid-cols-2" : "grid gap-4"}>
        {nothingLeft ? (
          <DoneCard
            title={data.answeredToday ? m.done : m.nothingNow}
            lines={[
              ...(data.allPaused ? [messages.today.allPaused] : []),
              ...(data.next ? [messages.today.nextReview(data.next)] : []),
            ]}
          />
        ) : (
          <LearnCard
            due={due}
            newToday={newToday}
            quotes={quotes}
            bySource={data.sources
              .filter((source) => source.today > 0)
              .sort((a, b) => b.today - a.today)
              .map(({ feedId, title, today }) => ({ feedId, title, count: today }))}
            onLearn={onLearn}
          />
        )}
        {course && next && (
          <NextLessonCard
            course={course.title}
            title={next.title}
            number={next.number}
            lessons={course.lessons.length}
            first={course.finished === 0}
            picture={picture}
            newUsedUp={data.newUsedUp}
            main={nothingLeft}
            onOpen={() => onOpenLesson(course.feedId, next.itemId)}
          />
        )}
      </div>
      <div className="flex flex-wrap gap-4 empty:hidden">
        <NewSources {...props} />
        {data.updates.length > 0 && (
          <WaitingLine icon={RefreshCw} onReview={props.onReview} onLater={props.onLater}>
            {messages.today.updates(data.updates)}
          </WaitingLine>
        )}
      </div>
    </section>
  );
}

function Lessons({ data, onOpenLesson }: Pick<HomeProps, "data" | "onOpenLesson">) {
  const m = messages.home;
  const { courses } = data;
  const [chosen, setChosen] = useState<string | null>(null);
  // The course of Today, or without one the course added last (HOME-12).
  const start = data.course?.feedId ?? courses.at(-1)?.feedId;
  const shown =
    courses.find((course) => course.feedId === chosen) ??
    courses.find((course) => course.feedId === start);
  if (!shown) return null;
  return (
    <LessonPath
      key={shown.feedId}
      lessons={shown.lessons}
      finished={shown.finished}
      paused={shown.paused}
      choice={
        courses.length > 1 && (
          <SegmentedControl
            label={m.course}
            options={courses.map(({ feedId, title }) => ({ value: feedId, label: title }))}
            value={shown.feedId}
            onValueChange={setChosen}
          />
        )
      }
      onOpen={(itemId) => onOpenLesson(shown.feedId, itemId)}
    />
  );
}

/** The new sources from agents, at the top of the library (HOST-18). */
function FromAgent({
  waiting,
  onOpenWaiting,
}: {
  waiting: readonly WaitingSourceRow[];
  onOpenWaiting: (feedId: string) => void;
}) {
  if (waiting.length === 0) return null;
  return (
    <Card className="gap-3 py-5">
      <Heading level={3} id="new-from-agent">
        {messages.sources.newFromAgent}
      </Heading>
      <ul className="flex flex-wrap gap-3">
        {waiting.map((source) => (
          <li key={source.feedId}>
            <Button onClick={() => onOpenWaiting(source.feedId)}>
              {source.title}
              <span className="font-normal text-muted">
                {messages.sources.items(source.itemCount)}
              </span>
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Library({ data, notice, onOpenSource, onOpenWaiting, onAdd }: HomeProps) {
  const m = messages.library;
  const [chosen, setChosen] = useState<SourceSort | "all">("all");
  const sorts = SOURCE_SORTS.filter((sort) => data.sources.some((source) => source.sort === sort));
  // A sort goes with its last source.
  const sort = chosen !== "all" && sorts.includes(chosen) ? chosen : "all";
  return (
    <Section
      id="library"
      title={messages.home.sections.library}
      beside={
        sorts.length > 1 && (
          <SegmentedControl
            label={m.sort}
            options={[
              { value: "all" as const, label: m.all },
              ...sorts.map((value) => ({ value, label: m.filters[value] })),
            ]}
            value={sort}
            onValueChange={setChosen}
          />
        )
      }
    >
      {notice && <Notice>{notice}</Notice>}
      <FromAgent waiting={data.waiting} onOpenWaiting={onOpenWaiting} />
      <ul className="grid gap-4 lg:grid-cols-3">
        {data.sources
          .filter((source) => sort === "all" || source.sort === sort)
          .map((source) => (
            <li key={source.feedId}>
              <SourceCard
                sort={source.sort}
                title={source.title}
                states={source.states}
                itemCount={source.itemCount}
                lessons={source.lessons}
                today={source.today}
                update={source.update !== null}
                paused={source.paused}
                onOpen={() => onOpenSource(source.feedId)}
              />
            </li>
          ))}
        <li>
          <AddCard onAdd={onAdd} />
        </li>
      </ul>
    </Section>
  );
}

/** One of the ways to bring something of one's own (HOME-17). */
function Way({
  icon,
  title,
  body,
  action,
  onSelect,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  action: string;
  onSelect: () => void;
}) {
  return (
    <Card className="content-start justify-items-start gap-3 py-6">
      {icon}
      <Heading level={3}>{title}</Heading>
      <Text tone="muted">{body}</Text>
      <Button onClick={onSelect}>{action}</Button>
    </Card>
  );
}

/** The page without a source (HOME-17): notablia's own feeds, and the ways to bring something else. */
function FirstDay(props: HomeProps) {
  const { catalog, onOpenFeed, onAdd, onConnectAgent, problem, notice } = props;
  const m = messages.home;
  return (
    <section
      id="today"
      aria-labelledby="today-title"
      className="mx-auto grid w-full max-w-xl gap-6 pt-4"
    >
      <Problems problem={problem} />
      {notice && <Notice>{notice}</Notice>}
      <NewSources {...props} />
      <FromAgent waiting={props.data.waiting} onOpenWaiting={props.onOpenWaiting} />
      <div className="grid gap-1">
        <Heading level={1} variant="display" id="today-title">
          {m.firstDay}
        </Heading>
        <Text tone="muted">{m.firstDayBody}</Text>
      </div>
      <ul className="grid gap-4">
        {catalog.map((feed) => (
          <li
            key={feed.url}
            className="flex flex-wrap items-center gap-x-6 gap-y-4 rounded-lg bg-accent-soft p-6"
          >
            <div className="flex-1">
              <Heading variant="title">{feed.title}</Heading>
              <Text>{feed.description}</Text>
            </div>
            <Button variant="primary" onClick={() => onOpenFeed(feed.url)}>
              {m.add}
              <span className="sr-only">{feed.title}</span>
            </Button>
          </li>
        ))}
      </ul>
      <Heading>{m.bringYourOwn}</Heading>
      <div className="grid gap-4 lg:grid-cols-2">
        <Way
          icon={<Bot aria-hidden="true" className="size-6 text-accent-2" />}
          title={m.agent}
          body={m.agentBody}
          action={m.agentAction}
          onSelect={onConnectAgent}
        />
        <Way
          icon={<FileUp aria-hidden="true" className="size-6 text-accent-2" />}
          title={m.fileOrAddress}
          body={m.fileOrAddressBody}
          action={m.fileOrAddressAction}
          onSelect={onAdd}
        />
      </div>
    </section>
  );
}
