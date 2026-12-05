"use strict";

const byId = (id) => document.getElementById(id);
const tasks = Array.from(byId("home-tasks").querySelectorAll("li"), (row, index) => ({
  id: index + 1,
  title: row.firstElementChild.textContent,
}));
const exampleSteps = [
  "Write one sentence about the problem Anchor solves.",
  "Pick a screenshot of the next action and focus controls.",
  "Summarize one workflow improvement from the walkthrough.",
];

let nextId = tasks.length + 1;
let nextTaskId = 1;
let sessionTask = "";
const defaultFocusMinutes = 25;
let secondsLeft = defaultFocusMinutes * 60;
let runningUntil = 0;
let sessionStarted = false;

const nextTask = () => tasks.find((task) => task.id === nextTaskId);
const captainButton = byId("show-captain");
const captainPanel = byId("captain-panel");
const timerButton = byId("toggle-timer");
const homeTimerButton = byId("start-timer");

function setCaptainOpen(open) {
  captainPanel.hidden = !open;
  captainButton.setAttribute("aria-expanded", String(open));
}

function renderTasks(focusList = null) {
  const current = nextTask();
  byId("next-task").textContent = current.title;
  captainButton.hidden = current.id !== 1;
  if (captainButton.hidden) setCaptainOpen(false);

  for (const list of [byId("home-tasks"), byId("plan-tasks")]) {
    const rows = tasks.map((task) => {
      const row = document.createElement("li");
      const title = document.createElement("span");
      title.textContent = task.title;
      row.append(title);

      if (task.id === nextTaskId) {
        const status = document.createElement("span");
        status.className = "next-status";
        status.textContent = "Next";
        status.tabIndex = -1;
        status.setAttribute("aria-label", "Next action: " + task.title);
        row.append(status);
      } else {
        const makeNext = document.createElement("button");
        makeNext.className = "subtle-button";
        makeNext.type = "button";
        makeNext.textContent = "Make next";
        makeNext.setAttribute("aria-label", "Make " + task.title + " the next action");
        makeNext.addEventListener("click", () => {
          nextTaskId = task.id;
          renderTasks(list);
          renderTimer();
        });
        row.append(makeNext);
      }
      return row;
    });
    list.replaceChildren(...rows);
  }

  if (focusList) focusList.querySelector(".next-status").focus({ preventScroll: true });
}

function renderRoute(moveFocus = false) {
  const requested = window.location.hash.slice(1);
  const route = ["home", "plan", "focus"].includes(requested) ? requested : "home";
  const nextView = document.querySelector('[data-view="' + route + '"]');
  const changed = nextView.hidden;
  document.querySelectorAll("[data-view]").forEach((view) => {
    view.hidden = view.dataset.view !== route;
  });
  document.querySelectorAll(".app-nav a").forEach((link) => {
    if (link.dataset.route === route) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  if (route === "focus") renderTimer();
  if (moveFocus && changed) nextView.querySelector("h1").focus();
}

function goToFocus() {
  window.location.hash = "focus";
  renderRoute();
  timerButton.focus();
}

function renderTimer() {
  if (runningUntil) {
    secondsLeft = Math.max(0, Math.ceil((runningUntil - Date.now()) / 1000));
    if (!secondsLeft) {
      runningUntil = 0;
      sessionStarted = false;
      byId("focus-status").textContent = "Session complete.";
    }
  }
  const minutes = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const seconds = String(secondsLeft % 60).padStart(2, "0");
  setText(byId("timer-display"), minutes + ":" + seconds);
  setText(byId("focus-task"), sessionTask || nextTask().title);
  setText(timerButton, runningUntil ? "Pause focus" : sessionStarted ? "Resume focus" : "Start focus");
  setText(homeTimerButton, sessionStarted ? "Return to focus" : "Start 25 min focus");
  byId("end-timer").disabled = !sessionStarted;
  byId("captain-session-note").hidden = !sessionStarted;
  byId("captain-steps").querySelectorAll("button").forEach((button) => {
    button.disabled = sessionStarted;
  });
}

function setText(element, value) {
  if (element.textContent !== value) element.textContent = value;
}

function startSession(title, minutes) {
  sessionTask = title;
  secondsLeft = minutes * 60;
  runningUntil = Date.now() + secondsLeft * 1000;
  sessionStarted = true;
  byId("focus-status").textContent = "";
  goToFocus();
}

for (const step of exampleSteps) {
  const item = document.createElement("li");
  const start = document.createElement("button");
  start.className = "subtle-button";
  start.type = "button";
  start.textContent = "Start step";
  start.setAttribute("aria-label", "Start step: " + step);
  start.addEventListener("click", () => {
    startSession(step, 5);
  });
  item.append(step + " ", start);
  byId("captain-steps").append(item);
}

document.querySelectorAll("[data-view] h1").forEach((heading) => {
  heading.tabIndex = -1;
});
window.addEventListener("hashchange", () => renderRoute(true));
document.querySelector(".skip").addEventListener("click", (event) => {
  event.preventDefault();
  byId("app-content").focus();
});
captainButton.addEventListener("click", () => setCaptainOpen(captainPanel.hidden));
homeTimerButton.addEventListener("click", () => {
  if (sessionStarted) goToFocus();
  else startSession(nextTask().title, defaultFocusMinutes);
});

byId("capture-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = byId("task-input");
  const title = input.value.trim();
  if (!title) {
    input.setAttribute("aria-invalid", "true");
    input.focus();
    byId("capture-status").textContent = "Enter a task to add it.";
    return;
  }
  tasks.push({ id: nextId++, title });
  input.removeAttribute("aria-invalid");
  input.value = "";
  input.focus();
  byId("capture-status").textContent = "Added to today’s plan.";
  renderTasks();
});

byId("task-input").addEventListener("input", (event) => {
  if (event.target.hasAttribute("aria-invalid")) {
    event.target.removeAttribute("aria-invalid");
    byId("capture-status").textContent = "";
  }
});

timerButton.addEventListener("click", () => {
  if (!sessionStarted) {
    startSession(nextTask().title, defaultFocusMinutes);
    return;
  }
  if (runningUntil) {
    renderTimer();
    runningUntil = 0;
  } else {
    runningUntil = Date.now() + secondsLeft * 1000;
  }
  renderTimer();
});

byId("end-timer").addEventListener("click", () => {
  runningUntil = 0;
  sessionStarted = false;
  sessionTask = "";
  secondsLeft = defaultFocusMinutes * 60;
  byId("focus-status").textContent = "Session ended.";
  renderTimer();
  timerButton.focus();
});

renderTasks();
renderTimer();
renderRoute();
window.setInterval(() => {
  if (runningUntil) renderTimer();
}, 250);
