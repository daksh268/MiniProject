import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Menu, X, LayoutDashboard, LogOut } from 'lucide-react';
import BrandLogo from './BrandLogo.jsx';
import { roleHomePath, useAuth } from '../lib/auth.jsx';

export default function PublicNavbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/');
    setOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line/80 bg-canvas/90 backdrop-blur-md no-print">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <Link to="/" className="shrink-0">
          <BrandLogo />
        </Link>

        <nav className="hidden items-center gap-6 lg:flex">
          <a href="/#campaigns" className="whitespace-nowrap text-sm font-medium text-muted transition-colors hover:text-brand-800">
            Campaigns
          </a>
          <a href="/#impact" className="whitespace-nowrap text-sm font-medium text-muted transition-colors hover:text-brand-800">
            Impact
          </a>
          <a href="/#events" className="whitespace-nowrap text-sm font-medium text-muted transition-colors hover:text-brand-800">
            Volunteer Drives
          </a>
          <a href="/#transparency" className="whitespace-nowrap text-sm font-medium text-muted transition-colors hover:text-brand-800">
            Transparency
          </a>
        </nav>

        <div className="hidden items-center gap-2.5 lg:flex">
          {user ? (
            <>
              <Link to={roleHomePath(user.role)} className="btn-primary">
                <LayoutDashboard className="h-4 w-4" />
                My Portal
              </Link>
              <button onClick={handleLogout} className="btn-ghost" title="Sign out">
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="btn-ghost whitespace-nowrap font-semibold text-ink">
                Sign In
              </Link>
              <Link to="/register" className="btn-secondary whitespace-nowrap">
                Join Us
              </Link>
              <Link to="/login" className="btn-warm whitespace-nowrap">
                Donate Now
              </Link>
            </>
          )}
        </div>

        <button
          onClick={() => setOpen((v) => !v)}
          className="rounded-xl border border-line bg-white p-2 text-ink lg:hidden"
          aria-label="Toggle navigation menu"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-line bg-white px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-3">
            <a href="/#campaigns" onClick={() => setOpen(false)} className="text-sm font-medium text-ink">
              Campaigns
            </a>
            <a href="/#impact" onClick={() => setOpen(false)} className="text-sm font-medium text-ink">
              Impact Updates
            </a>
            <a href="/#events" onClick={() => setOpen(false)} className="text-sm font-medium text-ink">
              Volunteer Drives
            </a>
            <div className="mt-2 flex flex-col gap-2 border-t border-line pt-3">
              {user ? (
                <>
                  <Link to={roleHomePath(user.role)} onClick={() => setOpen(false)} className="btn-primary w-full">
                    Open {user.role.charAt(0).toUpperCase() + user.role.slice(1)} Portal
                  </Link>
                  <button onClick={handleLogout} className="btn-secondary w-full">
                    Sign Out
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" onClick={() => setOpen(false)} className="btn-primary w-full">
                    Role-Based Login
                  </Link>
                  <Link to="/register" onClick={() => setOpen(false)} className="btn-secondary w-full">
                    Register as Donor / Volunteer
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
