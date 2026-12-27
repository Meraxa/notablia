// A text step with a picture above the text (docs/architecture/courses.md, CRS-7).
function showStep() {
  const text = document.createElement("div");
  text.className = "content stack";
  for (const paragraph of [
    "Around 1831, Hokusai was past seventy and short of money when he began a series on Japan's highest mountain.",
    "In its best-known print, Mount Fuji is the smallest thing in the picture. The eye goes to the wave first, and finds the mountain in its hollow.",
  ]) {
    const made = document.createElement("p");
    made.textContent = paragraph;
    text.append(made);
  }
  document
    .getElementById("step")
    .replaceChildren(
      ...window.pictures.show(
        "great-wave",
        "A huge wave with claws of foam towers over a boat, with Mount Fuji small in the distance.",
        "large",
      ),
      text,
    );
}
window.pictures.control(showStep);
showStep();
