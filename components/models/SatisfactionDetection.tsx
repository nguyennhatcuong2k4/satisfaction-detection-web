import { useState, useEffect, useRef } from 'react';
import { InferenceSession } from 'onnxruntime-web';
import SatisfactionCamera from '../SatisfactionCamera';
import { runModelUtils } from '../../utils';
import { upsertRecord } from '../../utils/statsStore';
import { initFaceLandmarker, estimateYaw } from '../../utils/headPose';
import {
  FACE_INPUT_SIZE,
  CLASSIFY_INPUT_SIZE,
  resizeToSquare,
  canvasToTensor,
  parseFaceDetections,
  getClassProbs,
  argmaxLabel,
} from '../../utils/postprocess';
import {
  faceClasses,
  emotionClasses,
  genderClasses,
  SATISFY_EMOTIONS,
  NEUTRAL_EMOTIONS,
  NOT_SATISFY_EMOTIONS,
  SATISFACTION_COLORS,
} from '../../data/labels';

// interface có thể để ngoài component (không phải hook, không sao)
interface TrackedFace {
  id: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  lastSeenFrame: number;
}

// Cache kết quả yaw theo từng faceId, để không phải chạy landmark model mỗi frame
interface YawCache {
  yaw: number | null;
  isSideFace: boolean;
  lastComputedFrame: number;
}

const MAX_MISSING_FRAMES = 24;
const MATCH_DISTANCE_RATIO = 0.6;

// Ngưỡng góc yaw (độ) để coi là mặt nghiêng
const YAW_THRESHOLD_DEG = 30;
// Số frame giữa mỗi lần đo lại yaw cho cùng 1 khuôn mặt (đo lại ngay khi track mới xuất hiện)
const YAW_RECOMPUTE_INTERVAL = 5;

