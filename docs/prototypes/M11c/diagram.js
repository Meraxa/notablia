// Draws a diagram for the width of its card (docs/architecture/diagrams.md, DIA-1 to DIA-6).
// Texts are measured and broken into lines here, because SVG doesn't wrap them.

const SVG = "http://www.w3.org/2000/svg";
const LINE = 19;
const LANE = 14;
const BOX_GAP = 12;
const context = document.createElement("canvas").getContext("2d");

function shape(name, attributes, text) {
  const made = document.createElementNS(SVG, name);
  for (const [key, value] of Object.entries(attributes)) made.setAttribute(key, value);
  if (text !== undefined) made.textContent = text;
  return made;
}

/** DIA-5: the largest size in which no word of these box texts has to be broken. */
function sizeFor(texts, width) {
  const words = texts.flatMap((text) => text.split(" "));
  return (
    [15, 14, 13, 12].find((size) =>
      words.every((word) => linesOf(word, width, size).length === 1),
    ) ?? 12
  );
}

/** The lines of a text that is at most `width` wide. */
function linesOf(text, width, size) {
  context.font = `600 ${size}px ${getComputedStyle(document.body).fontFamily}`;
  const fits = (line) => context.measureText(line).width <= width;
  const lines = [];
  for (const word of text.split(" ")) {
    const last = lines.at(-1);
    if (last !== undefined && fits(`${last} ${word}`)) {
      lines[lines.length - 1] = `${last} ${word}`;
      continue;
    }
    let rest = word;
    while (!fits(rest) && rest.length > 1) {
      let end = rest.length - 1;
      while (end > 1 && !fits(`${rest.slice(0, end)}-`)) end--;
      lines.push(`${rest.slice(0, end)}-`);
      rest = rest.slice(end);
    }
    lines.push(rest);
  }
  return lines;
}

/** DIA-2: each box's row, one below the boxes that lead to it, and the arrows that go back. */
function rowsOf(boxes, arrows) {
  const back = new Set();
  const state = new Map();
  const visit = (box) => {
    state.set(box, "open");
    for (const arrow of arrows) {
      if (arrow.from !== box) continue;
      if (state.get(arrow.to) === "open") back.add(arrow);
      else if (!state.has(arrow.to)) visit(arrow.to);
    }
    state.set(box, "done");
  };
  const starts = boxes.filter((box) => arrows.every((arrow) => arrow.to !== box));
  for (const box of [...starts, ...boxes]) if (!state.has(box)) visit(box);
  const row = new Map(boxes.map((box) => [box, 0]));
  for (let round = 0; round < boxes.length; round++) {
    for (const arrow of arrows) {
      if (back.has(arrow)) continue;
      row.set(arrow.to, Math.max(row.get(arrow.to), row.get(arrow.from) + 1));
    }
  }
  const rows = [];
  for (const box of boxes) {
    rows[row.get(box)] ??= [];
    rows[row.get(box)].push(box);
  }
  return { rows, row, back };
}

/** Lines of text around a point, on a patch of the card's color when they stand on a line. */
function textAt(lines, x, middle, size, look, patch) {
  const group = shape("g", { class: look });
  if (patch) {
    const width = Math.max(...lines.map((line) => context.measureText(line).width)) + 8;
    const height = lines.length * LINE;
    group.append(
      shape("rect", { class: "patch", x: x - width / 2, y: middle - height / 2, width, height }),
    );
  }
  const text = shape("text", { "text-anchor": "middle", "font-size": size });
  for (const [index, line] of lines.entries()) {
    const y = middle + (index - (lines.length - 1) / 2) * LINE + size * 0.35;
    const marked = patch && look === "missed" && index === lines.length - 1;
    text.append(shape("tspan", { x, y }, marked ? `${line} ✗` : line));
  }
  group.append(text);
  return group;
}

/** DIA-11: marks a label that went wrong, not by its color alone. */
const missedMark = (x, y) => shape("text", { x, y, "text-anchor": "middle", "font-size": 14 }, "✗");

/** A hidden arrow text: a small field that doesn't tell how long it is. */
function blankAt(x, middle, look) {
  const group = shape("g", { class: look });
  group.append(
    shape("rect", { class: "blank", x: x - 24, y: middle - 11, width: 48, height: 22, rx: 6 }),
  );
  group.append(
    shape(
      "text",
      { x, y: middle + 5, "text-anchor": "middle", "font-size": 14 },
      look.includes("current") ? "?" : "",
    ),
  );
  return group;
}

