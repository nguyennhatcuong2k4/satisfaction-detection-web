import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';

let landmarker: FaceLandmarker | null = null;
let initPromise: Promise<FaceLandmarker> | null = null;

// Khởi tạo 1 lần duy nhất, dùng chế độ IMAGE vì ta chạy trên từng crop riêng lẻ
export async function initFaceLandmarker(): Promise<FaceLandmarker> {
    if (landmarker) return landmarker;
    if (initPromise) return initPromise;

    initPromise = (async () => {
        const fileset = await FilesetResolver.forVisionTasks(
            'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
        );
        landmarker = await FaceLandmarker.createFromOptions(fileset, {
            baseOptions: {
                modelAssetPath: '/models/face_landmarker.task',
                delegate: 'GPU',
            },
            outputFacialTransformationMatrixes: true,
            runningMode: 'IMAGE',
            numFaces: 1,
        });
        return landmarker;
    })();

    return initPromise;
}

// Tính góc yaw (độ) từ ma trận xoay 4x4 (column-major) mà MediaPipe trả về
// Đổi m: Float32Array thành m: number[]
function yawFromMatrix(m: number[]): number {
    const m20 = m[8];
    const m21 = m[9];
    const m22 = m[10];
    const yawRad = Math.atan2(-m20, Math.sqrt(m21 * m21 + m22 * m22));
    return (yawRad * 180) / Math.PI;
}

// Trả về góc yaw (độ) cho ảnh crop mặt, hoặc null nếu không detect được landmark
export async function estimateYaw(
    faceCropCanvas: HTMLCanvasElement
): Promise<number | null> {
    const fl = await initFaceLandmarker();
    const result = fl.detect(faceCropCanvas);

    if (!result.facialTransformationMatrixes || result.facialTransformationMatrixes.length === 0) {
        return null; // không tìm được landmark trong crop -> để pipeline cũ tự xử lý
    }

    return yawFromMatrix(result.facialTransformationMatrixes[0].data);
}