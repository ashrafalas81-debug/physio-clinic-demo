import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { AppointmentsPage } from './pages/AppointmentsPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { MoneyPage } from './pages/MoneyPage';
import { PatientDetailPage } from './pages/PatientDetailPage';
import { PatientReportPage } from './pages/PatientReportPage';
import { PatientsPage } from './pages/PatientsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SharedReportPage } from './pages/SharedReportPage';
import { TeamPage } from './pages/TeamPage';

export function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/r/:token" element={<SharedReportPage />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<AppLayout />}>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/patients" element={<PatientsPage />} />
              <Route path="/patients/:id" element={<PatientDetailPage />} />
              <Route path="/patients/:id/report" element={<PatientReportPage />} />
              <Route path="/appointments" element={<AppointmentsPage />} />
              <Route path="/money" element={<MoneyPage />} />
              <Route path="/team" element={<TeamPage />} />
              <Route path="/me" element={<ProfilePage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
