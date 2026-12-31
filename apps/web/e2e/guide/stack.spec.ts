import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { revision } from "@notablia/feed";
import { expect, type Page, test } from "@playwright/test";
import { messages } from "../../src/messages/en";
import { call, connect } from "../agent";
import { signIn } from "../client";
import {
  catalogFeed,
  deleteFeeds,
  openCommonFeed,
  previewAs,
  SAMPLE,
  SCIENCE,
  type ServedFeed,
  serveFeed,
} from "../feeds";
import {
  accountPopover,
  closePanel,
  homeSection,
  lessonsLine,
  librarySource,
  missingMedia,
  nextReviewPrefix,
  openAccountMenu,
  openAccountPanel,
  openAdd,
  openSource,
  ratingButton,
  searchField,
  searchResult,
  sectionLink,
  selectName,
  signOutItem,
  startLearning,
  tokenUsedToday,
} from "../home";
import { quoteFeedback, quotesFeed, RECALL, WALDEN, WISE } from "../quotes";
import { uploadSource } from "../repository";
import { admin, must } from "../stack-build/days";
import { saveEvents, weeksOfLearning } from "./month";
import { COMMAND, COMPARISON, CONCEPT, DIAGRAM, NOTES, noteReviews, RISKS, STEPS } from "./notes";
import { offerInstall, shoot } from "./shoot";
import {
  HEARD_AND_SAID,
  READ_AND_TYPED,
  replaceSpeechRecognition,
  SHOWN,
  say,
  uploadWithPictures,
  uploadWithSounds,
  VOCABULARY,
  wordReviews,
} from "./words";

// The guide's screenshots from the dev server and the local stack: "Create an
// account", "Install the app", "Add your first source", "Your first session",
// "Answer exercises and rate yourself", "The home page", "Run a session",
// "Work through a course", "Resurfacing quotes", "Reference items",
// "Settings", "Add a source by URL", "Add a source from a file", "Learn
// offline and on several devices", "Keep your content up to date", "Pause or
// remove a source", "Add content with an agent", "Statistics", "Vocabulary",
// "Listen to words and say them", "Pictures", "Commands", "Notes and concepts",
// "Lists and comparisons", "Diagrams", "Book quotes", "Podcast quotes", "Upload a source from a private repository" and
// "Download your progress". The test users sign in through the backend client
// (ACC-14); the feeds are served here, picked as files, uploaded, or written
// through the MCP server.

const EXAMPLE_URL = "https://example.com/learn.json";
const LOCAL_MCP_URL = "http://localhost:3002/mcp";
const EXAMPLE_TOKEN = `notablia_${"0123456789abcdef".repeat(4)}`;
let sample: ServedFeed;
let science: ServedFeed;
let example: ServedFeed;

test.beforeAll(async () => {
  sample = await serveFeed(SAMPLE.body);
  // EX-2 draws by skill ID: keep Spaced repetition a flip on its first review
  // so the guide always captures a session card with Show answer.
  must(
    await admin.from("feeds").upsert({
      id: "8595e1bc-47ee-4ed1-bf24-700000000000",
      url: sample.url,
    }),
  );
  science = await serveFeed(SCIENCE.body);
  const items = [];
  for (const [position, term] of [
    "Threat model",
    "Least privilege",
    "Defense in depth",
  ].entries()) {
    const item = {
      kind: "concept" as const,
      id: `item-${position}`,
      policy: "memorize",
      term,
      body: `What **${term}** means.`,
    };
    items.push({ ...item, revision: await revision(item) });
  }
  example = await serveFeed(
    JSON.stringify({
      format: 1,
      source: {
        title: "Notes on security",
        language: "en",
        author: "Sam Example",
        homepage: "https://example.com/",
      },
      items,
    }),
  );
});

test.afterAll(async () => {
  await Promise.all([sample.close(), science.close(), example.close()]);
  await deleteFeeds([sample.url, science.url, example.url]);
});

/** Shots `learnDay` takes the first time each moment comes. */
type Shots = Partial<Record<"quote" | "card" | "answer" | "sessionDone", () => Promise<void>>>;

/**
 * Learns until the day is done, as e2e/learn.ts does: each card rated Good,
 * each quote answered with Fine, and Keep going after a full session. On the
 * way it takes each shot once: the first quote, the first card before and
 * after it is turned over, and the end of the first full session.
 */
async function learnDay(page: Page, shots: Shots) {
  const show = page.getByRole("button", { name: messages.session.showAnswer });
  const name = page.getByRole("textbox", { name: messages.note.whatIsItCalled });
  const fine = page.getByRole("button", { name: messages.session.feedback.fine });
  const done = page.getByRole("heading", { level: 1, name: messages.done.title });
  const sessionDone = page.getByRole("heading", { level: 1, name: messages.done.sessionDone });
  const left = new Map(Object.entries(shots));
  const take = async (moment: keyof Shots) => {
    const shot = left.get(moment);
    left.delete(moment);
    await shot?.();
  };
  for (let step = 0; step < 200; step++) {
    await expect(show.or(name).or(fine).or(done).or(sessionDone)).toBeVisible();
    if (await done.isVisible()) break;
    if (await sessionDone.isVisible()) {
      await take("sessionDone");
      await page.getByRole("button", { name: messages.done.keepGoing }).click();
      continue;
    }
    if (await fine.isVisible()) {
      // Before the shot, which takes the focus ring away.
      await expect(fine).toBeFocused();
      await take("quote");
      const quote = (await page.locator("blockquote").textContent()) ?? "";
      await page.keyboard.press("2");
      await expect(page.locator("blockquote").filter({ hasText: quote })).toHaveCount(0);
      continue;
    }
    if (await name.isVisible()) {
      // A concept asked for by its explanation (EX-8): the shots show the other cards.
      await expect(name).toBeFocused();
      await page.keyboard.type("Another name");
      await page.keyboard.press("Enter");
      await expect(ratingButton(page, 3)).toBeFocused();
      await page.keyboard.press("3");
      continue;
    }
    await expect(show).toBeFocused();
    await take("card");
    await page.keyboard.press("Space");
    await expect(ratingButton(page, 3)).toBeFocused();
    await take("answer");
    await page.keyboard.press("3");
  }
  await expect(done).toBeVisible();
  expect([...left.keys()], "every shot taken").toEqual([]);
}

