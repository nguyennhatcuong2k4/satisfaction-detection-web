import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'detections.db');

// Tạo thư mục data/ nếu chưa có
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new Database(DB_PATH);

// Bật WAL mode — cho phép đọc/ghi đồng thời mượt hơn, tránh lock file
// khi nhiều request tới cùng lúc (webcam gửi liên tục)
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS detections (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    gender TEXT NOT NULL CHECK(gender IN ('Male','Female')),
    gender_percent REAL NOT NULL,
    satisfaction TEXT NOT NULL CHECK(satisfaction IN ('Satisfy','Neutral','Not-satisfy')),
    satisfaction_percent REAL NOT NULL,
    detected_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f','now')),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%d %H:%M:%f','now'))
  );

  CREATE INDEX IF NOT EXISTS idx_detected_at ON detections(detected_at);
`);

export default db;