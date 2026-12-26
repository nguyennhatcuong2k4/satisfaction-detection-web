import { useEffect, useState } from 'react';
import DashboardLayout from '../components/DashboardLayout';
import { loadRecords, clearRecords, DetectionRecord } from '../utils/statsStore';

const GENDER_COLORS: Record<string, string> = {
    Male: '#3b82f6',
    Female: '#ec4899',
};

const SATISFACTION_COLORS: Record<string, string> = {
    Satisfy: '#22c55e',
    Neutral: '#eab308',
    'Not-satisfy': '#ef4444',
};

const StatBar = ({
                     label,
                     count,
                     total,
                     color,
                 }: {
    label: string;
    count: number;
    total: number;
    color: string;
}) => {
    const percent = total > 0 ? Math.round((count / total) * 100) : 0;
    return (
        <div className="mb-3">
            <div className="flex justify-between text-sm mb-1">
                <span className="font-medium">{label}</span>
                <span className="text-gray-500">
                    {count} ({percent}%)
                </span>
            </div>
            <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${percent}%`, backgroundColor: color }}
                />
            </div>
        </div>
    );
};

export default function StatisticsPage() {
    const [records, setRecords] = useState<DetectionRecord[]>([]);

    const refresh = async () => setRecords(await loadRecords());

    useEffect(() => {
        refresh();
        const interval = setInterval(refresh, 2000);
        return () => clearInterval(interval);
    }, []);

    const total = records.length;

    const genderCounts: Record<string, number> = {};
    const satisfactionCounts: Record<string, number> = {};
    for (const r of records) {
        genderCounts[r.gender] = (genderCounts[r.gender] ?? 0) + 1;
        satisfactionCounts[r.satisfaction] = (satisfactionCounts[r.satisfaction] ?? 0) + 1;
    }

    // Sắp xếp theo ID mới nhất (ID lớn hơn sẽ nằm trên cùng), bỏ qua timestamp
    const recent = [...records].sort((a, b) => b.id - a.id).slice(0, 20);

    const handleClear = async () => {
        if (confirm('Xoá toàn bộ dữ liệu thống kê?')) {
            await clearRecords();
            refresh();
        }
    };

    return (
        <DashboardLayout>
            <div className="flex flex-col gap-6">
                <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold">Thống kê & Báo cáo</h2>
                    <button
                        onClick={handleClear}
                        className="text-sm text-red-500 border border-dashed border-red-300 rounded-lg px-3 py-1 hover:bg-red-50"
                    >
                        Xoá dữ liệu
                    </button>
                </div>

                {/* Tổng quan */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                        <div className="text-xs text-gray-400 mb-1">Tổng số người đã nhận diện</div>
                        <div className="text-3xl font-bold text-blue-600">{total}</div>
                    </div>
                    <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                        <div className="text-xs text-gray-400 mb-1">Hài lòng</div>
                        <div className="text-3xl font-bold text-green-500">
                            {satisfactionCounts['Satisfy'] ?? 0}
                        </div>
                    </div>
                    <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                        <div className="text-xs text-gray-400 mb-1">Bình thường</div>
                        <div className="text-3xl font-bold text-yellow-500">
                            {satisfactionCounts['Neutral'] ?? 0}
                        </div>
                    </div>
                    <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                        <div className="text-xs text-gray-400 mb-1">Không hài lòng</div>
                        <div className="text-3xl font-bold text-red-500">
                            {satisfactionCounts['Not-satisfy'] ?? 0}
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Tỷ lệ giới tính */}
                    <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                        <div className="font-semibold text-sm mb-3">Tỷ lệ giới tính</div>
                        {Object.keys(genderCounts).length === 0 && (
                            <div className="text-sm text-gray-400">Chưa có dữ liệu</div>
                        )}
                        {Object.entries(genderCounts).map(([label, count]) => (
                            <StatBar
                                key={label}
                                label={label}
                                count={count}
                                total={total}
                                color={GENDER_COLORS[label] ?? '#9ca3af'}
                            />
                        ))}
                    </div>

                    {/* Tỷ lệ mức hài lòng */}
                    <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                        <div className="font-semibold text-sm mb-3">Tỷ lệ mức độ hài lòng</div>
                        {Object.keys(satisfactionCounts).length === 0 && (
                            <div className="text-sm text-gray-400">Chưa có dữ liệu</div>
                        )}
                        {['Satisfy', 'Neutral', 'Not-satisfy'].map((label) => (
                            <StatBar
                                key={label}
                                label={label}
                                count={satisfactionCounts[label] ?? 0}
                                total={total}
                                color={SATISFACTION_COLORS[label]}
                            />
                        ))}
                    </div>
                </div>

                {/* Bảng lịch sử gần đây */}
                <div className="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
                    <div className="font-semibold text-sm mb-3">Lịch sử nhận diện gần nhất</div>
                    {recent.length === 0 ? (
                        <div className="text-sm text-gray-400">Chưa có dữ liệu</div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                <tr className="text-left text-gray-400 border-b border-gray-100">
                                    <th className="py-2 pr-4">ID</th>
                                    <th className="py-2 pr-4">Giới tính</th>
                                    <th className="py-2 pr-4">Mức hài lòng</th>
                                </tr>
                                </thead>
                                <tbody>
                                {recent.map((r) => (
                                    <tr key={r.id} className="border-b border-gray-50">
                                        <td className="py-2 pr-4">#{r.id}</td>
                                        <td className="py-2 pr-4">
                                            {r.gender} ({r.genderPercent}%)
                                        </td>
                                        <td className="py-2 pr-4">
                                            <span
                                                className="px-2 py-0.5 rounded-full text-xs font-medium text-white"
                                                style={{
                                                    backgroundColor: SATISFACTION_COLORS[r.satisfaction] ?? '#9ca3af',
                                                }}
                                            >
                                              {r.satisfaction} ({r.satisfactionPercent}%)
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
        </DashboardLayout>
    );
}