test("sign-in screen", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("button", { name: messages.signIn.continueWithGoogle }),
  ).toBeVisible();
  await shoot(page, "sign-in", { area: "card", section: page.locator("main section") });

  await offerInstall(page);
  await expect(page.getByRole("button", { name: messages.account.install })).toBeVisible();
  await shoot(page, "install", { area: "card", section: page.locator("main section") });
});

test("first source, a lesson, a session and settings", async ({ page }) => {
  const lessons = SAMPLE.policies.study ?? 0;
  await previewAs(page, SAMPLE.url, sample);
  await page.goto("/");
  expect(await signIn(page, "E2E_FIRST_RUN")).toBeNull();
  await page.reload();
  await expect(page.getByRole("heading", { name: messages.home.firstDay })).toBeVisible();
  await shoot(page, "today-empty", { area: "screen" });

  await openAccountMenu(page);
  await expect(signOutItem(page)).toBeVisible();
  await shoot(page, "account", { area: "screen" });
  await accountPopover(page).getByRole("button", { name: messages.settings.title }).click();
  await expect(page.getByRole("dialog", { name: messages.settings.title })).toBeVisible();
  await shoot(page, "settings", { folder: "account", area: "card" });
  await closePanel(page);

  // "Add your first source": the catalog of common feeds on Add a source.
  await openAdd(page);
  await expect(catalogFeed(page, SCIENCE)).toBeVisible();
  await shoot(page, "add-source", { area: "card" });
  await closePanel(page);

  await openCommonFeed(page, SAMPLE);
  await expect(page.getByRole("heading", { name: SAMPLE.title })).toBeVisible();
  await shoot(page, "preview-sample", { area: "card" });
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  // The course card with the sample's first lesson (CRS-14).
  await expect(
    page.getByRole("button", { name: messages.lessons.start, exact: true }),
  ).toBeVisible();
  await shoot(page, "home", { area: "screen" });
  await shoot(page, "home", { folder: "learning", area: "screen" });

  await sectionLink(page, "library").click();
  await expect(librarySource(page, SAMPLE.title)).toContainText(lessonsLine(0, lessons));
  await shoot(page, "sources", { area: "screen" });

  // "Add a common feed": the catalog with the sample "Added" (CF-4), and the
  // preview of a common feed with its license and credits (SRC-6).
  await previewAs(page, SCIENCE.url, science);
  await openAdd(page);
  await expect(catalogFeed(page, SAMPLE)).toContainText(messages.addSource.added);
  await shoot(page, "catalog", { folder: "sources", area: "card" });
  await catalogFeed(page, SCIENCE).click();
  await expect(page.getByText(messages.preview.basedOn)).toBeVisible();
  await shoot(page, "preview-common", { folder: "sources", area: "card" });
  await closePanel(page);
  await sectionLink(page, "today").click();

  // "Reference items": Search on a first visit, then a cheat sheet opened.
  await searchField(page).click();
  await expect(page.getByText(messages.search.hint)).toBeVisible();
  await shoot(page, "search", { folder: "content", area: "screen" });
  await searchField(page).fill("ratings glance");
  const cheatSheet = searchResult(page, "The four ratings at a glance");
  await cheatSheet.click();
  await expect(page.getByRole("cell", { name: "You forgot" })).toBeVisible();
  await shoot(page, "search-result", { folder: "content", area: "screen" });
  await searchField(page).press("Escape");

  // "Work through a course": the first lesson, with its second text, after
  // the first exercise, shot on the way, and its end. Each text is read, each
  // card rated Good and the quote answered with Fine.
  await page.getByRole("button", { name: messages.lessons.start, exact: true }).click();
  const next = page.getByRole("button", { name: messages.lesson.continue });
  const show = page.getByRole("button", { name: messages.session.showAnswer });
  const fine = page.getByRole("button", { name: messages.session.feedback.fine });
  const finished = page.getByRole("heading", { level: 1, name: messages.lesson.finished });
  const bar = page.getByRole("progressbar", { name: messages.lesson.stepsDone });
  let lessonShot = false;
  for (let step = 0; step < 50; step++) {
    await expect(next.or(show).or(fine).or(finished)).toBeVisible();
    if (await finished.isVisible()) break;
    if (await next.isVisible()) {
      if ((await bar.getAttribute("aria-valuenow")) === "2") {
        await shoot(page, "lesson", { folder: "learning", area: "screen" });
        lessonShot = true;
      }
      await next.click();
    } else if (await fine.isVisible()) {
      const quote = (await page.locator("blockquote").textContent()) ?? "";
      await page.keyboard.press("2");
      await expect(page.locator("blockquote").filter({ hasText: quote })).toHaveCount(0);
    } else {
      await page.keyboard.press("Space");
      await expect(ratingButton(page, 3)).toBeFocused();
      await page.keyboard.press("3");
    }
  }
  await expect(finished).toBeVisible();
  expect(lessonShot).toBe(true);
  await shoot(page, "lesson-finished", { folder: "learning", area: "screen" });
  await page.getByRole("button", { name: messages.lesson.done }).click();

  // "Your first session": today's quotes, then the lesson's cards, a few
  // minutes early (SCH-11).
  await startLearning(page).click();
  await learnDay(page, {
    quote: () => shoot(page, "quote", { folder: "content", area: "screen" }),
    card: () => shoot(page, "session", { area: "screen" }),
  });
  await shoot(page, "done", { area: "screen" });
  await shoot(page, "done", { folder: "learning", area: "screen" });
  await page.getByRole("button", { name: messages.done.backToHome }).click();

  // "Work through a course": the course's screen, its first lesson finished.
  await openSource(page, SAMPLE.title);
  await expect(
    page
      .getByRole("dialog", { name: SAMPLE.title })
      .getByText(messages.lessons.progress(1, lessons)),
  ).toBeVisible();
  await shoot(page, "course", { folder: "learning", area: "card" });
});

