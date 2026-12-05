import * as ort from "../assets/onnxruntime-web/ort.wasm.min.mjs";
import { computeGrid, decodeIds, tensors } from "./nar-ocr-model.mjs";

// Upstream SHA256SUMS at 573f0729. These match prepare-offline-assets.ps1 in the Android project.
const expected = {
  model: "9922ea6e35e646c313dc0280d2fe177fc2e602f7a5dde4ab01a93b69deba127b",
  vocabulary: "9f1059427b54216c869dbf1244157f86bef74b1a0061c46a6001402c6f0c1dbf"
};
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL("../assets/onnxruntime-web/", import.meta.url).href;
let engine;

async function readVerified(file, digest) {
  const bytes = await file.arrayBuffer();
  const actual = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))]
    .map(value => value.toString(16).padStart(2, "0")).join("");
  if (actual !== digest) throw new Error("The selected model files do not match the pinned Android assets.");
  return bytes;
}

async function open(model, vocabulary) {
  if (model.size > 35_000_000 || vocabulary.size > 200_000) throw new Error("Select the model and vocabulary listed under Model files.");
  const [graph, vocab] = await Promise.all([readVerified(model, expected.model), readVerified(vocabulary, expected.vocabulary)]);
  const { characters } = JSON.parse(new TextDecoder().decode(vocab));
  if (!Array.isArray(characters) || characters.length !== 6817) throw new Error("Invalid OCR vocabulary.");
  const session = await ort.InferenceSession.create(graph, { executionProviders: ["wasm"] });
  return { session, characters };
}

async function recognize(blob) {
  const bitmap = await createImageBitmap(blob);
  try {
    if (bitmap.width > 4096 || bitmap.height > 4096) throw new Error("Choose a smaller crop, up to 4096 × 4096 pixels.");
    const started = performance.now();
    const grid = computeGrid(bitmap.width, bitmap.height);
    const canvas = new OffscreenCanvas(grid.width, grid.height);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    context.fillStyle = "white";
    context.fillRect(0, 0, grid.width, grid.height);
    context.imageSmoothingQuality = "low";
    context.drawImage(bitmap, 0, 0, grid.width, grid.height);
    const input = tensors(context.getImageData(0, 0, grid.width, grid.height).data, grid);
    const count = grid.rows * grid.columns;
    const feeds = { P: new ort.Tensor("float32", input.P, [count, 588]) };
    for (const key of ["R", "C", "H", "W"]) feeds[key] = new ort.Tensor("int32", input[key], [input[key].length]);
    const { ids } = await engine.session.run(feeds);
    return { text: decodeIds(ids.data, engine.characters), ids: Array.from(ids.data), milliseconds: Math.round(performance.now() - started), patches: count };
  } finally {
    bitmap.close();
  }
}

self.onmessage = async ({ data }) => {
  try {
    if (!engine) {
      postMessage({ status: "Verifying and loading the local model…" });
      engine = await open(data.model, data.vocabulary);
    }
    postMessage({ status: "Recognizing the crop…" });
    postMessage(await recognize(data.crop));
  } catch (error) {
    postMessage({ error: error.message || "The OCR worker could not run." });
  }
};
