import { Navigation } from "@/components/navigation";
import { Sources } from "./sources";

export default { title: "Screens / Sources" };

const noop = () => {};

/** Three sources in the order they were added (SRC-9). */
export const Default = () => (
  <Navigation current="sources" onSelect={noop}>
    <Sources
      sources={[
        { feedId: "f1", title: "How notablia works", itemCount: 15 },
        { feedId: "f2", title: "Security notes", itemCount: 48 },
        { feedId: "f3", title: "Book notes", itemCount: 212 },
      ]}
      onAddSample={noop}
      onAddSource={noop}
    />
  </Navigation>
);

/** No sources yet (SRC-10). */
export const Empty = () => (
  <Navigation current="sources" onSelect={noop}>
    <Sources sources={[]} onAddSample={noop} onAddSource={noop} />
  </Navigation>
);