test("a day of sessions", async ({ page }) => {
  // "Answer exercises and rate yourself" and "Run a session": Learning
  // science basics has no lessons, so its first day takes more than one
  // session (SCH-18). The account is a fresh one of its own.
  await previewAs(page, SCIENCE.url, science);
  await page.goto("/");
  expect(await signIn(page, "E2E_OFFLINE")).toBeNull();
  await page.reload();
  await openCommonFeed(page, SCIENCE);
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await startLearning(page).click();
  await learnDay(page, {
    answer: () => shoot(page, "answer", { folder: "learning", area: "screen" }),
    sessionDone: () => shoot(page, "session-done", { folder: "learning", area: "screen" }),
  });
});

test("a source added by URL", async ({ page }) => {
  await previewAs(page, EXAMPLE_URL, example);
  await page.goto("/");
  expect(await signIn(page, "E2E_DOWNLOAD")).toBeNull();
  await page.reload();
  await openAdd(page);
  await page.getByLabel(messages.addSource.feedAddress).fill(EXAMPLE_URL);
  await shoot(page, "add-source", { folder: "sources", area: "card" });

  await page.getByRole("button", { name: messages.addSource.check }).click();
  await expect(page.getByRole("heading", { name: "Notes on security" })).toBeVisible();
  await shoot(page, "preview", { folder: "sources", area: "card" });
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await openSource(page, "Notes on security");
  const learn = page.getByRole("button", {
    name: messages.sourceLearning.learnFor("Notes on security"),
  });
  await expect(learn).toBeVisible();
  await learn.click();
  await expect(page.locator("main header")).toContainText("Notes on security");
  await shoot(page, "one-source", { folder: "learning", area: "screen" });

  await page.keyboard.press("Control+Enter");
  await expect(page.getByText(messages.session.wontBeAsked("Threat model"))).toBeVisible();
  await shoot(page, "never-ask-again", { folder: "learning", area: "screen" });
  await page.getByRole("button", { name: messages.session.endSession }).click();
  await searchField(page).fill("threat model");
  await searchResult(page, "Threat model").click();
  await expect(page.getByRole("button", { name: messages.search.learnAgain })).toBeVisible();
  await shoot(page, "search-marked", { folder: "content", area: "screen" });
});

/**
 * A course as Claude writes it with the notablia-feed skill: no revisions,
 * each item with the page its facts come from, and the works it is based on.
 * The newer version adds a concept and rewrites another.
 */
function hokusai(newer: boolean) {
  const wiki = (page: string) => `https://en.wikipedia.org/wiki/${page}`;
  const concept = (id: string, term: string, body: string, page: string) => ({
    id,
    kind: "concept",
    policy: "memorize",
    term,
    body,
    url: wiki(page),
  });
  return {
    format: 1,
    source: {
      title: "Hokusai",
      author: "Claude",
      language: "en",
      description:
        "The life and work of Katsushika Hokusai, from Edo to the Great Wave, in two short lessons.",
      credits: [
        {
          title: "Hokusai",
          author: "Wikipedia contributors",
          url: wiki("Hokusai"),
          license: "CC-BY-SA-4.0",
        },
        {
          title: "The Great Wave off Kanagawa",
          author: "Wikipedia contributors",
          url: wiki("The_Great_Wave_off_Kanagawa"),
          license: "CC-BY-SA-4.0",
        },
      ],
    },
    items: [
      {
        id: "lessons/born-in-edo",
        kind: "lesson",
        policy: "study",
        title: "Born in Edo",
        url: wiki("Hokusai"),
        steps: [
          { type: "text", body: "Hokusai was born in **Edo**, today's Tokyo, in 1760." },
          { type: "practice", item: "edo" },
          { type: "text", body: "He trained in the studio of **Katsukawa Shunshō**." },
          { type: "practice", item: "ukiyo-e" },
        ],
      },
      {
        id: "lessons/the-great-wave",
        kind: "lesson",
        policy: "study",
        title: "The Great Wave",
        url: wiki("The_Great_Wave_off_Kanagawa"),
        steps: [
          { type: "text", body: "Around 1831 he published **Thirty-six Views of Mount Fuji**." },
          { type: "practice", item: "great-wave" },
        ],
      },
      concept(
        "edo",
        "Edo",
        "The old name of **Tokyo**, the seat of the shoguns, where Hokusai was born.",
        "Edo",
      ),
      concept(
        "ukiyo-e",
        "Ukiyo-e",
        newer
          ? "Woodblock prints and paintings of the **floating world**: actors, landscapes and the pleasures of city life in Edo."
          : "Pictures of the floating world.",
        "Ukiyo-e",
      ),
      concept(
        "great-wave",
        "The Great Wave off Kanagawa",
        "Hokusai's best-known print: a wave about to break over three boats, with **Mount Fuji** behind it.",
        "The_Great_Wave_off_Kanagawa",
      ),
      ...(newer
        ? [
            concept(
              "mount-fuji",
              "Mount Fuji",
              "Japan's highest mountain, in every print of the **Thirty-six Views**.",
              "Mount_Fuji",
            ),
          ]
        : []),
    ],
  };
}

/** Picks the course with the file picker that `button` opens. */
async function chooseHokusai(page: Page, button: string, newer: boolean) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: button, exact: true }).click();
  await (await chooser).setFiles({
    name: "hokusai.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(hokusai(newer), null, 2)),
  });
}

