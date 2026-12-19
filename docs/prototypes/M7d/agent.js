// The prototype bar's stand-in for the agent: what it wrote, and the tokens on Account.
(() => {
  const state = proto.get();
  const waitingChoices = [
    ["hokusai", "a course on Hokusai"],
    ["hokusai,git", "Hokusai and Git commands"],
    ["git", "Git commands"],
    ["", "nothing new"],
  ];
  const current = state.waiting.join(",");
  proto.select(
    "Your agent wrote:",
    waitingChoices.some(([value]) => value === current)
      ? waitingChoices
      : [[current, "what you left"], ...waitingChoices],
    current,
    (value) => ({
      waiting: value ? value.split(",").filter((id) => !state.added.includes(id)) : [],
      laterNew: false,
    }),
  );
  if (state.added.includes("hokusai")) {
    proto.select(
      "Your agent changed Hokusai:",
      [
        ["no", "no"],
        ["yes", "a new lesson and an item fixed"],
      ],
      state.update === "waiting" ? "yes" : "no",
      (value) => ({ update: value === "yes" ? "waiting" : null }),
    );
  }
})();
