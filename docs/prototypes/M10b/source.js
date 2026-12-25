// The source screen of a list from a repository (UP-9, UP-11, MEDIA-14).
const SOUNDS = {
  mobile: "1,240 of 6,096 sounds are on this device. The rest follow over Wi-Fi.",
  wifi: "1,240 of 6,096 sounds are on this device.",
  all: "",
};
function showSounds(state) {
  const line = document.getElementById("sounds");
  line.textContent = SOUNDS[state];
  line.hidden = SOUNDS[state] === "";
}
window.proto.control(
  "Sounds:",
  [
    ["mobile", "on a mobile connection"],
    ["wifi", "downloading"],
    ["all", "all there"],
  ],
  "mobile",
  showSounds,
);
showSounds("mobile");

const auto = document.getElementById("auto");
function explain() {
  document.getElementById("auto-help").textContent = auto.checked
    ? "What your repository uploads counts from your next session. Your progress is kept."
    : "What your repository uploads waits until you accept it.";
}
auto.addEventListener("change", explain);
explain();
