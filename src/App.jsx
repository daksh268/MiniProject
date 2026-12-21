import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}
import { AuthProvider, roleHomePath, useAuth } from './lib/auth.jsx';

import PublicHome from './pages/PublicHome.jsx';
import CampaignDetail from './pages/CampaignDetail.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';

import DonorPortal from './pages/donor/DonorPortal.jsx';
import VolunteerPortal from './pages/volunteer/VolunteerPortal.jsx';
import StaffPortal from './pages/staff/StaffPortal.jsx';

import AdminDashboard from './pages/admin/AdminDashboard.jsx';
import AdminCampaigns from './pages/admin/AdminCampaigns.jsx';
import AdminDonations from './pages/admin/AdminDonations.jsx';
import AdminVolunteers from './pages/admin/AdminVolunteers.jsx';
import AdminBeneficiaries from './pages/admin/AdminBeneficiaries.jsx';
import AdminExpenses from './pages/admin/AdminExpenses.jsx';
import AdminSystem from './pages/admin/AdminSystem.jsx';

/**
 * Client-side RBAC route guard (paired with strict server-side authorization middleware).
 */
function ProtectedRoute({ allowedRoles, children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas text-sm font-medium text-muted">
        Verifying session...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={roleHomePath(user.role)} replace />;
  }
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ScrollToTop />
        <Routes>
          {/* Public Portal */}
          <Route path="/" element={<PublicHome />} />
          <Route path="/campaigns/:id" element={<CampaignDetail />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Donor Portal */}
          <Route
            path="/donor"
            element={
              <ProtectedRoute allowedRoles={['donor']}>
                <DonorPortal />
              </ProtectedRoute>
            }
          />

          {/* Volunteer Portal */}
          <Route
            path="/volunteer"
            element={
              <ProtectedRoute allowedRoles={['volunteer']}>
                <VolunteerPortal />
              </ProtectedRoute>
            }
          />

          {/* Coordinator / Staff Management View */}
          <Route
            path="/staff"
            element={
              <ProtectedRoute allowedRoles={['staff']}>
                <StaffPortal />
              </ProtectedRoute>
            }
          />

          {/* Admin Web Dashboard */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/campaigns"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminCampaigns />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/donations"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminDonations />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/volunteers"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminVolunteers />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/beneficiaries"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminBeneficiaries />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/expenses"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminExpenses />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/system"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminSystem />
              </ProtectedRoute>
            }
          />

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
