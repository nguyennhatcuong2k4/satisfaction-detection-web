import { Tensor } from 'onnxruntime-web';

// ----- Face detection (YOLO, output [1, 300, 6] = x1,y1,x2,y2,conf,classId) -----
export const FACE_INPUT_SIZE = 320;
export const FACE_CONF_THRESHOLD = 0.4;

export interface FaceBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  confidence: number;
  classId: number;
}

// Resize a source canvas/image into a square canvas of `size`x`size`,
// returns the new canvas plus the scale factors needed to map
// coordinates back to the original frame.
export function resizeToSquare(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  size: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(source, 0, 0, srcWidth, srcHeight, 0, 0, size, size);
  return canvas;
}

// Convert a canvas to a CHW float32 [1,3,H,W] tensor normalized to 0..1
export function canvasToTensor(canvas: HTMLCanvasElement): Tensor {
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d')!;
  const imageData = ctx.getImageData(0, 0, width, height);
  const { data } = imageData;

  const floatData = new Float32Array(3 * width * height);
  const area = width * height;

  for (let i = 0; i < area; i++) {
    floatData[i] = data[i * 4] / 255; // R
    floatData[area + i] = data[i * 4 + 1] / 255; // G
    floatData[2 * area + i] = data[i * 4 + 2] / 255; // B
  }

  return new Tensor('float32', floatData, [1, 3, height, width]);
}

// Parse the YOLO face-detector output [1, 300, 6] into boxes in the
// FACE_INPUT_SIZE x FACE_INPUT_SIZE coordinate space.
// ----- Face detection (YOLOv8 raw output [1, C, A]) -----
// C = 4 (box: cx,cy,w,h) + numClasses (điểm tin cậy từng lớp)
// A = số anchor (vd 8400 cho input 640x640)
// Toạ độ cx,cy,w,h đã ở hệ FACE_INPUT_SIZE x FACE_INPUT_SIZE (pixel), dạng tâm-kích thước
// Model raw này CHƯA qua NMS -> phải tự lọc trùng lặp bên dưới.
export function parseFaceDetections(
    output: Tensor,
    confThreshold: number = FACE_CONF_THRESHOLD
): FaceBox[] {
  const data = output.data as Float32Array;
  const dims = output.dims; // [1, C, A] vd [1, 6, 8400]

  const numChannels = dims[1];
  const numAnchors = dims[2];
  const numClasses = numChannels - 4;

  const candidates: FaceBox[] = [];

  for (let i = 0; i < numAnchors; i++) {
    const cx = data[0 * numAnchors + i];
    const cy = data[1 * numAnchors + i];
    const w = data[2 * numAnchors + i];
    const h = data[3 * numAnchors + i];

    // lấy lớp có điểm tin cậy cao nhất, đồng thời nhớ classId
    let confidence = data[4 * numAnchors + i];
    let classId = 0;
    for (let c = 1; c < numClasses; c++) {
      const score = data[(4 + c) * numAnchors + i];
      if (score > confidence) {
        confidence = score;
        classId = c;
      }
    }

    if (confidence < confThreshold) continue;

    candidates.push({
      x0: cx - w / 2,
      y0: cy - h / 2,
      x1: cx + w / 2,
      y1: cy + h / 2,
      confidence,
      classId, // THÊM MỚI
    });
  }

  return nms(candidates, 0.45);
}

// Non-Maximum Suppression: loại các box trùng lặp/chồng lên nhau,
// chỉ giữ box có confidence cao nhất trong mỗi cụm chồng lấn
function nms(boxes: FaceBox[], iouThreshold: number): FaceBox[] {
  const sorted = [...boxes].sort((a, b) => b.confidence - a.confidence);
  const kept: FaceBox[] = [];

  for (const box of sorted) {
    const overlaps = kept.some((k) => iou(box, k) > iouThreshold);
    if (!overlaps) kept.push(box);
  }
  return kept;
}

function iou(a: FaceBox, b: FaceBox): number {
  const x0 = Math.max(a.x0, b.x0);
  const y0 = Math.max(a.y0, b.y0);
  const x1 = Math.min(a.x1, b.x1);
  const y1 = Math.min(a.y1, b.y1);

  const interW = Math.max(0, x1 - x0);
  const interH = Math.max(0, y1 - y0);
  const interArea = interW * interH;

  const areaA = Math.max(0, a.x1 - a.x0) * Math.max(0, a.y1 - a.y0);
  const areaB = Math.max(0, b.x1 - b.x0) * Math.max(0, b.y1 - b.y0);

  return interArea / (areaA + areaB - interArea + 1e-6);
}

// ----- Classification (gender / emotion, output [1, N]) -----
export const CLASSIFY_INPUT_SIZE = 224;

// Softmax in case the exported model returns logits instead of probabilities
export function softmax(values: Float32Array): number[] {
  const max = Math.max(...values);
  const exps = Array.from(values, (v) => Math.exp(v - max));
  const sum = exps.reduce((a, b) => a + b, 0);
  return exps.map((v) => v / sum);
}

export function getClassProbs(output: Tensor, classNames: string[]) {
  const data = output.data as Float32Array;
  let probs = Array.from(data);

  // If values don't look like a probability distribution, apply softmax
  const sum = probs.reduce((a, b) => a + b, 0);
  if (sum < 0.99 || sum > 1.01 || probs.some((p) => p < 0 || p > 1)) {
    probs = softmax(data);
  }

  const result: Record<string, number> = {};
  classNames.forEach((name, idx) => {
    result[name] = probs[idx] ?? 0;
  });
  return result;
}

export function argmaxLabel(probs: Record<string, number>): [string, number] {
  let bestLabel = '';
  let bestScore = -Infinity;
  for (const [label, score] of Object.entries(probs)) {
    if (score > bestScore) {
      bestScore = score;
      bestLabel = label;
    }
  }
  return [bestLabel, bestScore];
}
