import DashboardLayout from '../components/DashboardLayout';
import SatisfactionDetection from '../components/models/SatisfactionDetection';

export default function Home() {
    return (
        <DashboardLayout>
            <SatisfactionDetection />
        </DashboardLayout>
    );
}