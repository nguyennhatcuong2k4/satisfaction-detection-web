// Tên tương ứng với classId của model face-detection-n-82.
// index 0 = lớp sẽ được phân loại giới tính/hài lòng.
// Bạn điền đúng tên thật của từng lớp theo model của mình.
export const faceClasses = ['Face', 'fake_face']; // <-- sửa lại đúng tên thật
// Emotion class names must match the order of the emotion model's output
export const emotionClasses = [
  'Angry',
  'Disgust',
  'Fear',
  'Happy',
  'Neutral',
  'Sad',
  'Surprise',
];

// Gender class names must match the order of the gender model's output
export const genderClasses = ['Female', 'Male'];

export const SATISFY_EMOTIONS = ['Happy', 'Surprise'];
export const NEUTRAL_EMOTIONS = ['Neutral'];
export const NOT_SATISFY_EMOTIONS = ['Angry', 'Disgust', 'Fear', 'Sad'];

export const SATISFACTION_COLORS: Record<string, string> = {
  Satisfy: '#22c55e', // green
  Neutral: '#eab308', // yellow
  'Not-satisfy': '#ef4444', // red
};
