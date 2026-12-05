import * as ort from "../assets/onnxruntime-web/ort.wasm.min.mjs";
import { argmax, encode, extractTasks, prioritize, vocabulary } from "./tinybert-decode.mjs";

const assets = new URL("../assets/tinybert/", import.meta.url);
const graph = "multitask_tinybert.onnx";
const weights = graph + ".data";
let model;

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL("../assets/onnxruntime-web/", import.meta.url).href;

async function fetchAsset(name) {
  const response = await fetch(new URL(name, assets));
  if (!response.ok) throw new Error(`Missing TinyBERT resource: ${name}`);
  return response;
}

async function loadModel() {
  const [graphResponse, weightsResponse, vocabResponse] = await Promise.all(
    [graph, weights, "vocab.txt"].map(fetchAsset)
  );
  const [graphData, weightsData, vocabText] = await Promise.all([
    graphResponse.arrayBuffer(), weightsResponse.arrayBuffer(), vocabResponse.text()
  ]);
  postMessage({ status: "Initializing the local model…" });
  const session = await ort.InferenceSession.create(graphData, {
    executionProviders: ["wasm"],
    externalData: [{ path: weights, data: new Uint8Array(weightsData) }]
  });
  return { session, vocab: vocabulary(vocabText) };
}

async function infer(text) {
  const { session, vocab } = model;
  const { ids, offsets, truncated } = encode(text, vocab);
  const shape = [1, ids.length];
  const inputs = {
    input_ids: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), shape),
    attention_mask: new ort.Tensor("int64", new BigInt64Array(ids.length).fill(1n), shape)
  };
  const outputs = await session.run(inputs);
  return { outputs, offsets, truncated };
}

self.onmessage = async ({ data: text }) => {
  try {
    model ??= await loadModel();
    postMessage({ status: "Extracting and prioritizing tasks…" });
    const start = performance.now();
    const { outputs, offsets, truncated } = await infer(text);
    const tasks = extractTasks(text, outputs.bio_logits.data, offsets);
    const rows = [];
    for (const title of tasks) {
      const { outputs: task } = await infer(title);
      rows.push({ title, urgency: argmax(task.urgency_logits.data), effort: argmax(task.effort_logits.data) });
    }
    postMessage({ tasks: prioritize(rows), milliseconds: Math.round(performance.now() - start), truncated });
  } catch (error) {
    postMessage({ error: error.message });
  }
};