test("a course from a file", async ({ page }) => {
  await page.goto("/");
  expect(await signIn(page, "E2E_FILE_COURSE")).toBeNull();
  await page.reload();
  await openAdd(page);
  await shoot(page, "add-file", { folder: "sources", area: "card" });

  await chooseHokusai(page, messages.addSource.chooseFile, false);
  await expect(page.getByRole("heading", { name: "Hokusai" })).toBeVisible();
  await shoot(page, "preview-file", { folder: "sources", area: "card" });
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();

  await openSource(page, "Hokusai");
  await expect(page.getByText(messages.source.addedFromFile(new Date()))).toBeVisible();
  await shoot(page, "source-file", { folder: "sources", area: "card" });

  await chooseHokusai(page, messages.source.updateFromFile, true);
  await expect(page.getByRole("heading", { name: messages.changes.added(1) })).toBeVisible();
  await page.getByRole("button", { name: /^Ukiyo-e/ }).click();
  await expect(page.getByText(messages.changes.before)).toBeVisible();
  await shoot(page, "changes-file", { folder: "sources", area: "card" });
  await page.getByRole("button", { name: messages.updates.update, exact: true }).click();
  await expect(page.getByText(messages.updates.upToDate("Hokusai"))).toBeVisible();

  await page.getByRole("button", { name: messages.source.remove, exact: true }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await shoot(page, "remove-file", { folder: "sources", area: "screen" });
  await page.getByRole("button", { name: messages.dialog.cancel }).click();
});

/**
 * Shows the MCP server's production address and an example token on Your new
 * token, as the guide's setups do. The returned function gives the token the
 * backend really created, for the agent to connect with.
 */
async function showExampleToken(page: Page) {
  let created = "";
  await page.route("**/src/create-token-flow.tsx*", async (route) => {
    const response = await fetch(route.request().url());
    const code = await response.text();
    expect(code).toContain(LOCAL_MCP_URL);
    await route.fulfill({
      contentType: "text/javascript",
      body: code.replaceAll(LOCAL_MCP_URL, "https://mcp.notablia.dev/mcp"),
    });
  });
  await page.route(
    (url) => url.pathname.endsWith("/create_access_token"),
    async (route) => {
      // Node's fetch, as in previewAs.
      const request = route.request();
      const response = await fetch(request.url(), {
        method: "POST",
        headers: await request.allHeaders(),
        body: request.postData(),
      });
      created = (await response.json()) as string;
      const cors = response.headers.get("access-control-allow-origin");
      await route.fulfill({
        status: response.status,
        headers: cors ? { "access-control-allow-origin": cors } : {},
        json: EXAMPLE_TOKEN,
      });
    },
  );
  return () => created;
}

test("a course from an agent", async ({ page }) => {
  const tokens = messages.accessTokens;
  const tokenName = "Claude Code on my laptop";
  const realToken = await showExampleToken(page);
  // A course of the user's own, so Today and Sources look as they do in use.
  await previewAs(page, SAMPLE.url, sample);
  await page.goto("/");
  expect(await signIn(page, "E2E_MCP")).toBeNull();
  await page.reload();
  await openCommonFeed(page, SAMPLE);
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(
    page.getByRole("button", { name: messages.lessons.start, exact: true }),
  ).toBeVisible();

  await openAccountPanel(page, "agents");
  await page.getByRole("button", { name: tokens.create }).click();
  await page.getByRole("textbox", { name: messages.createToken.name }).fill(tokenName);
  await shoot(page, "create-token", { folder: "authors", area: "card" });
  await page.getByRole("button", { name: messages.createToken.create, exact: true }).click();
  await expect(page.getByText(EXAMPLE_TOKEN, { exact: true })).toBeVisible();
  await shoot(page, "new-token", { folder: "authors", area: "card" });
  await page.getByRole("button", { name: messages.newToken.done }).click();
  await expect(page.getByText(tokenName, { exact: true })).toBeVisible();

  const agent = await connect(LOCAL_MCP_URL, realToken());
  await call(agent, "create_source", hokusai(false));
  await agent.close();
  await page.reload();
  await expect(page.getByText(messages.today.newSources(["Hokusai"]))).toBeVisible();
  await shoot(page, "today-new-source", { folder: "authors", area: "screen" });

  await openAccountPanel(page, "agents");
  await expect(tokenUsedToday(page)).toBeVisible();
  await shoot(page, "access-tokens", { folder: "authors", area: "card" });
  await closePanel(page);

  await sectionLink(page, "library").click();
  await expect(page.getByRole("heading", { name: messages.sources.newFromAgent })).toBeVisible();
  await shoot(page, "sources-new", { folder: "authors", area: "screen" });
  await page.getByRole("button", { name: /^Hokusai/ }).click();
  await expect(page.getByText(messages.preview.writtenByAgent(new Date()))).toBeVisible();
  await shoot(page, "preview-agent", { folder: "authors", area: "card" });
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();

  await expect(page.getByRole("heading", { name: messages.sources.newFromAgent })).toHaveCount(0);
  await openSource(page, "Hokusai");
  await expect(page.getByText(messages.source.addedByAgent(new Date()))).toBeVisible();
  await shoot(page, "source-agent", { folder: "authors", area: "card" });
});

test("statistics after a few weeks", async ({ page }) => {
  await previewAs(page, SAMPLE.url, sample);
  await page.goto("/");
  expect(await signIn(page, "E2E_STATISTICS")).toBeNull();
  await page.reload();
  await openCommonFeed(page, SAMPLE);
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(
    page.getByRole("button", { name: messages.lessons.start, exact: true }),
  ).toBeVisible();
  await previewAs(page, SCIENCE.url, science);
  await openCommonFeed(page, SCIENCE);
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(librarySource(page, SCIENCE.title)).toBeVisible();

  const admin = createClient("http://localhost:3001", {
    awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
  });
  const feedId = async ({ url }: ServedFeed) => {
    const { data } = await admin.from("feeds").select("id").eq("url", url).single();
    return (data as { id: string }).id;
  };
  await saveEvents(
    page,
    await weeksOfLearning(
      { feedId: await feedId(sample), feed: SAMPLE },
      { feedId: await feedId(science), feed: SCIENCE },
    ),
  );
  await page.reload();
  await sectionLink(page, "progress").click();
  const progress = homeSection(page, "progress");
  const counts = messages.statistics.rememberedOf(123, 456).split(".")[0];
  await expect(progress.getByText(new RegExp(counts.replace(/123|456/g, "[\\d,]+")))).toBeVisible();
  await shoot(page, "statistics", { folder: "learning", area: "card", section: progress });
  await shoot(page, "statistics-sources", {
    folder: "learning",
    area: "card",
    section: homeSection(page, "library"),
  });
});

/** Adds a feed as the user's first source, picked as a file, and resolves to the source's ID. */
async function addFromFile(page: Page, feed: object): Promise<string> {
  await openAdd(page);
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: messages.addSource.chooseFile, exact: true }).click();
  await (await chooser).setFiles({
    name: "learn.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(feed)),
  });
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(startLearning(page)).toBeVisible();
  return page.evaluate(async () => {
    const url = "/src/lib/backend.ts"; // a URL on the dev server, loaded in the page
    const { backend } = (await import(url)) as typeof import("../../src/lib/backend");
    const { data, error } = await backend().from("subscriptions").select("feed_id").single();
    if (error) throw new Error(error.message);
    return (data as { feed_id: string }).feed_id;
  });
}

