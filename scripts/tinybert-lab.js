const lab = document.querySelector("#brain-dump-lab");
const form = lab.querySelector("form");
const status = lab.querySelector("#tinybert-status");
const results = lab.querySelector("#tinybert-results");
const begin = form.querySelector('[type="submit"]');
const cancel = form.querySelector("#cancel-tinybert");
let worker;

if (location.protocol === "file:") {
  status.textContent = "Open this page from a web server to run TinyBERT. The recorded example works here.";
} else if ("Worker" in window && "WebAssembly" in window) {
  form.querySelector("fieldset").disabled = false;
} else {
  status.textContent = "This browser cannot run TinyBERT. The recorded example works here.";
}

function setRunning(value) {
  begin.disabled = value;
  cancel.disabled = !value;
  results.setAttribute("aria-busy", String(value));
}

function stop(message) {
  worker?.terminate();
  worker = undefined;
  status.textContent = message;
  setRunning(false);
}

function receive({ data }) {
  if (data.error) {
    stop("The model could not run on this browser. Retry or open the recorded example.");
  } else if (data.status) {
    status.textContent = data.status;
  } else {
    const nodes = data.tasks.map(task => {
      const item = document.createElement("li");
      item.textContent = task.title;
      const detail = document.createElement("small");
      detail.textContent = `${task.urgency} · ${task.effort}`;
      item.append(detail);
      return item;
    });
    results.replaceChildren(...nodes);
    if (nodes.length) results.tabIndex = 0;
    const summary = data.tasks.length ? `Completed in ${data.milliseconds} ms in this browser.` : "TinyBERT did not identify a task.";
    status.textContent = data.truncated ? `${summary} The model read the first 254 tokens.` : summary;
    setRunning(false);
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const text = form.querySelector("textarea").value.trim();
  if (!text) return;
  results.replaceChildren();
  results.removeAttribute("tabindex");
  results.dataset.started = "";
  setRunning(true);
  status.textContent = worker ? "Starting inference…" : "Loading the local model and runtime…";
  try {
    if (!worker) {
      worker = new Worker(new URL("../scripts/tinybert-worker.mjs", location.href), { type: "module" });
      worker.onmessage = receive;
      worker.onerror = () => stop("The model could not start on this browser. Retry or open the recorded example.");
    }
    worker.postMessage(text);
  } catch {
    stop("The model could not start on this browser. Retry or open the recorded example.");
  }
});

form.querySelector("#brain-dump-sample").addEventListener("change", ({ target }) => {
  if (target.value) form.querySelector("textarea").value = target.value;
});

cancel.addEventListener("click", () => {
  stop("Cancelled.");
  delete results.dataset.started;
  begin.focus();
});
