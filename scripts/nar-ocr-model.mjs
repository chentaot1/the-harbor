// Mirrors the patch budget, normalization, border median and tensor ordering of NarOcrEngine.
const patchSize = 14;
const budget = 324;
const features = patchSize * patchSize * 3;
const mean = [0.48145466, 0.4578275, 0.40821073].map(Math.fround);
const deviation = [0.26862954, 0.26130258, 0.27577711].map(Math.fround);

export function computeGrid(width, height) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1) {
    throw new Error("Invalid image dimensions.");
  }
  const patchCount = (dimension, scale) => Math.ceil(Math.fround(Math.fround(dimension * scale) / patchSize));
  let low = Math.fround(1e-4), high = 1000;
  for (let iteration = 0; iteration < 60; iteration++) {
    const middle = Math.fround(Math.fround(low + high) / 2);
    if (patchCount(width, middle) * patchCount(height, middle) <= budget) low = middle;
    else high = middle;
  }
  const rows = patchCount(height, low), columns = patchCount(width, low);
  return {
    rows, columns,
    width: Math.max(1, Math.min(columns * patchSize, Math.round(Math.fround(width * low)))),
    height: Math.max(1, Math.min(rows * patchSize, Math.round(Math.fround(height * low))))
  };
}

function medianColor(pixels, width, height, channel) {
  const edge = [];
  const pixel = (x, y) => pixels[(y * width + x) * 4 + channel];
  for (let x = 0; x < width; x++) edge.push(pixel(x, 0), pixel(x, height - 1));
  for (let y = 0; y < height; y++) edge.push(pixel(0, y), pixel(width - 1, y));
  const light = edge.filter(value => value >= 128);
  const sorted = (light.length ? light : edge).sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

export function tensors(pixels, grid) {
  const { width, height, rows, columns } = grid;
  const patchArea = patchSize * patchSize;
  const padding = [0, 1, 2].map(channel => medianColor(pixels, width, height, channel));
  const makeValue = (channel, x, y) => {
    const value = x >= width || y >= height ? padding[channel] : pixels[(y * width + x) * 4 + channel];
    return Math.fround(Math.fround(Math.fround(value / 255) - mean[channel]) / deviation[channel]);
  };
  const count = rows * columns;
  const P = new Float32Array(count * features);
  const R = new Int32Array(count), C = new Int32Array(count);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const patch = row * columns + col;
      R[patch] = row;
      C[patch] = col;
      for (let channel = 0; channel < 3; channel++) {
        for (let y = 0; y < patchSize; y++) {
          for (let x = 0; x < patchSize; x++) {
            P[patch * features + channel * patchArea + y * patchSize + x] =
              makeValue(channel, col * patchSize + x, row * patchSize + y);
          }
        }
      }
    }
  }
  return { P, R, C, H: Int32Array.of(rows), W: Int32Array.of(columns) };
}

export function decodeIds(ids, characters) {
  let text = "";
  for (const token of ids) {
    const id = Number(token);
    if (id === characters.length) break;
    if (id >= 0 && id < characters.length) text += characters[id];
  }
  return text.trim();
}
