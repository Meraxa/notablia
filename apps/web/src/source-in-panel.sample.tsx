import { fireEvent, render, screen, within } from "@testing-library/react";
import { deviceDb, type ItemRow, SOURCE_DEFAULTS } from "./lib/db";
import { BROWSE_FIXTURE, wordRow } from "./lib/source-items.sample";
import { messages } from "./messages/en";
import { SignedInApp } from "./signed-in-app";

/** The name of the button that opens **Select items**, with how many are selected (SRC-43). */
export const selectName = (selected: number) =>
  [messages.selectItems.title, selected > 0 && messages.sourceItems.selectCount(selected)]
    .filter(Boolean)
    .join(" ");

/** The sample source's first words, for tests of its panel. */
export const words = (count: number) => Array.from({ length: count }, (_, i) => wordRow(i));

/** Opens the panel of the sample source from its card in **Library**. */
export async function openFromLibrary() {
  const { title } = BROWSE_FIXTURE;
  const library = await screen.findByRole("region", { name: messages.home.sections.library });
  fireEvent.click(within(library).getByRole("button", { name: new RegExp(title) }));
  return await screen.findByRole("dialog", { name: title });
}

/** Puts the sample source with these items on the device and opens its panel in the app. */
export async function openPanel(items: readonly ItemRow[]) {
  const db = deviceDb();
  await db.sources.put({
    ...BROWSE_FIXTURE,
    url: null,
    author: null,
    homepage: null,
    description: null,
    license: null,
    credits: null,
    itemCount: items.length,
    addedAt: new Date(),
    ...SOURCE_DEFAULTS,
    origin: "repository",
  });
  await db.items.bulkPut([...items]);
  render(
    <SignedInApp
      user={{ id: "u1", name: "You", email: "you@example.com" }}
      onSignOut={() => {}}
      onInstall={null}
    />,
  );
  return openFromLibrary();
}
