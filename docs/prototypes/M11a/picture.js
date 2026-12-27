// A picture as the M11a screens show it (docs/architecture/media.md, MEDIA-10 and MEDIA-16).

/** Calls `apply` whenever the prototype's control says that pictures are there, or not yet. */
window.pictures = {
  there: true,
  control(apply) {
    window.proto.control(
      "Picture:",
      [
        ["yes", "on the device"],
        ["no", "not there yet"],
      ],
      "yes",
      (value) => {
        window.pictures.there = value === "yes";
        apply();
      },
    );
  },
  /**
   * The picture, or what stands in its place: its description in a concept or a
   * lesson, and nothing with a word, whose translation says the same (VOC-29).
   */
  show(name, alt = "", size = "") {
    if (window.pictures.there) {
      const image = document.createElement("img");
      image.src = `images/${name}.svg`;
      image.alt = alt;
      image.className = `picture ${size}`.trim();
      return [image];
    }
    if (!alt) return [];
    const text = document.createElement("p");
    text.className = "note small";
    text.textContent = alt;
    return [text];
  },
};
