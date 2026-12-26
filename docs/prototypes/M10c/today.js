// Today, when the account couldn't be reached for more than a day (SYNC-14).
const NOTICES = {
  progress:
    "Your progress hasn't been saved to your account since 24 December. 42 reviews are only on this device. notablia keeps trying while it's open.",
  sources:
    "Your sources haven't been updated since 24 December. notablia keeps trying while it's open.",
  none: "",
};
function showNotice(state) {
  const notice = document.getElementById("notice");
  notice.textContent = NOTICES[state];
  notice.hidden = state === "none";
}
window.proto.control(
  "Failing for a day:",
  [
    ["progress", "saving progress"],
    ["sources", "updating sources"],
    ["none", "nothing"],
  ],
  "progress",
  showNotice,
);
showNotice("progress");