const headMarker = () => {
  const defs = shape("defs", {});
  const marker = shape("marker", {
    id: "head",
    viewBox: "0 0 10 10",
    refX: 9,
    refY: 5,
    markerWidth: 7,
    markerHeight: 7,
    orient: "auto",
  });
  marker.append(shape("path", { d: "M0 0 10 5 0 10z", class: "head" }));
  defs.append(marker);
  return defs;
};

function drawFlow({ boxes, arrows }, width, lookOf) {
  const { rows, row, back } = rowsOf(boxes, arrows);
  const inLane = arrows.filter(
    (arrow) => back.has(arrow) || row.get(arrow.to) - row.get(arrow.from) > 1,
  );
  const inner = width - (inLane.length ? inLane.length * LANE + 6 : 0);
  const svg = shape("svg", { width, class: "diagram", "aria-hidden": "true" });
  svg.append(headMarker());

  // Widths first, then the heights of rows and of the gaps between them.
  const place = new Map();
  const heights = rows.map((names) => {
    const boxWidth = Math.min(210, (inner - (names.length - 1) * BOX_GAP) / names.length);
    const size = sizeFor(names, boxWidth - 12);
    let height = 0;
    for (const [index, name] of names.entries()) {
      const lines = linesOf(name, boxWidth - 12, size);
      const x = (inner / names.length) * (index + 0.5);
      place.set(name, { x, width: boxWidth, lines, size });
      height = Math.max(height, lines.length * LINE + 18);
    }
    return height;
  });
  const labelOf = new Map();
  for (const arrow of arrows) {
    if (arrow.text) labelOf.set(arrow, linesOf(arrow.text, Math.min(190, inner * 0.6), 13));
  }
  // What stands in the gap below each row; the first gap is the one above row 0.
  const gaps = Array.from({ length: rows.length + 1 }, () => []);
  for (const arrow of arrows) {
    if (inLane.includes(arrow)) {
      gaps[row.get(arrow.from) + 1].push({ arrow, end: "out" });
      gaps[row.get(arrow.to)].push({ arrow, end: "in" });
    } else gaps[row.get(arrow.to)].push({ arrow, end: "both" });
  }
  let y = 0;
  const lineAt = new Map();
  const tops = [];
  for (const [index, gap] of gaps.entries()) {
    const start = y;
    if (gap.length) y += 12;
    for (const entry of gap) {
      const lines = entry.end === "in" ? null : labelOf.get(entry.arrow);
      const height = lines ? lines.length * LINE + 4 : entry.end === "both" ? 0 : 10;
      lineAt.set(entry, y + height / 2);
      y += height;
    }
    if (gap.length) y = Math.max(y + 14, start + 34);
    if (index < rows.length) {
      tops.push(y);
      y += heights[index];
    }
  }
  svg.setAttribute("height", y + 2);
  svg.setAttribute("viewBox", `0 -1 ${width} ${y + 3}`);
  for (const [index, names] of rows.entries()) {
    for (const name of names)
      Object.assign(place.get(name), { top: tops[index], height: heights[index] });
  }

  // Arrows that share a box leave and arrive side by side, in the order of what they lead to.
  const port = (arrow, end) => {
    const own = end === "from" ? arrow.from : arrow.to;
    const other = (one) =>
      inLane.includes(one) ? width : place.get(end === "from" ? one.to : one.from).x;
    const all = arrows.filter((one) => one[end] === own).sort((a, b) => other(a) - other(b));
    const box = place.get(own);
    return box.x + box.width * 0.7 * ((all.indexOf(arrow) + 1) / (all.length + 1) - 0.5);
  };
  const labels = [];
  for (const gap of gaps) {
    for (const entry of gap) {
      const { arrow, end } = entry;
      if (end === "in") continue;
      const from = place.get(arrow.from);
      const to = place.get(arrow.to);
      const [x1, y1, x2, y2] = [
        port(arrow, "from"),
        from.top + from.height,
        port(arrow, "to"),
        to.top,
      ];
      let x;
      const at = lineAt.get(entry);
      if (end === "both") {
        svg.append(
          shape("path", {
            class: "arrow",
            d: `M${x1} ${y1} L${x2} ${y2 - 1}`,
            "marker-end": "url(#head)",
          }),
        );
        x = x1 + ((x2 - x1) * (at - y1)) / (y2 - y1);
      } else {
        const lane = inner + 6 + LANE * (inLane.indexOf(arrow) + 0.5);
        const turn = lineAt.get(
          gaps[row.get(arrow.to)].find((one) => one.arrow === arrow && one.end === "in"),
        );
        svg.append(
          shape("path", {
            class: "arrow",
            d: `M${x1} ${y1} V${at} H${lane} V${turn} H${x2} V${y2 - 1}`,
            "marker-end": "url(#head)",
          }),
        );
        x = (x1 + lane) / 2;
      }
      const lines = labelOf.get(arrow);
      if (!lines) continue;
      const look = lookOf(arrow.text);
      context.font = `600 13px ${getComputedStyle(document.body).fontFamily}`;
      const half = Math.max(...lines.map((line) => context.measureText(line).width)) / 2 + 5;
      x = Math.min(Math.max(x, half), inner - half);
      labels.push(
        look.includes("hidden") ? blankAt(x, at, look) : textAt(lines, x, at, 13, look, true),
      );
    }
  }
  for (const [name, box] of place) {
    const look = lookOf(name);
    const group = shape("g", { class: `box ${look}` });
    group.append(
      shape("rect", {
        x: box.x - box.width / 2 + 1,
        y: box.top,
        width: box.width - 2,
        height: box.height,
        rx: 8,
      }),
    );
    const lines = look.includes("hidden") ? [look.includes("current") ? "?" : ""] : box.lines;
    group.append(textAt(lines, box.x, box.top + box.height / 2, box.size, ""));
    if (look === "missed") group.append(missedMark(box.x + box.width / 2 - 10, box.top + 15));
    svg.append(group);
  }
  svg.append(...labels);
  return svg;
}