/** The seeded reviews come first; unstarted cards can be waiting as well. */
const dueCards = (page: Page, count: number) =>
  homeSection(page, "today").getByText(
    new RegExp(`^${messages.home.whatTheyAre(count, 0, 0)}(?:$|[ ,])`),
  );

test("words on flip cards, typed and in Search", async ({ page }) => {
  const w = messages.word;
  const fromEnglish = w.direction("understand", { language: "en", translationLanguage: "de" });
  await page.goto("/");
  expect(await signIn(page, "E2E_WORDS")).toBeNull();
  await page.reload();
  const feedId = await addFromFile(page, VOCABULARY);
  await saveEvents(page, await wordReviews(feedId, READ_AND_TYPED));
  await page.reload();
  await expect(dueCards(page, 3)).toBeVisible({ timeout: 15_000 });
  await startLearning(page).click();

  const front = page.getByRole("heading", { level: 1 });
  const show = page.getByRole("button", { name: messages.session.showAnswer });
  const field = page.getByRole("textbox", { name: w.typeIt("en") });
  const next = page.getByRole("button", { name: w.continue, exact: true });
  const left = new Set(["thorough", "Brettspiel", "Fehler"]);
  for (let step = 0; step < 20 && left.size > 0; step++) {
    await expect(show.or(field)).toBeFocused();
    const asked = (await front.textContent()) ?? "";
    if (await show.isVisible()) {
      const shown = asked === "thorough" && (await page.getByText(fromEnglish).isVisible());
      await page.keyboard.press("Space");
      await expect(ratingButton(page, 3)).toBeFocused();
      if (shown && left.delete(asked)) {
        await shoot(page, "word-flip", { folder: "content", area: "screen" });
      }
      await page.keyboard.press("3");
    } else {
      left.delete(asked);
      if (asked === "Brettspiel") {
        await shoot(page, "word-type", { folder: "content", area: "screen" });
        await field.fill("game board");
        await field.press("Enter");
        await expect(page.getByText(w.notQuite)).toBeVisible();
        await shoot(page, "word-wrong", { folder: "content", area: "screen" });
      } else {
        await field.fill("fault");
        await field.press("Enter");
        await expect(page.getByText(w.alsoRight({ word: "fault", startsWith: "m" }))).toBeVisible();
        await shoot(page, "word-other", { folder: "content", area: "screen" });
        await field.fill("mistake");
        await field.press("Enter");
        await expect(page.getByText(w.right, { exact: true })).toBeVisible();
      }
      await next.click();
    }
    // The next card, or the end of the session, replaces this one.
    await expect(next).toBeHidden();
    await expect(ratingButton(page, 3)).toBeHidden();
  }
  expect([...left], "every word shown").toEqual([]);

  await page.getByRole("button", { name: messages.session.endSession }).click();
  await searchField(page).click();
  await searchField(page).fill("thorough");
  await searchResult(page, "thorough").click();
  await expect(
    page
      .getByRole("article")
      .getByText(messages.search.status.direction(fromEnglish, nextReviewPrefix), { exact: false }),
  ).toBeVisible();
  await shoot(page, "word-search", { folder: "content", area: "screen" });
});

/** An access token for a repository of the signed-in user. */
function repositoryToken(page: Page) {
  return page.evaluate(async () => {
    const url = "/src/lib/backend.ts"; // a URL on the dev server, loaded in the page
    const { backend } = (await import(url)) as typeof import("../../src/lib/backend");
    const { data, error } = await backend().rpc("create_access_token", {
      p_name: "English vocabulary",
      p_days: 365,
    });
    if (error) throw new Error(error.message);
    return data as string;
  });
}