const SatisfactionDetection = () => {
  const [faceSession, setFaceSession] = useState<InferenceSession | null>(null);
  const [emotionSession, setEmotionSession] = useState<InferenceSession | null>(null);
  const [genderSession, setGenderSession] = useState<InferenceSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [inferenceTime, setInferenceTime] = useState(0);

  // TẤT CẢ useRef phải nằm TRONG component
  const trackedFaces = useRef<TrackedFace[]>([]);
  const nextFaceId = useRef<number>(1);
  const frameCount = useRef<number>(0);
  const yawCache = useRef<Map<number, YawCache>>(new Map());

  useEffect(() => {
    const loadModels = async () => {
      const [face, emotion, gender] = await Promise.all([
        runModelUtils.createModelCpu(
            './_next/static/chunks/pages/face-detection.onnx'
        ),
        runModelUtils.createModelCpu(
            './_next/static/chunks/pages/emotion_classification.onnx'
        ),
        runModelUtils.createModelCpu(
            './_next/static/chunks/pages/gender_classification.onnx'
        ),
      ]);
      await initFaceLandmarker(); // preload model landmark, tránh delay ở frame đầu tiên
      setFaceSession(face);
      setEmotionSession(emotion);
      setGenderSession(gender);
      setLoading(false);
    };
    loadModels();
  }, []);

  const groupSatisfaction = (emotionProbs: Record<string, number>) => {
    const [topEmotion, topScore] = argmaxLabel(emotionProbs);

    let group: string;
    if (SATISFY_EMOTIONS.includes(topEmotion)) group = 'Satisfy';
    else if (NEUTRAL_EMOTIONS.includes(topEmotion)) group = 'Neutral';
    else group = 'Not-satisfy';

    return [group, topScore] as [string, number];
  };
  // Các hàm dùng ref -> phải nằm trong component để "đóng" (closure) đúng ref của component đó
  const assignFaceId = (
      x0: number,
      y0: number,
      x1: number,
      y1: number
  ): { id: number; isNew: boolean } => {
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const w = x1 - x0;
    const h = y1 - y0;
    const diag = Math.sqrt(w * w + h * h);

    let bestTrack: TrackedFace | null = null;
    let bestDist = Infinity;

    for (const t of trackedFaces.current) {
      const tcx = (t.x0 + t.x1) / 2;
      const tcy = (t.y0 + t.y1) / 2;
      const dist = Math.hypot(cx - tcx, cy - tcy);
      if (dist < diag * MATCH_DISTANCE_RATIO && dist < bestDist) {
        bestDist = dist;
        bestTrack = t;
      }
    }

    if (bestTrack) {
      bestTrack.x0 = x0;
      bestTrack.y0 = y0;
      bestTrack.x1 = x1;
      bestTrack.y1 = y1;
      bestTrack.lastSeenFrame = frameCount.current;
      return { id: bestTrack.id, isNew: false };
    }

    const newId = nextFaceId.current++;
    trackedFaces.current.push({
      id: newId,
      x0,
      y0,
      x1,
      y1,
      lastSeenFrame: frameCount.current,
    });
    return { id: newId, isNew: true };
  };

  const cleanupStaleTracks = () => {
    trackedFaces.current = trackedFaces.current.filter(
        (t) => frameCount.current - t.lastSeenFrame <= MAX_MISSING_FRAMES
    );
    // dọn luôn cache yaw cho những id không còn được track nữa
    const activeIds = new Set(trackedFaces.current.map((t) => t.id));
    for (const id of Array.from(yawCache.current.keys())) {
      if (!activeIds.has(id)) yawCache.current.delete(id);
    }
  };

  // Đo góc yaw cho 1 khuôn mặt, có cache theo faceId để đỡ tốn hiệu năng mỗi frame
// Đo góc yaw cho 1 khuôn mặt, có cache theo faceId để đỡ tốn hiệu năng mỗi frame
  const getYawForFace = async (
      faceId: number,
      isNew: boolean,
      cropCanvas: HTMLCanvasElement
  ): Promise<{ yaw: number | null; isSideFace: boolean }> => {
    const cached = yawCache.current.get(faceId);
    const shouldRecompute =
        isNew ||
        !cached ||
        frameCount.current - cached.lastComputedFrame >= YAW_RECOMPUTE_INTERVAL;

    if (!shouldRecompute && cached) {
      return { yaw: cached.yaw, isSideFace: cached.isSideFace };
    }

    const yaw = await estimateYaw(cropCanvas);

    // ĐIỂM QUYẾT ĐỊNH: Nếu yaw là null (MediaPipe bó tay) hoặc góc quay > 30 độ -> Ép thành mặt nghiêng
    const isSideFace = yaw === null || Math.abs(yaw) > YAW_THRESHOLD_DEG;

    yawCache.current.set(faceId, {
      yaw,
      isSideFace,
      lastComputedFrame: frameCount.current,
    });

    return { yaw, isSideFace };
  };

  const drawBoxAndLabel = (
      ctx: CanvasRenderingContext2D,
      x0: number,
      y0: number,
      boxW: number,
      boxH: number,
      label: string,
      color: string
  ) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.strokeRect(x0, y0, boxW, boxH);

    ctx.font = '14px monospace';
    const textWidth = ctx.measureText(label).width;
    ctx.fillStyle = color;
    ctx.fillRect(x0, Math.max(0, y0 - 20), textWidth + 8, 20);
    ctx.fillStyle = '#000000';
    ctx.fillText(label, x0 + 4, Math.max(14, y0 - 5));
  };

  const onFrame = async (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number
  ) => {
    if (!faceSession || !emotionSession || !genderSession) return;
    const start = Date.now();
    frameCount.current++;

    const faceCanvas = resizeToSquare(ctx.canvas, width, height, FACE_INPUT_SIZE);
    const faceTensor = canvasToTensor(faceCanvas);
    const [faceOutput] = await runModelUtils.runModel(faceSession, faceTensor);
    const boxes = parseFaceDetections(faceOutput);

    const scaleX = width / FACE_INPUT_SIZE;
    const scaleY = height / FACE_INPUT_SIZE;

    for (const box of boxes) {
      const x0 = Math.max(0, box.x0 * scaleX);
      const y0 = Math.max(0, box.y0 * scaleY);
      const x1 = Math.min(width, box.x1 * scaleX);
      const y1 = Math.min(height, box.y1 * scaleY);
      const boxW = x1 - x0;
      const boxH = y1 - y0;

      if (boxW < 10 || boxH < 10) continue;

      const labelName = faceClasses[box.classId] ?? `Label ${box.classId}`;

      if (box.classId === 0) {
        const { id: faceId, isNew } = assignFaceId(x0, y0, x1, y1);

        const cropCanvas = document.createElement('canvas');
        cropCanvas.width = CLASSIFY_INPUT_SIZE;
        cropCanvas.height = CLASSIFY_INPUT_SIZE;
        const cropCtx = cropCanvas.getContext('2d')!;
        cropCtx.drawImage(ctx.canvas, x0, y0, boxW, boxH, 0, 0, CLASSIFY_INPUT_SIZE, CLASSIFY_INPUT_SIZE);
        const cropTensor = canvasToTensor(cropCanvas);

        const [genderOutput] = await runModelUtils.runModel(genderSession, cropTensor);
        const genderProbs = getClassProbs(genderOutput, genderClasses);
        const [genderLabel, genderScore] = argmaxLabel(genderProbs);

        const [emotionOutput] = await runModelUtils.runModel(emotionSession, cropTensor);
        const emotionProbs = getClassProbs(emotionOutput, emotionClasses);
        let [satisfaction, satisfactionScore] = groupSatisfaction(emotionProbs);

        // Đo góc quay đầu thật sự bằng landmark, ép về Neutral nếu quay quá ngưỡng
        const { yaw, isSideFace } = await getYawForFace(faceId, isNew, cropCanvas);
        if (isSideFace) {
          satisfaction = 'Neutral';
          satisfactionScore = 1;
        }

        const genderPercent = Math.round(genderScore * 100);
        const satisfactionPercent = Math.round(satisfactionScore * 100);

        // Chỉ ghi vào DB khi phát hiện khuôn mặt MỚI (isNew) — tránh đếm trùng
        // 1 người nhiều lần khi họ còn đứng trước camera lâu. Trước đây dùng
        // upsertRecord + shouldLog (mỗi 30 frame) vì localStorage cập nhật tại
        // chỗ theo id; giờ DB chỉ INSERT nên không ghi lặp lại theo faceId nữa
        // Cập nhật liên tục mỗi 30 frame hoặc khi có mặt mới
        const shouldLog = isNew || frameCount.current % 30 === 0;
        if (shouldLog) {
          upsertRecord({
            id: faceId, // Bắt buộc phải có id để DB biết cần cập nhật cho ai
            gender: genderLabel,
            genderPercent,
            satisfaction,
            satisfactionPercent,
            timestamp: Date.now(),
          });
        }

        const color = SATISFACTION_COLORS[satisfaction] ?? '#ffffff';
        const yawTag = yaw !== null ? ` | Yaw:${Math.round(yaw)}°` : '';
        const label = `ID:${faceId} | ${labelName} | ${genderLabel} ${genderPercent}% | ${satisfaction} ${satisfactionPercent}%${yawTag}`;
        drawBoxAndLabel(ctx, x0, y0, boxW, boxH, label, color);
      } else {
        // classId 1 (hoặc bất kỳ class nào khác): chỉ vẽ khung + tên nhãn, không phân loại
        drawBoxAndLabel(ctx, x0, y0, boxW, boxH, labelName, '#3b82f6');
      }
    }

    cleanupStaleTracks();
    setInferenceTime(Date.now() - start);
  };

  return (
      <div className="flex flex-col items-center w-full gap-2">
        {loading && <div>Loading models...</div>}
        <SatisfactionCamera onFrame={onFrame} inferenceTime={inferenceTime} />
      </div>
  );
};

export default SatisfactionDetection;