# Face Satisfaction Detection (YOLO Web App)

Web app chạy pipeline 3 model YOLO ngay trên trình duyệt (ONNX Runtime Web, không cần backend):

1. **Face detection** (`models/face_detect.onnx`) – phát hiện khuôn mặt trong ảnh/camera.
2. **Gender classification** (`models/gender.onnx`) – phân loại Male/Female trên vùng mặt đã crop.
3. **Emotion classification** (`models/emotion.onnx`) – phân loại 7 cảm xúc, sau đó gộp xác suất thành 3 nhóm hài lòng:
   - Satisfy: Happy, Surprise
   - Neutral: Neutral
   - Not-satisfy: Angry, Disgust, Fear, Sad

Kết quả vẽ trực tiếp lên canvas: box màu xanh (Satisfy)/vàng (Neutral)/đỏ (Not-satisfy) + label "Gender | Satisfaction".

## Chạy thử

```bash
npm install
npm run dev
```

Mở http://localhost:3000

## Build production

```bash
npm run build
npm run start
```

## Sử dụng

- Tab **Camera**: bật webcam, nhấn "Capture Photo" để chụp 1 frame hoặc "Live Detection" để chạy liên tục.
- Tab **Upload Image**: chọn ảnh từ máy, nhấn "Run Detection".

## Cấu trúc

- `models/*.onnx` — 3 model đã export từ `.pt` (opset 12, do ultralytics export).
- `components/SatisfactionCamera.tsx` — UI camera/upload + canvas overlay.
- `components/models/SatisfactionDetection.tsx` — pipeline: detect face → crop → classify gender/emotion → vẽ kết quả.
- `utils/postprocess.ts` — tiền/hậu xử lý tensor cho cả 3 model.
- `data/labels.ts` — tên class & quy tắc gộp nhóm cảm xúc (giống file ipynb gốc).

## Lưu ý

- Nếu bạn export lại model `.pt` mới, nhớ giữ đúng input size: face detect 640x640, gender/emotion 224x224, và copy file `.onnx` vào thư mục `models/` với đúng tên (`face_detect.onnx`, `gender.onnx`, `emotion.onnx`).
- Ngưỡng confidence của face detection nằm trong `utils/postprocess.ts` (`FACE_CONF_THRESHOLD`, hiện = 0.4), chỉnh lại nếu cần.
# satisfaction-detection-web