test("words heard and said, uploaded by a repository", async ({ context, page }) => {
  const w = messages.word;
  await context.grantPermissions(["microphone"]);
  await replaceSpeechRecognition(page);
  await page.goto("/");
  expect(await signIn(page, "E2E_REPOSITORY")).toBeNull();
  const token = await repositoryToken(page);
  const feedId = await uploadWithSounds(token);
  await saveEvents(page, await wordReviews(feedId, HEARD_AND_SAID));
  await page.reload();
  await expect(dueCards(page, 2)).toBeVisible({
    timeout: 15_000,
  });
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const url = "/src/lib/db.ts"; // a URL on the dev server, loaded in the page
        const { deviceDb } = (await import(url)) as typeof import("../../src/lib/db");
        return deviceDb().media.count();
      }),
    )
    .toBe(VOCABULARY.items.length);

  await openSource(page, "English vocabulary");
  await expect(page.getByText(messages.source.uploaded(new Date()))).toBeVisible();
  await expect(missingMedia(page)).toHaveCount(0);
  const items = messages.sourceItems;
  const panel = page.getByRole("dialog");
  await expect(panel.getByRole("heading", { name: items.title, exact: true })).toBeVisible();
  await shoot(page, "source-repository", { folder: "authors", area: "card" });
  await panel.getByRole("heading", { name: items.title, exact: true }).evaluate((heading) => {
    heading.closest("section")?.scrollIntoView({ block: "start" });
  });
  await shoot(page, "browse-source-items", { folder: "sources", area: "card" });
  await panel.getByRole("button", { name: /^thorough gründlich\b/ }).click();
  await expect(panel.getByRole("heading", { name: "thorough", exact: true })).toBeFocused();
  await expect(panel.getByRole("button", { name: /^Play/ })).toBeVisible();
  await shoot(page, "browse-source-item", { folder: "sources", area: "card" });

  // "Start over with a source": the question, with what is lost.
  await panel.getByRole("button", { name: messages.nav.back, exact: true }).click();
  await panel.getByRole("button", { name: messages.startOver.action, exact: true }).click();
  const question = page.getByRole("alertdialog");
  await expect(question).toBeVisible();
  await shoot(page, "start-over", { folder: "sources", area: "screen" });
  await question.getByRole("button", { name: messages.dialog.cancel }).click();

  // "Mark many items at once": some words selected, with what can be done.
  await panel.getByRole("button", { name: selectName(0), exact: true }).click();
  const boxes = panel.getByRole("checkbox");
  await boxes.nth(0).click();
  await boxes.nth(2).click();
  await expect(panel.getByText(messages.selectItems.selected(2))).toBeVisible();
  await shoot(page, "select-items", { folder: "sources", area: "card" });

  await closePanel(page);
  await startLearning(page).click();
  const show = page.getByRole("button", { name: messages.session.showAnswer });
  const cantListen = page.getByRole("button", { name: w.cantListen });
  const speak = page.getByRole("button", { name: w.speak, exact: true });
  const good = ratingButton(page, 3);
  const left = new Set(["listen", "speak"]);
  for (let step = 0; step < 20 && left.size > 0; step++) {
    await expect(show.or(speak)).toBeVisible();
    if (await speak.isVisible()) {
      left.delete("speak");
      await shoot(page, "word-speak", { folder: "content", area: "screen" });
      await speak.click();
      await expect(page.getByText(w.listening)).toBeVisible();
      await say(page, "bored game");
      await expect(page.getByText(w.heardOnce("bored game"))).toBeVisible();
      await shoot(page, "word-misheard", { folder: "content", area: "screen" });
      // The card ignores the first half second after listening (VOC-21).
      const next = page.getByRole("button", { name: w.continue, exact: true });
      await expect(async () => {
        await page.getByRole("button", { name: w.dontKnow }).click({ timeout: 500 });
        await expect(next).toBeVisible({ timeout: 500 });
      }).toPass();
      await next.click();
      await expect(page.getByText(w.sayIt("en"))).toBeHidden();
      continue;
    }
    const listens = await cantListen.isVisible();
    if (listens) await shoot(page, "word-listen", { folder: "content", area: "screen" });
    await show.click();
    await expect(good).toBeVisible();
    if (listens) {
      left.delete("listen");
      await shoot(page, "word-play", { folder: "content", area: "screen" });
    }
    await good.click();
    await expect(good).toBeHidden();
  }
  expect([...left], "every way shown").toEqual([]);
});

test("pictures with a word and in a lesson", async ({ page }) => {
  await page.goto("/");
  expect(await signIn(page, "E2E_SOUNDS")).toBeNull();
  const feedId = await uploadWithPictures(await repositoryToken(page));
  await saveEvents(page, await wordReviews(feedId, SHOWN));
  await page.reload();
  await expect(dueCards(page, 1)).toBeVisible({
    timeout: 15_000,
  });

  const picture = page.locator("img");
  await openSource(page, "Hokusai's prints");
  await expect(missingMedia(page)).toHaveCount(0);
  await page.getByRole("button", { name: messages.lessons.start, exact: true }).click();
  await expect(picture).toBeVisible();
  await shoot(page, "lesson-picture", { folder: "content", area: "screen" });
  await page.getByRole("button", { name: messages.lesson.leave }).click();
  await page.getByRole("button", { name: messages.lesson.leaveDialog.leave, exact: true }).click();

  await closePanel(page);
  await startLearning(page).click();
  await expect(page.getByRole("heading", { level: 1, name: "Brettspiel" })).toBeVisible();
  await expect(picture).toBeVisible();
  await shoot(page, "word-picture", { folder: "content", area: "screen" });
});

test("a command, a concept, lists, a comparison and a diagram in their exercises", async ({
  page,
}) => {
  const [n, e] = [messages.note, messages.exercise];
  const content = { folder: "content", area: "screen" } as const;
  await page.goto("/");
  expect(await signIn(page, "E2E_NOTES")).toBeNull();
  await page.reload();
  const feedId = await addFromFile(page, NOTES);
  await saveEvents(page, await noteReviews(feedId));
  await page.reload();
  await expect(dueCards(page, 6)).toBeVisible({
    timeout: 15_000,
  });
  await startLearning(page).click();

  const title = page.getByRole("heading", { level: 1 });
  const field = page.getByRole("textbox");
  const button = (name: string | RegExp) => page.getByRole("button", { name, exact: true });
  const next = button(messages.word.continue);

  /** Matches each text of the card to what it belongs to. */
  async function match(pairs: readonly (readonly [text: string, right: string])[]) {
    while (!(await next.isVisible())) {
      const position = new RegExp(`^${e.question(1, 2).replace(/\d/g, "\\d+")}$`);
      const shown = (await page.getByText(position).textContent()) ?? "";
      for (const [text, right] of pairs) {
        if (!(await page.getByText(text, { exact: true }).isVisible())) continue;
        await button(right).click();
        break;
      }
      await expect(page.getByText(shown, { exact: true })).toBeHidden();
    }
  }

  const cards: Record<string, () => Promise<void>> = {
    [COMMAND.task]: async () => {
      await field.fill("git reset HEAD~1");
      await shoot(page, "command-type", content);
      await field.press("Enter");
      await expect(page.getByText(n.sameOrNot)).toBeVisible();
      await shoot(page, "command-differs", content);
      await button(new RegExp(`^${messages.session.ratings[1]}`)).click();
    },
    [n.nameTheConcept]: async () => {
      await shoot(page, "concept-name", content);
      await field.fill(CONCEPT.term);
      await field.press("Enter");
      await expect(page.getByText(messages.word.right, { exact: true })).toBeVisible();
      await next.click();
    },
    [STEPS.title]: async () => {
      const [first, second, third, last] = STEPS.entries.map(({ text }) => text);
      for (const text of [first, second, last]) await button(text ?? "").click();
      await expect(page.getByText(e.notYet)).toBeVisible();
      await shoot(page, "list-order", content);
      for (const text of [third, last]) await button(text ?? "").click();
      await expect(page.getByText(e.mistakes(1)).first()).toBeVisible();
      await shoot(page, "list-result", content);
      await next.click();
    },
    [RISKS.title]: async () => {
      await shoot(page, "list-match", content);
      await match(RISKS.entries.map(({ text, detail }) => [detail, text]));
      await next.click();
    },
    [COMPARISON.title]: async () => {
      await shoot(page, "comparison", content);
      await match(COMPARISON.statements.map(({ text, side }) => [text, side]));
      await next.click();
    },
    [DIAGRAM.title]: async () => {
      // The question names the marked place by its number among the hidden labels (DIA-12).
      const asked = async () => {
        const id = (await page.getByRole("group").getAttribute("aria-labelledby")) ?? "";
        const question = (await page.locator(`[id="${id}"]`).textContent()) ?? "";
        return DIAGRAM.hide[Number(/place (\d)/.exec(question)?.[1]) - 1] ?? "";
      };
      await shoot(page, "diagram-fill", content);
      const first = await asked();
      await button(DIAGRAM.hide.find((label) => label !== first) ?? "").click();
      await expect(page.getByText(e.notQuite(first)).first()).toBeVisible();
      await next.click();
      for (const left of [2, 1]) {
        await expect(page.getByRole("group").getByRole("button")).toHaveCount(left);
        await button(await asked()).click();
      }
      await expect(page.getByText(e.mistakes(1)).first()).toBeVisible();
      await shoot(page, "diagram-result", content);
      await next.click();
    },
  };
  const left = new Set(Object.keys(cards));
  while (left.size > 0) {
    await expect(next.or(button(new RegExp(`^${messages.session.ratings[1]}`)))).toHaveCount(0);
    const shown = (await title.textContent()) ?? "";
    expect(left.delete(shown), `"${shown}" comes once`).toBe(true);
    await cards[shown]?.();
  }
});

