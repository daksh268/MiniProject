import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  CalendarHeart,
  DatabaseBackup,
  ExternalLink,
  HandHeart,
  HeartHandshake,
  LogOut,
  Menu,
  Megaphone,
  ReceiptIndianRupee,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import BrandLogo from './BrandLogo.jsx';
import Badge from './Badge.jsx';
import { roleLabel, useAuth } from '../lib/auth.jsx';

const NAV_BY_ROLE = {
  admin: [
    { to: '/admin', label: 'Analytics Overview', icon: BarChart3, end: true },
    { to: '/admin/campaigns', label: 'Campaigns', icon: Megaphone },
    { to: '/admin/donations', label: 'Donation Ledger', icon: ReceiptIndianRupee },
    { to: '/admin/volunteers', label: 'Volunteers & Events', icon: CalendarHeart },
    { to: '/admin/beneficiaries', label: 'Beneficiaries & Aid', icon: HeartHandshake },
    { to: '/admin/expenses', label: 'Expenses & Audit', icon: Wallet },
    { to: '/admin/system', label: 'Staff, Audit & Backups', icon: DatabaseBackup },
  ],
  donor: [
    { to: '/donor', label: 'Donor Portal', icon: HandHeart, end: true },
  ],
  volunteer: [
    { to: '/volunteer', label: 'Volunteer Portal', icon: Users, end: true },
  ],
  staff: [
    { to: '/staff', label: 'Field Coordinator View', icon: ShieldCheck, end: true },
  ],
};

export default function Layout({ title, subtitle, actions, children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = NAV_BY_ROLE[user?.role] || [];

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const SidebarContent = (
    <div className="flex h-full flex-col bg-brand-900 text-white">
      <div className="flex items-center justify-between px-5 py-5">
        <Link to="/" onClick={() => setSidebarOpen(false)}>
          <BrandLogo light />
        </Link>
        <button
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg p-1.5 text-brand-100 hover:bg-white/10 lg:hidden"
          aria-label="Close sidebar"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="mx-4 mb-4 rounded-xl bg-white/10 p-3.5 ring-1 ring-white/10">
        <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
        <p className="truncate text-xs text-brand-200">{user?.email}</p>
        <div className="mt-2">
          <Badge status={user?.role} className="!border-white/25 !bg-white/15 !text-white">
            {roleLabel(user?.role)}
          </Badge>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-1">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-white text-brand-900 shadow-sm'
                    : 'text-brand-100 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-white/10 p-3 space-y-1">
        <Link
          to="/"
          className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-brand-100 transition-colors hover:bg-white/10 hover:text-white"
        >
          <ExternalLink className="h-4 w-4" />
          Public Portal
        </Link>
        <button
          onClick={handleLogout}
          className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-brand-100 transition-colors hover:bg-rose-500/20 hover:text-rose-100"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-canvas">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block no-print sticky top-0 h-screen">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div
            className="fixed inset-0 bg-brand-900/50 backdrop-blur-[1px]"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] shadow-2xl">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-canvas/95 backdrop-blur-md no-print">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                onClick={() => setSidebarOpen(true)}
                className="rounded-xl border border-line bg-white p-2 text-ink lg:hidden"
                aria-label="Open navigation"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate font-display text-xl font-semibold text-ink sm:text-2xl">
                  {title}
                </h1>
                {subtitle && <p className="truncate text-xs text-muted sm:text-sm">{subtitle}</p>}
              </div>
            </div>
            {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 print-surface">
          {children}
        </main>
      </div>
    </div>
  );
}
