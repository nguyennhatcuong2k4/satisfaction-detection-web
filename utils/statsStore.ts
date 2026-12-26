export interface DetectionRecord {
    id: number;
    gender: string;
    genderPercent: number;
    satisfaction: string;
    satisfactionPercent: number;
    timestamp: number;
}

function normalizeRecord(raw: any): DetectionRecord {
    return {
        id: raw.id,
        gender: raw.gender,
        genderPercent: raw.genderPercent,
        satisfaction: raw.satisfaction,
        satisfactionPercent: raw.satisfactionPercent,
        timestamp: new Date(raw.timestamp.replace(' ', 'T') + 'Z').getTime(),
    };
}

export async function loadRecords(): Promise<DetectionRecord[]> {
    try {
        const res = await fetch('/api/detections');
        if (!res.ok) return [];
        const data = await res.json();
        return (data as any[]).map(normalizeRecord);
    } catch {
        return [];
    }
}

export async function addRecord(record: {
    gender: string;
    genderPercent: number;
    satisfaction: string;
    satisfactionPercent: number;
}) {
    try {
        await fetch('/api/detections', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(record),
        });
    } catch (err) {
        console.error('Không thể lưu bản ghi:', err);
    }
}

// HÀM MỚI THÊM VÀO ĐỂ SỬA LỖI UPSERT
export async function upsertRecord(record: {
    id: number;
    gender: string;
    genderPercent: number;
    satisfaction: string;
    satisfactionPercent: number;
    timestamp: number;
}) {
    try {
        await fetch('/api/detections', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(record),
        });
    } catch (error) {
        console.error('Lỗi khi cập nhật bản ghi:', error);
    }
}

export async function clearRecords() {
    try {
        await fetch('/api/detections', { method: 'DELETE' });
    } catch (err) {
        console.error('Không thể xoá dữ liệu:', err);
    }
}