test("quotes with a question and a clip", async ({ page }) => {
  const q = messages.quote;
  await page.goto("/");
  expect(await signIn(page, "E2E_QUOTES")).toBeNull();
  // Stands in for the clip; nobody hears it in an image.
  const clip = new Uint8Array(Buffer.from("ID3 recall"));
  const feed = quotesFeed(clip);
  const feedId = await uploadSource(await repositoryToken(page), feed, [clip]);
  await saveEvents(page, await quoteFeedback(feedId, feed));
  await page.reload();
  await openSource(page, feed.source.title);
  await expect(missingMedia(page)).toHaveCount(0);
  await closePanel(page);

  const content = { folder: "content", area: "screen" } as const;
  const button = (name: string) => page.getByRole("button", { name, exact: true });
  const quote = page.locator("blockquote");
  const field = page.getByRole("textbox", { name: q.whatIsMissing });
  const cards: Record<string, () => Promise<void>> = {
    "Our life is": async () => {
      await shoot(page, "quote-book", content);
      await button(WALDEN.work.title).click();
    },
    "As the art": async () => {
      await shoot(page, "quote-gap", content);
      await field.fill(WISE.phrase);
      await field.press("Enter");
      await expect(page.locator("mark")).toBeVisible();
      await shoot(page, "quote-marked", content);
    },
    "You don't": async () => {
      await field.fill(RECALL.phrase);
      await field.press("Enter");
      await expect(button(q.playClip)).toBeVisible();
      await shoot(page, "quote-clip", content);
    },
  };
  await startLearning(page).click();
  const left = new Set(Object.keys(cards));
  while (left.size > 0) {
    await expect(quote).toBeVisible();
    const text = (await quote.textContent()) ?? "";
    const start = [...left].find((words) => text.startsWith(words)) ?? "";
    expect(left.delete(start), `"${text}" comes once`).toBe(true);
    await cards[start]?.();
    await button(messages.session.feedback.fine).click();
    await expect(quote.filter({ hasText: start })).toHaveCount(0);
  }
});

test("a new device, the status line, the progress file and what can't be saved", async ({
  context,
  page,
}) => {
  // The first start waits for the account's history (SYNC-9): it is held back
  // here until the shot is taken.
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await context.route(
    (url) => url.pathname.endsWith("/learning_events"),
    async (route) => {
      await held;
      await route.continue();
    },
  );
  // Learning science basics, whose new items start without a lesson.
  await previewAs(page, SCIENCE.url, science);
  await page.goto("/");
  expect(await signIn(page, "E2E_SYNC")).toBeNull();
  await page.reload();
  await expect(page.getByText(messages.firstLoad.loading)).toBeVisible();
  await shoot(page, "first-load", { folder: "learning", area: "screen" });
  release();
  await openCommonFeed(page, SCIENCE);
  await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
  await expect(startLearning(page)).toBeVisible({
    timeout: 15_000,
  });

  // Three answers that haven't reached the account: their upload is held
  // back, and then the device goes offline (SYNC-11).
  await context.route(
    (url) => url.pathname.endsWith("/save_learning_events"),
    () => new Promise(() => {}),
  );
  await startLearning(page).click();
  const show = page.getByRole("button", { name: messages.session.showAnswer });
  const fine = page.getByRole("button", { name: messages.session.feedback.fine });
  for (let answered = 0; answered < 3; answered++) {
    await expect(show.or(fine)).toBeVisible();
    if (await fine.isVisible()) {
      const quote = (await page.locator("blockquote").textContent()) ?? "";
      await page.keyboard.press("2");
      await expect(page.locator("blockquote").filter({ hasText: quote })).toHaveCount(0);
      continue;
    }
    await page.keyboard.press("Space");
    await expect(ratingButton(page, 3)).toBeFocused();
    await page.keyboard.press("3");
  }
  await expect(show.or(fine)).toBeVisible();
  await page.getByRole("button", { name: messages.session.endSession }).click();
  await openAccountMenu(page);
  await context.setOffline(true);
  await expect(page.getByText(messages.sync.offline(3))).toBeVisible();
  await shoot(page, "account-sync", { folder: "learning", area: "screen" });

  // "Download your progress": in the Settings panel.
  await accountPopover(page).getByRole("button", { name: messages.settings.title }).click();
  await page
    .getByRole("button", { name: messages.progress.download })
    .evaluate((button) => button.scrollIntoView({ block: "center" }));
  await shoot(page, "download-your-progress", { folder: "account", area: "card" });

  // "When something can't be saved": since the day before yesterday (SYNC-14).
  await page.evaluate(async () => {
    const url = "/src/lib/db.ts"; // a URL on the dev server, loaded in the page
    const { deviceDb } = (await import(url)) as typeof import("../../src/lib/db");
    const since = new Date(Date.now() - 2 * 24 * 60 * 60_000);
    await deviceDb().failures.put({ what: "saving", since });
  });
  await context.setOffline(false);
  await closePanel(page);
  await expect(
    page.getByText(messages.today.savingFails(new Date(Date.now() - 2 * 24 * 60 * 60_000), 3)),
  ).toBeVisible();
  await shoot(page, "today-not-saved", { folder: "learning", area: "screen" });

  // An answer the device can't store (DEV-15).
  await startLearning(page).click();
  await expect(show.or(fine)).toBeVisible();
  while (await fine.isVisible()) {
    const quote = (await page.locator("blockquote").textContent()) ?? "";
    await page.keyboard.press("2");
    await expect(page.locator("blockquote").filter({ hasText: quote })).toHaveCount(0);
    await expect(show.or(fine)).toBeVisible();
  }
  await page.keyboard.press("Space");
  const good = ratingButton(page, 3);
  await expect(good).toBeFocused();
  await page.evaluate(() => {
    IDBObjectStore.prototype.add = () => {
      throw new DOMException("The device is full", "QuotaExceededError");
    };
  });
  await page.keyboard.press("3");
  await expect(page.getByText(messages.session.unsaved)).toBeVisible();
  await shoot(page, "answer-not-saved", { folder: "learning", area: "screen" });
});

