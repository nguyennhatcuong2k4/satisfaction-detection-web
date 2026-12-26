import Webcam from 'react-webcam';
import { useRef, useState, useEffect, ChangeEvent } from 'react';

const SatisfactionCamera = (props: {
  onFrame: (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number
  ) => Promise<void>;
  inferenceTime: number;
}) => {
  const webcamRef = useRef<Webcam>(null);
  const videoCanvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadedVideoRef = useRef<HTMLVideoElement>(null);
  const liveDetection = useRef<boolean>(false);
  const videoDetectionActive = useRef<boolean>(false);

  const [facingMode, setFacingMode] = useState<string>('user');
  const [SSR, setSSR] = useState<boolean>(true);
  const [mode, setMode] = useState<'camera' | 'image'>('camera');
  const [cameraOn, setCameraOn] = useState<boolean>(false);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [isVideoRunning, setIsVideoRunning] = useState<boolean>(false);
  const [uploadedFile, setUploadedFile] = useState<{ url: string; type: 'image' | 'video' } | null>(null);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        liveDetection.current = false;
      }
      setSSR(document.hidden);
    };
    setSSR(document.hidden);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () =>
        document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Dừng live detection ngay khi rời mode camera / tắt camera
  // Dừng video detection ngay khi rời mode image
  useEffect(() => {
    if (mode !== 'camera' || !cameraOn) {
      liveDetection.current = false;
    }
    if (mode !== 'image') {
      videoDetectionActive.current = false;
      setIsVideoRunning(false);
      uploadedVideoRef.current?.pause();
    }
  }, [mode, cameraOn]);

  useEffect(() => {
    return () => {
      liveDetection.current = false;
      videoDetectionActive.current = false;
    };
  }, []);

  const setWebcamCanvasOverlaySize = () => {
    const video = webcamRef.current?.video;
    const cv = videoCanvasRef.current;
    if (!video || !cv) return;
    cv.width = video.offsetWidth;
    cv.height = video.offsetHeight;

    // Camera vừa sẵn sàng -> tự động bắt đầu nhận diện trực tiếp luôn
    if (cameraOn && !liveDetection.current) {
      runLiveDetection();
    }
  };

  const captureFromWebcam = (): CanvasRenderingContext2D | null => {
    const canvas = videoCanvasRef.current;
    const video = webcamRef.current?.video;
    if (!canvas || !video || video.readyState < 2) return null;

    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;

    if (facingMode === 'user') {
      ctx.setTransform(-1, 0, 0, 1, canvas.width, 0);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    if (facingMode === 'user') {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    return ctx;
  };

  const runLiveDetection = async () => {
    if (liveDetection.current) return;
    liveDetection.current = true;
    while (liveDetection.current) {
      if (mode !== 'camera' || !cameraOn || !webcamRef.current) {
        liveDetection.current = false;
        break;
      }
      const ctx = captureFromWebcam();
      if (ctx) {
        await props.onFrame(ctx, ctx.canvas.width, ctx.canvas.height);
      }
      await new Promise<void>((resolve) =>
          requestAnimationFrame(() => resolve())
      );
    }
  };

  const reset = () => {
    const cv = videoCanvasRef.current;
    if (cv) {
      const ctx = cv.getContext('2d');
      ctx?.clearRect(0, 0, cv.width, cv.height);
    }
    liveDetection.current = false;
    videoDetectionActive.current = false;
    setIsVideoRunning(false);
    uploadedVideoRef.current?.pause();
  };

  const toggleCamera = () => {
    if (cameraOn) {
      setCameraOn(false);
      reset();
    } else {
      setCameraOn(true);
      // runLiveDetection() tự được gọi trong setWebcamCanvasOverlaySize
    }
  };

  const handleFileUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const type: 'image' | 'video' = file.type.startsWith('video')
        ? 'video'
        : 'image';
    setUploadedFile({ url, type });
  };

  const processUploadedImage = async () => {
    if (!uploadedFile || uploadedFile.type !== 'image') return;
    setIsProcessing(true);
    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      const canvas = videoCanvasRef.current!;
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0);
      await props.onFrame(ctx, canvas.width, canvas.height);
      setIsProcessing(false);
    };
    img.src = uploadedFile.url;
  };

  const runVideoDetection = async () => {
    const video = uploadedVideoRef.current;
    const canvas = videoCanvasRef.current;
    if (!video || !canvas) return;

    // Bấm lần nữa khi đang chạy -> dừng lại
    if (videoDetectionActive.current) {
      videoDetectionActive.current = false;
      setIsVideoRunning(false);
      video.pause();
      return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    videoDetectionActive.current = true;
    setIsVideoRunning(true);
    video.currentTime = 0;
    await video.play();

    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

    const step = async () => {
      if (!videoDetectionActive.current || video.paused || video.ended) {
        videoDetectionActive.current = false;
        setIsVideoRunning(false);
        return;
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      await props.onFrame(ctx, canvas.width, canvas.height);
      requestAnimationFrame(step);
    };
    step();
  };

  if (SSR) {
    return <div>Loading...</div>;
  }

  return (
      <div className="flex flex-col items-center gap-4 w-full">
        <div className="flex gap-2">
          <button
              onClick={() => {
                reset();
                setCameraOn(false);
                setMode('camera');
              }}
              className={`p-2 border-2 border-dashed rounded-xl hover:translate-y-1 ${
                  mode === 'camera' ? 'bg-white text-black' : ''
              }`}
          >
            Camera
          </button>
          <button
              onClick={() => {
                reset();
                setCameraOn(false);
                setMode('image');
              }}
              className={`p-2 border-2 border-dashed rounded-xl hover:translate-y-1 ${
                  mode === 'image' ? 'bg-white text-black' : ''
              }`}
          >
            Upload Image/Video
          </button>
        </div>

        {mode === 'camera' && (
            <div
                id="webcam-container"
                className="relative flex items-center justify-center w-full max-w-md sm:max-w-xl md:max-w-2xl mx-auto"
            >
              {cameraOn ? (
                  <>
                    <Webcam
                        mirrored={facingMode === 'user'}
                        audio={false}
                        ref={webcamRef}
                        screenshotFormat="image/jpeg"
                        imageSmoothing={true}
                        videoConstraints={{ facingMode }}
                        onLoadedMetadata={setWebcamCanvasOverlaySize}
                        forceScreenshotSourceSize={true}
                        className="w-full h-auto rounded-2xl"
                    />
                    <canvas
                        id="cv1"
                        ref={videoCanvasRef}
                        className="absolute top-0 left-0"
                    />
                  </>
              ) : (
                  <div className="w-full aspect-video flex flex-col items-center justify-center gap-2 text-gray-400 text-sm bg-black rounded-2xl">
                    <span className="text-3xl">📷</span>
                    <span>Camera đang tắt — bấm &quot;Bật Camera&quot; để bắt đầu</span>
                  </div>
              )}
            </div>
        )}

        {mode === 'image' && (
            <div className="flex flex-col items-center gap-3 w-full max-w-md sm:max-w-xl md:max-w-2xl mx-auto">
              <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleFileUpload}
                  className="p-2 border-2 border-dashed rounded-xl w-full"
              />

              {uploadedFile?.type === 'image' && (
                  <div className="relative w-full flex items-center justify-center max-h-[65vh] overflow-hidden bg-black rounded-2xl">
                    <img
                        src={uploadedFile.url}
                        alt="uploaded"
                        className="max-h-[65vh] max-w-full w-auto h-auto"
                        style={{ visibility: 'hidden' }}
                    />
                    <canvas
                        ref={videoCanvasRef}
                        className="absolute top-0 left-1/2 -translate-x-1/2 max-h-[65vh] max-w-full w-auto h-auto"
                    />
                  </div>
              )}

              {uploadedFile?.type === 'video' && (
                  <div className="relative w-full flex items-center justify-center max-h-[65vh] overflow-hidden bg-black rounded-2xl">
                    <video
                        ref={uploadedVideoRef}
                        src={uploadedFile.url}
                        className="max-h-[65vh] max-w-full w-auto h-auto"
                        style={{ visibility: 'hidden' }}
                        onEnded={() => {
                          videoDetectionActive.current = false;
                          setIsVideoRunning(false);
                        }}
                    />
                    <canvas
                        ref={videoCanvasRef}
                        className="absolute top-0 left-1/2 -translate-x-1/2 max-h-[65vh] max-w-full w-auto h-auto"
                    />
                  </div>
              )}
            </div>
        )}

        <div className="flex flex-row flex-wrap items-center justify-center gap-2">
          {mode === 'camera' && (
              <>
                <button
                    onClick={toggleCamera}
                    className={`p-2 border-dashed border-2 rounded-xl hover:translate-y-1 ${
                        cameraOn ? 'bg-white text-black' : ''
                    }`}
                >
                  {cameraOn ? 'Tắt Camera' : 'Bật Camera (tự nhận diện)'}
                </button>
                <button
                    onClick={() => {
                      reset();
                      setFacingMode(facingMode === 'user' ? 'environment' : 'user');
                    }}
                    disabled={!cameraOn}
                    className="p-2 border-2 border-dashed rounded-xl hover:translate-y-1 disabled:opacity-40"
                >
                  Switch Camera
                </button>
              </>
          )}
          {mode === 'image' && (
              <button
                  onClick={
                    uploadedFile?.type === 'video'
                        ? runVideoDetection
                        : processUploadedImage
                  }
                  disabled={!uploadedFile || isProcessing}
                  className={`p-2 border-2 border-dashed rounded-xl hover:translate-y-1 ${
                      isVideoRunning ? 'bg-white text-black' : ''
                  }`}
              >
                {uploadedFile?.type === 'video'
                    ? isVideoRunning
                        ? 'Dừng nhận diện Video'
                        : 'Chạy nhận diện Video'
                    : isProcessing
                        ? 'Processing...'
                        : 'Run Detection'}
              </button>
          )}

        </div>

        <div>{'Inference Time: ' + props.inferenceTime.toFixed() + 'ms'}</div>
      </div>
  );
};

export default SatisfactionCamera;