// The source screen of a list with sounds and pictures (MEDIA-14, MEDIA-15).
const HERE = "1,240 of 12,030 sounds and pictures are on this device.";
const FILES = {
  mobile: `${HERE} The rest follow over Wi-Fi.`,
  wifi: HERE,
  full: `${HERE} There's no room for the rest.`,
  all: "",
};
function showFiles(state) {
  const line = document.getElementById("files");
  line.textContent = FILES[state];
  line.hidden = FILES[state] === "";
}
window.proto.control(
  "Files:",
  [
    ["mobile", "on a mobile connection"],
    ["wifi", "downloading"],
    ["full", "device is full"],
    ["all", "all there"],
  ],
  "mobile",
  showFiles,
);
showFiles("mobile");

const auto = document.getElementById("auto");
function explain() {
  document.getElementById("auto-help").textContent = auto.checked
    ? "What your repository uploads counts from your next session. Your progress is kept."
    : "What your repository uploads waits until you accept it.";
}
auto.addEventListener("change", explain);
explain();
