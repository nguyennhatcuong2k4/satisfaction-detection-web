import { ReactNode, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';

const NavItem = ({
                     icon,
                     label,
                     href,
                     active,
                     onClick,
                 }: {
    icon: ReactNode;
    label: string;
    href: string;
    active?: boolean;
    onClick?: () => void;
}) => (
    <Link
        href={href}
        onClick={onClick}
        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition
      ${
            active
                ? 'bg-blue-50 text-blue-600 border border-blue-200'
                : 'text-gray-500 border border-dashed border-gray-200 hover:bg-gray-50'
        }`}
    >
        {icon}
        <span>{label}</span>
    </Link>
);

export default function DashboardLayout({ children }: { children: ReactNode }) {
    const router = useRouter();
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);

    return (
        <div className="min-h-screen bg-gray-50 flex font-sans text-gray-800 relative overflow-hidden">
            {/* Overlay cho Mobile: Hiển thị mờ nền khi mở Sidebar */}
            {isSidebarOpen && (
                <div
                    className="fixed inset-0 bg-black/30 z-40 md:hidden transition-opacity"
                    onClick={() => setIsSidebarOpen(false)}
                />
            )}

            {/* Sidebar: Ẩn đi trên Mobile, cố định ở bên trái. Hiển thị bình thường trên Desktop (md) */}
            <aside
                className={`fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-gray-100 flex flex-col p-4 transform transition-transform duration-300 ease-in-out md:relative md:translate-x-0 ${
                    isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
                }`}
            >
                <div className="flex items-center justify-between px-2 py-3 mb-4">
                    <div className="flex items-center gap-2">
                        <div className="w-9 h-9 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold shrink-0">
                            AI
                        </div>
                        <div>
                            <div className="font-bold text-sm leading-tight">VisionAI</div>
                            <div className="text-xs text-gray-400 leading-tight">Hệ thống Phân tích</div>
                        </div>
                    </div>
                    {/* Nút đóng Sidebar trên Mobile */}
                    <button
                        className="md:hidden text-gray-400 hover:text-gray-600 p-1"
                        onClick={() => setIsSidebarOpen(false)}
                    >
                        ✕
                    </button>
                </div>

                <nav className="flex flex-col gap-2">
                    <NavItem
                        icon={<span>👤</span>}
                        label="Nhận diện khuôn mặt"
                        href="/"
                        active={router.pathname === '/'}
                        onClick={() => setIsSidebarOpen(false)} // Đóng menu khi click trên mobile
                    />
                    <NavItem
                        icon={<span>📊</span>}
                        label="Thống kê & Báo cáo"
                        href="/statistics"
                        active={router.pathname === '/statistics'}
                        onClick={() => setIsSidebarOpen(false)}
                    />
                </nav>
            </aside>

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col min-w-0 h-screen overflow-y-auto">
                <header className="flex items-center justify-between px-4 md:px-8 py-4 bg-gray-50 border-b border-gray-200 md:border-none sticky top-0 z-30">
                    <div className="flex items-center gap-3">
                        {/* Nút Hamburger menu để mở Sidebar trên Mobile */}
                        <button
                            className="md:hidden p-2 -ml-2 text-gray-600 rounded-lg hover:bg-gray-200 focus:outline-none"
                            onClick={() => setIsSidebarOpen(true)}
                        >
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                            </svg>
                        </button>
                        <h1 className="text-lg md:text-xl font-bold text-blue-700 line-clamp-1">
                            Hệ thống nhận diện gương mặt
                        </h1>
                    </div>
                    <div className="flex items-center gap-2 pl-2">
            <span className="flex items-center gap-1 text-[10px] md:text-xs text-green-600 font-medium whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
              <span className="hidden sm:inline">TRỰC TUYẾN</span>
              <span className="sm:hidden">ONLINE</span>
            </span>
                    </div>
                </header>

                {/* Nội dung trang */}
                <main className="flex-1 px-4 md:px-8 pb-8 pt-4">
                    {children}
                </main>
            </div>
        </div>
    );
}