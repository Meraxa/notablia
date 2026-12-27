import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { LabelLook } from "@/lib/diagram-words";
import { Diagram } from "./diagram";
import { FLOW, HANDSHAKE } from "./note-content.sample";

const listed = () => {
  const items = within(screen.getByRole("list")).getAllByRole("listitem");
  return items.map((item) => item.textContent);
};
const looks = (...entries: [string, LabelLook][]) => new Map(entries);

describe("DIA-6, DIA-12: a diagram in words", () => {
  it("lists the arrows in the feed's order", () => {
    render(<Diagram diagram={HANDSHAKE.content} />);
    expect(listed()).toEqual([
      "Client to Server: SYN",
      "Server to Client: SYN-ACK",
      "Client to Server: ACK",
    ]);
  });

  it("numbers the empty places, and never says what belongs there", () => {
    render(
      <Diagram
        diagram={FLOW.content}
        looks={looks(["CDN", "hidden"], ["Reverse proxy", "marked"], ["Database", "found"])}
      />,
    );
    expect(listed().slice(0, 3)).toEqual([
      "Browser to place 1: HTTPS",
      "place 1 to place 2: only what it doesn't have",
      "place 2 to App server 1",
    ]);
    expect(listed().at(-1)).toBe("App server 2 to Database");
    expect(document.body.textContent).not.toContain("CDN");
    expect(document.body.textContent).not.toContain("Reverse proxy");
  });

  it("says once which label went wrong", () => {
    render(<Diagram diagram={FLOW.content} looks={looks(["Reverse proxy", "missed"])} />);
    expect(listed().slice(1, 3)).toEqual([
      "CDN to Reverse proxy (Wrong): only what it doesn't have",
      "Reverse proxy to App server 1",
    ]);
  });
});
