
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

import Login from './pages/auth/Login.jsx';
import Register from './pages/auth/Register.jsx';
import RegisterNgo from './pages/auth/RegisterNgo.jsx';
import ForgotPassword from './pages/auth/ForgotPassword.jsx';
import ResetPassword from './pages/auth/ResetPassword.jsx';

import Landing from './pages/public/Landing.jsx';
import NgoDirectory from './pages/public/NgoDirectory.jsx';
import NgoProfile from './pages/public/NgoProfile.jsx';
import NotFound from './pages/public/NotFound.jsx';

import DonorOverview from './pages/donor/DonorOverview.jsx';
import DonorDonate from './pages/donor/DonorDonate.jsx';
import DonorDonations from './pages/donor/DonorDonations.jsx';
import DonorHistory from './pages/donor/DonorHistory.jsx';

import ProtectedRoute, { GuestOnly } from './components/ProtectedRoute.jsx';

function AppRoutes() {
  return (
    <Routes>
      {/* Public pages */}
      <Route path="/" element={<Landing />} />
      <Route path="/ngos" element={<NgoDirectory />} />
      <Route path="/ngos/:id" element={<NgoProfile />} />

      {/* Authentication */}
      <Route path="/login" element={
        <GuestOnly><Login /></GuestOnly>
      } />

      <Route path="/register" element={
        <GuestOnly><Register /></GuestOnly>
      } />

      <Route path="/register/ngo" element={
        <GuestOnly><RegisterNgo /></GuestOnly>
      } />

      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* Donor dashboard */}
      <Route path="/donor/overview" element={
        <ProtectedRoute roles={['donor']}>
          <DonorOverview />
        </ProtectedRoute>
      } />

      <Route path="/donor/donate" element={
        <ProtectedRoute roles={['donor']}>
          <DonorDonate />
        </ProtectedRoute>
      } />

      <Route path="/donor/donations" element={
        <ProtectedRoute roles={['donor']}>
          <DonorDonations />
        </ProtectedRoute>
      } />

      <Route path="/donor/history" element={
        <ProtectedRoute roles={['donor']}>
          <DonorHistory />
        </ProtectedRoute>
      } />

      {/* Fallback */}
      <Route path="/404" element={<NotFound />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  );
}
