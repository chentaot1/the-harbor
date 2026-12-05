const form = document.querySelector("#interests");
const suggestion = document.querySelector(".suggestion");
const status = document.querySelector("#course-status");
const selected = new URLSearchParams(location.search).get("interest");
const initialOption = [...form.elements.interest].find(option => option.value === selected);
if (initialOption) initialOption.checked = true;

let pointerChoice;
form.addEventListener("pointerdown", event => {
  pointerChoice = event.target.closest("label")?.querySelector("input[name=interest]");
});
form.addEventListener("pointercancel", () => { pointerChoice = undefined; });
form.addEventListener("keydown", () => { pointerChoice = undefined; });

function showRecommendation(announce = false, animatePortrait = false) {
  const choice = form.elements.interest.value;
  const card = document.getElementById("course-" + choice);
  suggestion.replaceChildren(card.content.cloneNode(true));
  if (animatePortrait) {
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
    suggestion.querySelector(".course-portrait .vessel-illustration").animate?.(
      { opacity: [reducedMotion ? .93 : .68, 1] },
      { duration: reducedMotion ? 70 : 150, easing: "cubic-bezier(.23, 1, .32, 1)" },
    );
  }
  if (announce) status.textContent = "Suggested project: " + suggestion.querySelector("h2").textContent;
}

form.addEventListener("change", event => {
  showRecommendation(true, event.target === pointerChoice);
  pointerChoice = undefined;
});
addEventListener("pageshow", () => showRecommendation());
if (initialOption) showRecommendation();
form.querySelector('fieldset').disabled = false;
