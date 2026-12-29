import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  HandHeart,
  HeartHandshake,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
  Users,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo.jsx';
import { roleHomePath, useAuth } from '../lib/auth.jsx';

const DEMO_ROLES = [
  {
    role: 'admin',
    title: 'NGO Admin',
    email: 'admin@sevabridge.org',
    phone: '+91 98220 11234',
    pass: 'Admin@123',
    icon: ShieldCheck,
    desc: 'Full CRUD, ledger, expenses, backups',
  },
  {
    role: 'donor',
    title: 'Donor',
    email: 'donor@sevabridge.org',
    phone: '+91 98111 44556',
    pass: 'Donor@123',
    icon: HandHeart,
    desc: 'Donate, 80G receipts & impact tracking',
  },
  {
    role: 'volunteer',
    title: 'Volunteer',
    email: 'volunteer@sevabridge.org',
    phone: '+91 99230 55441',
    pass: 'Volunteer@123',
    icon: Users,
    desc: 'Drives, tasks, hours & certificates',
  },
  {
    role: 'staff',
    title: 'Coordinator / Staff',
    email: 'staff@sevabridge.org',
    phone: '+91 98220 22345',
    pass: 'Staff@123',
    icon: HeartHandshake,
    desc: 'Field aid logs & event attendance',
  },
];