function drawSequence({ boxes, arrows }, width, lookOf) {
  const column = width / boxes.length;
  const size = sizeFor(boxes, column - 12);
  const heads = boxes.map((name) => linesOf(name, column - 12, size));
  const headHeight = Math.max(...heads.map((lines) => lines.length)) * LINE + 16;
  const svg = shape("svg", { width, class: "diagram", "aria-hidden": "true" });
  svg.append(headMarker());
  const parts = [];
  let y = headHeight + 10;
  for (const arrow of arrows) {
    const [a, b] = [boxes.indexOf(arrow.from), boxes.indexOf(arrow.to)].map(
      (at) => column * (at + 0.5),
    );
    const lines = linesOf(arrow.text, Math.max(Math.abs(a - b) - 16, 150), 13);
    const height = Math.max(lines.length * LINE, 22);
    const half = Math.max(...lines.map((line) => context.measureText(line).width)) / 2 + 5;
    const x = Math.min(Math.max((a + b) / 2, half), width - half);
    const look = lookOf(arrow.text);
    parts.push(
      look.includes("hidden")
        ? blankAt(x, y + height / 2, look)
        : textAt(lines, x, y + height / 2, 13, look, true),
    );
    y += height + 5;
    parts.push(
      shape("path", {
        class: "arrow",
        d: `M${a} ${y} H${b + (a < b ? -2 : 2)}`,
        "marker-end": "url(#head)",
      }),
    );
    y += 12;
  }
  for (const [index, name] of boxes.entries()) {
    const x = column * (index + 0.5);
    svg.append(shape("path", { class: "lifeline", d: `M${x} ${headHeight} V${y}` }));
    const look = lookOf(name);
    const group = shape("g", { class: `box ${look}` });
    group.append(
      shape("rect", {
        x: x - column / 2 + 4,
        y: 1,
        width: column - 8,
        height: headHeight - 2,
        rx: 8,
      }),
    );
    const lines = look.includes("hidden") ? [look.includes("current") ? "?" : ""] : heads[index];
    group.append(textAt(lines, x, headHeight / 2, size, ""));
    if (look === "missed") group.append(missedMark(x + column / 2 - 13, 15));
    svg.append(group);
  }
  svg.append(...parts);
  svg.setAttribute("height", y + 2);
  svg.setAttribute("viewBox", `0 0 ${width} ${y + 2}`);
  return svg;
}

/** The diagram in words, for screen readers (DIA-6, DIA-12). `nameOf` says what a label is called. */
function inWords(diagram, nameOf) {
  const list = document.createElement("ol");
  list.className = "visually-hidden";
  for (const { from, to, text } of diagram.arrows) {
    const entry = document.createElement("li");
    entry.textContent = `${nameOf(from)} to ${nameOf(to)}${text ? `: ${nameOf(text)}` : ""}`;
    list.append(entry);
  }
  return list;
}

/** The diagram as wide as `holder`. `lookOf` says how a label looks: "", "hidden", "hidden current", "found" or "missed". */
window.drawDiagram = (holder, diagram, lookOf = () => "", nameOf = (text) => text) => {
  const draw = diagram.type === "flow" ? drawFlow : drawSequence;
  // DIA-1: in a narrower place, the drawing scrolls sideways instead of getting unreadable.
  const width = Math.max(holder.clientWidth, 352);
  if (width > holder.clientWidth) holder.tabIndex = 0;
  holder.replaceChildren(draw(diagram, width, lookOf), inWords(diagram, nameOf));
};
