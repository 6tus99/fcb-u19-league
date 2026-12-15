import ActivityInbox from './ActivityInbox';
import React, { useEffect } from 'react';
import { useActivityAttention } from '../context/ActivityAttentionContext';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import LoadingSpinner from './LoadingSpinner';
import DashboardGate from './DashboardGate';

// Every user — whatever their role — lands on the fan view (the league home)
// when they log in. It is the default screen for everyone.
export function homeForRole() {
  return '/fan';
}

// The dashboard that a particular user has been ASSIGNED to. The "My
// dashboard" header button takes users here: admins control the league,
// managers edit their team, players see their club, etc.
export function dashboardForRole(role) {
  switch (role) {
    case 'admin':
      return '/admin';
    case 'official':
      return '/official';
    case 'commissioner':
      return '/commissioner/match-center';
    case 'manager':
      return '/manager';
    case 'player':
      return '/player';
    case 'editor':
      return '/editor/news';
    default:
      return '/fan';
  }
}

// Mounted only AFTER authorisation and PIN verification. Locked-route visits
// never acknowledge the dot, and viewing does not mark database updates read.
function DashboardVisit({ children }) {
  const { beginDashboardVisit } = useActivityAttention();
  useEffect(() => beginDashboardVisit(), [beginDashboardVisit]);
  return children;
}

export default function ProtectedRoute({ roles, children }) {
  const { user, profile, loading } = useAuth();
  if (loading) return <LoadingSpinner message="Checking your session…" />;
  if (!user) return <Navigate to="/login" replace />;
  if (!profile) return <LoadingSpinner message="Loading your profile…" />;
  if (roles && !roles.includes(profile.role)) return <Navigate to={homeForRole(profile.role)} replace />;
  // Role authorisation first, then password verification, before mounting
  // any dashboard page. The outer signed-in/public layout remains PIN-free.
  return roles ? <DashboardGate><DashboardVisit><ActivityInbox channel="dashboard" roleHome={dashboardForRole(profile.role)} />{children}</DashboardVisit></DashboardGate> : children;
}
