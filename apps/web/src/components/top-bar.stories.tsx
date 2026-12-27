import { AccountMenu } from "./account-menu";
import { BAR_SECTIONS, type BarSection, TopBar } from "./top-bar";
import { Input } from "./ui/input";

export default { title: "Components / Top bar" };

const noop = () => {};

function Story({
  sections = BAR_SECTIONS,
  current = "today",
}: {
  sections?: readonly BarSection[];
  current?: BarSection;
}) {
  return (
    <TopBar
      sections={sections}
      current={current}
      onGoTo={noop}
      search={<Input type="search" aria-label="Search everything you learn" />}
      onAdd={noop}
      account={
        <AccountMenu
          email="you@gmail.com"
          unsavedReviews={0}
          sync={{ kind: "saved" }}
          onSaveProgress={() => Promise.resolve(true)}
          onSignOut={noop}
          onInstall={null}
          onSettings={noop}
          onAgents={noop}
        />
      }
    />
  );
}

export const Default = () => <Story />;

/** Scrolled to the library. */
export const OnLibrary = () => <Story current="library" />;

/** The first day: no sections yet (HOME-17). */
export const FirstDay = () => <Story sections={[]} />;
