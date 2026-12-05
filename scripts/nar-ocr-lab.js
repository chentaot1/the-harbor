const form = document.querySelector("#nar-lab");
const status = document.querySelector("#nar-status");
const result = document.querySelector("#nar-result");
const run = form.querySelector("[type=submit]");
const cancel = form.querySelector("#nar-cancel");
const model = form.elements.model;
const vocabulary = form.elements.vocabulary;
const crop = form.elements.crop;
const example = form.elements.example;
const image = form.querySelector(".nar-example");
let worker;
let revision = 0;

function busy(value) {
  run.disabled = value;
  cancel.disabled = !value;
  for (const input of [model, vocabulary, crop, example]) input.disabled = value;
  result.setAttribute("aria-busy", String(value));
}

function reset(message) {
  revision++;
  worker?.terminate();
  worker = null;
  status.textContent = message;
  busy(false);
  crop.disabled = example.checked;
}

if (isSecureContext && "OffscreenCanvas" in window && "Worker" in window && location.protocol !== "file:") {
  form.querySelector("fieldset").disabled = false;
} else {
  status.textContent = "Open this page over HTTPS or localhost in a browser with Worker and OffscreenCanvas support. The recorded comparisons work here.";
}

for (const input of [model, vocabulary]) input.addEventListener("change", () => {
  reset("Model selection updated.");
  result.textContent = "";
  result.removeAttribute("tabindex");
});

example.addEventListener("change", () => {
  image.hidden = !example.checked;
  crop.disabled = example.checked;
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  if (!model.files[0] || !vocabulary.files[0]) {
    status.textContent = "Select the pinned model and vocabulary first.";
    return;
  }
  if (!example.checked && !crop.files[0]) {
    status.textContent = "Choose a JPEG, PNG, or WebP crop, or use the example.";
    return;
  }
  if (!example.checked && (!["image/jpeg", "image/png", "image/webp"].includes(crop.files[0].type) || crop.files[0].size > 12_000_000)) {
    status.textContent = "Choose a JPEG, PNG, or WebP crop under 12 MB.";
    return;
  }
  const useExample = example.checked;
  const job = ++revision;
  const selected = crop.files[0];
  busy(true);
  result.textContent = "";
  result.removeAttribute("tabindex");
  result.dataset.started = "";
  status.textContent = "Preparing the crop…";
  try {
    const sample = useExample ? await fetch(image.src) : null;
    if (sample && !sample.ok) throw new Error("The example crop could not load.");
    const input = sample ? await sample.blob() : selected;
    if (job !== revision) return;
    if (!worker) {
      worker = new Worker("../scripts/nar-ocr-worker.mjs", { type: "module" });
      worker.onerror = () => reset("The OCR runtime could not start. Retry or view the recorded results.");
      worker.onmessage = ({ data }) => {
        if (data.error) {
          reset(data.error);
        } else if (data.status) {
          status.textContent = data.status;
        } else {
          result.textContent = data.text || "No text recognized.";
          result.tabIndex = 0;
          status.textContent = data.milliseconds + " ms · " + data.patches + " patches · preprocessing and inference";
          busy(false);
          crop.disabled = example.checked;
        }
      };
    }
    worker.postMessage({ crop: input, model: model.files[0], vocabulary: vocabulary.files[0] });
  } catch (error) {
    reset(error.message || "The crop could not load.");
  }
});

cancel.addEventListener("click", () => {
  reset("Recognition cancelled.");
  delete result.dataset.started;
  crop.disabled = example.checked;
  run.focus();
});
