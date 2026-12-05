const lobby = document.querySelector("#roulette-lobby");
const groups = document.querySelectorAll("[data-recorded-group]");

lobby.disabled = false;
lobby.addEventListener("change", () => {
  for (const group of groups) {
    group.hidden = lobby.value !== "all" && group.dataset.recordedGroup !== lobby.value;
  }
});
