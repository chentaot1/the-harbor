const lab = document.querySelector("#mafia-browser");
const start = lab.querySelector("[type=submit]");
const cancel = lab.querySelector("#mafia-stop");
const progress = lab.querySelector("#mafia-progress");
const status = document.querySelector("#mafia-live-status");
const result = document.querySelector("#mafia-live-results");
let worker;

if (location.protocol !== "file:" && "Worker" in window && "WebAssembly" in window) lab.querySelector("fieldset").disabled = false;
else status.textContent = "Serve this page over HTTP or HTTPS to run the local Python engine. Recorded outcomes are below.";

function busy(value) {
  start.disabled = value;
  cancel.disabled = !value;
  progress.hidden = !value;
  result.setAttribute("aria-busy", String(value));
}
function stop(message) {
  worker?.terminate();
  worker = null;
  status.textContent = message;
  busy(false);
}
function display({ data }) {
  if (data.error) {
    stop("The production engine could not run in this browser. The recorded explorer is available below.");
    return;
  }
  if (data.status) {
    status.textContent = data.status;
    return;
  }
  if (data.progress) {
    progress.value = data.progress;
    if (data.progress === 1 || data.progress % 5 === 0) {
      status.textContent = data.progress + " of " + data.total + " simulated games.";
    }
    return;
  }
  const list = document.createElement("ul");
  list.className = "metric-bars";
  for (const [label, count] of Object.entries(data.outcomes)) {
    const item = document.createElement("li");
    const title = document.createElement("span");
    title.textContent = label;
    const track = document.createElement("span");
    track.className = "metric-track";
    track.setAttribute("aria-hidden", "true");
    const bar = document.createElement("i");
    bar.style.setProperty("--bar-width", (100 * count / data.trials) + "%");
    track.append(bar);
    const value = document.createElement("strong");
    value.textContent = count + " / " + data.trials;
    item.append(title, track, value);
    list.append(item);
  }
  const roster = document.createElement("p");
  roster.textContent = "First lobby: " + data.first.roles.join(", ") + ".";
  const winners = document.createElement("p");
  const flags = Object.keys(data.first.wins).filter(role => data.first.wins[role]);
  winners.textContent = "First game result: " + (flags.length ? flags.join(", ") : "no win flag") + ".";
  result.replaceChildren(list, roster, winners);
  result.tabIndex = 0;
  const unit = data.trials === 1 ? "game" : "games";
  status.textContent = data.trials + " " + unit + " · " + data.players + " players · seed " + data.seed +
    " · " + data.meanDays.toFixed(1) + " average model days";
  busy(false);
}
lab.addEventListener("submit", event => {
  event.preventDefault();
  const players = Number(lab.elements.players.value);
  const trials = lab.elements.trials.valueAsNumber;
  const seed = lab.elements.seed.valueAsNumber;
  progress.max = trials;
  progress.value = 0;
  result.replaceChildren();
  result.removeAttribute("tabindex");
  result.dataset.started = "";
  busy(true);
  status.textContent = "Starting the simulator…";
  try {
    if (!worker) {
      worker = new Worker("../scripts/mafia-worker.mjs", { type: "module" });
      worker.onmessage = display;
      worker.onerror = () => stop("The browser could not start Python. The recorded explorer is available below.");
    }
    worker.postMessage({ players, trials, seed });
  } catch {
    stop("The browser could not start Python. The recorded explorer is available below.");
  }
});
cancel.addEventListener("click", () => {
  stop("Simulation cancelled.");
  delete result.dataset.started;
  start.focus();
});