export default function LoginPage() {
  const { sendOtp, loginVerified } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [otpSent, setOtpSent] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [sendingOtp, setSendingOtp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const hint = location.state?.hint;

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleSendEmailOtp = async () => {
    setError('');
    const targetEmail = email.trim();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setError('Please enter a valid registered email address first.');
      return;
    }
    setSendingOtp(true);
    try {
      const res = await sendOtp(targetEmail, 'login');
      setOtpSent(res);
      setOtpCode('');
      setCooldown(res.cooldownSeconds || 30);
    } catch (err) {
      setError(err.message);
      if (err.data?.retryAfter) setCooldown(err.data.retryAfter);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!phone.trim() || phone.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    if (!otpSent) {
      setError('Please click "Send OTP" next to your email address to verify it.');
      return;
    }
    if (otpCode.trim().length !== 6) {
      setError('Please enter the 6-digit OTP sent to your email.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await loginVerified({
        phone: phone.trim(),
        email: email.trim(),
        code: otpCode.trim(),
        password,
      });
      navigate(roleHomePath(user.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const quickFill = (demo) => {
    setError('');
    setPhone(demo.phone);
    setEmail(demo.email);
    setPassword(demo.pass);
    setOtpSent(null);
    setOtpCode('');
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left Narrative Panel */}
      <div className="hidden flex-col justify-between bg-gradient-to-br from-brand-900 via-brand-800 to-brand-700 p-10 text-white lg:col-span-5 lg:flex">
        <Link to="/">
          <BrandLogo light size="lg" />
        </Link>
        <div>
          <h1 className="font-display text-4xl font-semibold leading-tight">
            One platform. Four role-secured portals.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-brand-100">
            Protected multi-factor sign-in checks your registered mobile number, email OTP verification code, and password before granting access to your role dashboard.
          </p>
          <div className="mt-8 space-y-3 text-sm">
            <div className="flex items-center gap-2.5 text-brand-100">
              <Smartphone className="h-4 w-4 text-warm-200" />
              Registered mobile number verification
            </div>
            <div className="flex items-center gap-2.5 text-brand-100">
              <Mail className="h-4 w-4 text-warm-200" />
              Email OTP verification with 5-minute expiry
            </div>
            <div className="flex items-center gap-2.5 text-brand-100">
              <Lock className="h-4 w-4 text-warm-200" />
              bcrypt hashed password &amp; signed JWT sessions
            </div>
            <div className="flex items-center gap-2.5 text-brand-100">
              <ShieldCheck className="h-4 w-4 text-warm-200" />
              Immutable donation ledger protected by SQL triggers
            </div>
          </div>
        </div>
        <p className="text-xs text-brand-200">
          VTS NGO • Secure Role-Based Login (FR-1.1 / FR-1.2)
        </p>
      </div>

      {/* Right Unified Login Form */}
      <div className="flex flex-col justify-center bg-canvas px-4 py-10 sm:px-8 lg:col-span-7 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-6 lg:hidden">
            <Link to="/">
              <BrandLogo />
            </Link>
          </div>

          <h2 className="font-display text-3xl font-semibold text-ink">Sign in to your portal</h2>
          <p className="mt-1.5 text-sm text-muted">
            Enter your mobile number, verify your email with OTP, and enter your password.
          </p>

          {hint && (
            <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-xs font-medium text-brand-900">
              {hint}
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="card mt-6 space-y-4 p-6">
            {/* 1. Mobile Number */}
            <div>
              <label htmlFor="login-phone" className="label-text">Mobile Number</label>
              <div className="relative">
                <Smartphone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  id="login-phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  className="input-field pl-9"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98111 44556"
                />
              </div>
            </div>

            {/* 2. Email Address + Inline Send OTP */}
            <div>
              <label htmlFor="login-email" className="label-text">
                Email Address (Verify with OTP)
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    className="input-field pl-9"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (otpSent) {
                        setOtpSent(null);
                        setOtpCode('');
                      }
                    }}
                    placeholder="you@example.com"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSendEmailOtp}
                  disabled={sendingOtp || (Boolean(otpSent) && cooldown > 0)}
                  className="btn-secondary shrink-0 whitespace-nowrap !px-3.5 text-xs"
                >
                  {sendingOtp
                    ? 'Sending...'
                    : otpSent
                    ? cooldown > 0
                      ? `Resend (${cooldown}s)`
                      : 'Resend OTP'
                    : 'Send OTP'}
                </button>
              </div>
            </div>

            {/* 3. Inline 6-Digit Email OTP */}
            {otpSent && (
              <div className="space-y-2.5 rounded-2xl border border-emerald-200 bg-emerald-50/75 p-4">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  OTP sent to {otpSent.maskedTarget} (Email)
                </p>
                {otpSent.demoOtp && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <span className="font-semibold">Demo OTP:</span>{' '}
                    <button
                      type="button"
                      onClick={() => setOtpCode(otpSent.demoOtp)}
                      className="ml-1 rounded bg-white px-2 py-0.5 font-mono text-sm font-bold tracking-widest text-brand-900 ring-1 ring-amber-300 hover:bg-amber-100"
                      title="Click to autofill Demo OTP"
                    >
                      {otpSent.demoOtp}
                    </button>
                    <span className="ml-1.5 text-[10px] text-amber-800">
                      (click to fill — auto-hides once SMTP is set)
                    </span>
                  </div>
                )}
                <div>
                  <label htmlFor="login-otp" className="label-text">
                    Enter 6-Digit Email OTP
                  </label>
                  <input
                    id="login-otp"
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    autoFocus
                    className="input-field bg-white text-center font-mono text-lg font-bold tracking-[0.4em]"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                  />
                </div>
              </div>
            )}

            {/* 4. Password */}
            <div>
              <label htmlFor="login-password" className="label-text">Password</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  className="input-field pl-9 pr-10"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || !otpSent || otpCode.length !== 6}
              className="btn-primary w-full py-3"
            >
              {submitting ? 'Verifying & Signing In...' : 'Verify & Sign In'}
            </button>

            <p className="text-center text-xs text-muted">
              New to VTS NGO?{' '}
              <Link to="/register" className="font-semibold text-brand-700 hover:underline">
                Create a Donor or Volunteer account
              </Link>
            </p>
          </form>

          {/* Convenient Demo Role Cards */}
          <div className="mt-6">
            <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-muted">
              Quick Demo Credentials (autofills Mobile, Email &amp; Password)
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {DEMO_ROLES.map((d) => {
                const Icon = d.icon;
                return (
                  <button
                    key={d.role}
                    type="button"
                    onClick={() => quickFill(d)}
                    className="rounded-xl border border-line bg-white p-3 text-left transition-all hover:border-brand-400 hover:bg-brand-50/40"
                  >
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-brand-700" />
                      <span className="text-xs font-bold text-ink">{d.title}</span>
                    </div>
                    <p className="mt-1 truncate text-[11px] font-mono text-muted">{d.phone}</p>
                    <p className="truncate text-[10px] font-mono text-muted">{d.email}</p>
                    <p className="mt-0.5 text-[10px] text-muted">{d.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="mt-6 text-center text-xs">
            <Link to="/" className="font-semibold text-muted hover:text-brand-800">
              ← Return to Public Campaign Portal
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
