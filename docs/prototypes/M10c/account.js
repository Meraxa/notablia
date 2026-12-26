// The Account screen: the line on saving (SYNC-11) and the progress file (PROG-1 to PROG-5).
const LINES = {
  saved: "All your progress is saved to your account.",
  offline: "You're offline. 12 reviews will be saved to your account when you're back online.",
  failed:
    "12 reviews couldn't be saved to your account yet. notablia tries again in a few minutes.",
  aside: "2 reviews can't be saved to your account. They count only on this device.",
};
function showLine(state) {
  document.getElementById("saved").textContent = LINES[state];
}
window.proto.control(
  "Saving:",
  [
    ["saved", "all saved"],
    ["offline", "offline"],
    ["failed", "failed"],
    ["aside", "2 can't be read"],
  ],
  "saved",
  showLine,
);
showLine("saved");

let fails = false;
window.proto.control(
  "File:",
  [
    ["works", "works"],
    ["fails", "fails"],
  ],
  "works",
  (value) => {
    fails = value === "fails";
  },
);

const FEED = "6f1c2a90-3d4e-4b7a-9c58-1e2f3a4b5c6d";
function sample(now) {
  const event = (id, skill, rating, secondsAgo) => {
    const answered = new Date(now.getTime() - secondsAgo * 1000);
    return {
      id,
      kind: "review",
      skill_id: `${FEED}/${skill}`,
      revision: `sha256:${"a1".repeat(32)}`,
      rating,
      feedback: null,
      shown_at: new Date(answered.getTime() - 8000).toISOString(),
      answered_at: answered.toISOString(),
      utc_offset: -now.getTimezoneOffset(),
    };
  };
  return {
    format: 1,
    madeAt: now.toISOString(),
    sources: [{ id: FEED, title: "English vocabulary", url: null }],
    settings: { "new-per-day": 10 },
    events: [
      event("01942f00-0000-7000-8000-000000000001", "kitchen/board-game/understand", 3, 60),
      event("01942f00-0000-7000-8000-000000000002", "thorough/produce", 1, 30),
    ],
  };
}

const button = document.getElementById("download");
const failed = document.getElementById("failed");
button.addEventListener("click", () => {
  if (button.getAttribute("aria-disabled") === "true") return;
  failed.hidden = true;
  button.setAttribute("aria-disabled", "true");
  button.textContent = "Preparing your file…";
  setTimeout(() => {
    button.removeAttribute("aria-disabled");
    button.textContent = "Download your progress";
    if (fails) {
      failed.hidden = false;
      return;
    }
    const now = new Date();
    const day = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
      .map((part) => String(part).padStart(2, "0"))
      .join("-");
    const file = new Blob([`${JSON.stringify(sample(now), null, 2)}\n`], {
      type: "application/json",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = `notablia-progress-${day}.json`;
    link.click();
  }, 1200);
});