test("content updates, pausing and removing", async ({ page }) => {
  // "Keep your content up to date" and "Pause or remove a source": a feed this
  // test changes between versions, made due for a check as an hour after its
  // last fetch (UPD-2).
  const admin = createClient("http://localhost:3001", {
    awsCredentialsProvider: async () => ({ accessKeyId: "local", secretAccessKey: "local" }),
  });
  const SHOWN_URL = "https://example.com/security/learn.json";
  let body = "";
  const publish = async (concepts: ReadonlyArray<[string, string, string]>) => {
    const items = [];
    for (const [id, term, explanation] of concepts) {
      const item = { kind: "concept" as const, id, policy: "memorize", term, body: explanation };
      items.push({ ...item, revision: await revision(item) });
    }
    body = JSON.stringify({
      format: 1,
      source: {
        title: "Notes on security",
        language: "en",
        author: "Sam Example",
        homepage: "https://example.com/",
      },
      items,
    });
  };
  const server = createServer((_request, response) => response.end(body));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://localhost:${(server.address() as AddressInfo).port}/learn.json`;
  try {
    await publish([
      ["threat-model", "Threat model", "Who might attack what, and how."],
      ["least-privilege", "Least privilege", "Give each part only the access it needs."],
      ["defense-in-depth", "Defense in depth", "Several layers, so one failure isn't the end."],
    ]);
    await page.goto("/");
    expect(await signIn(page, "E2E_CONTENT")).toBeNull();
    await page.reload();
    await openAdd(page);
    await page.getByLabel(messages.addSource.feedAddress).fill(url);
    await page.getByRole("button", { name: messages.addSource.check }).click();
    await page.getByRole("button", { name: messages.preview.add, exact: true }).click();
    await startLearning(page).click();
    await expect(page.getByRole("button", { name: messages.session.showAnswer })).toBeFocused();
    await page.keyboard.press("Space");
    await expect(ratingButton(page, 3)).toBeFocused();
    await page.keyboard.press("3");
    await page.getByRole("button", { name: messages.session.endSession }).click();

    await publish([
      [
        "threat-model",
        "Threat model",
        "A list of the assets worth protecting, the people who might go after them, and the ways in they would try first.",
      ],
      ["least-privilege", "Least privilege", "Give each part only the access it really needs."],
      ["defense-in-depth", "Defense in depth", "Several layers, so one failure isn't the end."],
      ["zero-trust", "Zero trust", "No request is trusted because of where it comes from."],
    ]);
    const due = new Date(Date.now() - 2 * 3_600_000).toISOString();
    await admin.from("feeds").update({ fetched_at: due }).eq("url", url);
    // The first check ran when the source was added: let the next one run, as
    // a minute later (UPD-24).
    const { data: feed } = await admin.from("feeds").select("id").eq("url", url).single();
    const { data: owners } = await admin
      .from("subscriptions")
      .select("owner_id")
      .eq("feed_id", (feed as { id: string }).id);
    for (const { owner_id } of (owners ?? []) as Array<{ owner_id: string }>) {
      await admin.from("source_checks").delete().eq("owner_id", owner_id);
    }
    await page.reload();
    await expect(page.getByText(messages.today.updates(["Notes on security"]))).toBeVisible();
    await shoot(page, "today-updates", { folder: "sources", area: "screen" });

    await page.getByRole("button", { name: messages.today.review }).click();
    await expect(page.getByText(messages.updates.big(1))).toBeVisible();
    await shoot(page, "updates", { folder: "sources", area: "card" });
    await page.getByRole("button", { name: messages.updates.showChanges }).click();
    await page.getByRole("button", { name: /^Threat model/ }).click();
    await expect(page.getByText(messages.changes.before)).toBeVisible();
    await shoot(page, "changes", { folder: "sources", area: "card" });
    await page.getByRole("button", { name: messages.updates.update, exact: true }).click();
    await expect(page.getByText(messages.updates.allUpToDate)).toBeVisible();

    // The source as its author would publish it, at an address of its own.
    await admin.from("feeds").update({ url: SHOWN_URL }).eq("url", url);
    await page.reload();
    await openSource(page, "Notes on security");
    await expect(page.getByText(SHOWN_URL)).toBeVisible();
    await expect(
      page.getByRole("button", { name: messages.sourceLearning.learnFor("Notes on security") }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: messages.sourceItems.title, exact: true }),
    ).toBeVisible();
    await shoot(page, "source", { folder: "sources", area: "card" });
    await page.getByRole("button", { name: messages.source.pause }).click();
    await expect(page.getByRole("alertdialog")).toBeVisible();
    await shoot(page, "pause", { folder: "sources", area: "screen" });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await deleteFeeds([url, SHOWN_URL]);
  }
});
