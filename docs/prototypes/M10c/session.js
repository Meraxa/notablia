// A card whose answer the device can't store (DEV-15): it stays, and nothing counts.
let full = true;
window.proto.control(
  "Device:",
  [
    ["full", "full"],
    ["free", "has space"],
  ],
  "full",
  (value) => {
    full = value === "full";
  },
);
for (const button of document.querySelectorAll(".ratings button")) {
  button.addEventListener("click", () => {
    document.getElementById("failed").hidden = !full;
    document.getElementById("next").hidden = full;
    document.getElementById("left").textContent = full ? "20 left" : "19 left";
  });
}
