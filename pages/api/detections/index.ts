import type { NextApiRequest, NextApiResponse } from 'next';
import db from '../../../lib/db';

// Lệnh UPSERT: Nếu trùng id thì cập nhật cảm xúc và thời gian, nếu chưa có thì thêm mới
const upsertStmt = db.prepare(`
    INSERT INTO detections (id, gender, gender_percent, satisfaction, satisfaction_percent, detected_at)
    VALUES (@id, @gender, @genderPercent, @satisfaction, @satisfactionPercent, @timestamp)
        ON CONFLICT(id) DO UPDATE SET
        satisfaction = excluded.satisfaction,
                               satisfaction_percent = excluded.satisfaction_percent,
                               detected_at = excluded.detected_at
`);

const selectStmt = db.prepare(`
    SELECT
        id,
        gender,
        gender_percent AS genderPercent,
        satisfaction,
        satisfaction_percent AS satisfactionPercent,
        detected_at AS timestamp
    FROM detections
    ORDER BY detected_at DESC
        LIMIT 2000
`);

const deleteAllStmt = db.prepare(`DELETE FROM detections`);

export default function handler(req: NextApiRequest, res: NextApiResponse) {
    if (req.method === 'POST') {
        const { id, gender, genderPercent, satisfaction, satisfactionPercent, timestamp } = req.body;

        if (!id || !gender || !satisfaction) {
            return res.status(400).json({ error: 'Thiếu thông tin bắt buộc' });
        }

        try {
            // Chạy lệnh upsert thay vì insert
            upsertStmt.run({ id, gender, genderPercent, satisfaction, satisfactionPercent, timestamp });
            return res.status(200).json({ success: true, id });
        } catch (err) {
            return res.status(400).json({ error: (err as Error).message });
        }
    }

    if (req.method === 'GET') {
        return res.status(200).json(selectStmt.all());
    }

    if (req.method === 'DELETE') {
        deleteAllStmt.run();
        return res.status(200).json({ ok: true });
    }

    res.setHeader('Allow', ['GET', 'POST', 'DELETE']);
    return res.status(405).end(`Method ${req.method} Not Allowed`);
}