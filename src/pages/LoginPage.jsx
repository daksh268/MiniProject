import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  HandHeart,
  HeartHandshake,
  KeyRound,
  Lock,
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
  const { login, sendOtp, loginWithOtp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // OTP Login state (mobile number or email)
  const [identifier, setIdentifier] = useState('');
  const [otpSent, setOtpSent] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [otpSubmitting, setOtpSubmitting] = useState(false);

  // Password Login state (shown on the same page below OTP)
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [pwSubmitting, setPwSubmitting] = useState(false);

  const [error, setError] = useState('');
  const hint = location.state?.hint;

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleSendOtp = async (e) => {
    e?.preventDefault();
    setError('');
    if (!identifier.trim()) {
      setError('Enter your registered mobile number or email address.');
      return;
    }
    setOtpSubmitting(true);
    try {
      const res = await sendOtp(identifier.trim(), 'login');
      setOtpSent(res);
      setOtpCode('');
      setCooldown(res.cooldownSeconds || 30);
    } catch (err) {
      setError(err.message);
      if (err.data?.retryAfter) setCooldown(err.data.retryAfter);
    } finally {
      setOtpSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    setOtpSubmitting(true);
    try {
      const user = await loginWithOtp(identifier.trim(), otpCode.trim());
      navigate(roleHomePath(user.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setOtpSubmitting(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setPwSubmitting(true);
    try {
      const user = await login(email, password);
      navigate(roleHomePath(user.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setPwSubmitting(false);
    }
  };

  const quickFill = (demo) => {
    setError('');
    setIdentifier(demo.phone); // Autofill mobile number for OTP login!
    setOtpSent(null);
    setOtpCode('');
    setEmail(demo.email);
    setPassword(demo.pass);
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
            Log in quickly using an OTP sent to your mobile number (or email), or use your email and password right on the same page.
          </p>
          <div className="mt-8 space-y-3 text-sm">
            <div className="flex items-center gap-2.5 text-brand-100">
              <Smartphone className="h-4 w-4 text-warm-200" />
              Mobile number &amp; Email OTP with 5-minute expiry
            </div>
            <div className="flex items-center gap-2.5 text-brand-100">
              <Lock className="h-4 w-4 text-warm-200" />
              bcrypt hashed credentials &amp; signed JWT sessions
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

      {/* Right Unified Login Panel (OTP + Password both visible on the same page) */}
      <div className="flex flex-col justify-center bg-canvas px-4 py-10 sm:px-8 lg:col-span-7 lg:px-16">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-6 lg:hidden">
            <Link to="/">
              <BrandLogo />
            </Link>
          </div>

          <h2 className="font-display text-3xl font-semibold text-ink">Sign in to your portal</h2>
          <p className="mt-1.5 text-sm text-muted">
            Use OTP on your mobile number / email, or sign in with your password below.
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

          <div className="card mt-6 p-6">
            {/* Section 1: OTP Login */}
            <div>
              <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-brand-900">
                <KeyRound className="h-4 w-4 text-warm-600" />
                Login with OTP (Mobile Number / Email)
              </h3>

              <form onSubmit={otpSent ? handleVerifyOtp : handleSendOtp} className="space-y-3.5">
                <div>
                  <label htmlFor="login-identifier" className="label-text">
                    Mobile Number or Email
                  </label>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Smartphone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                      <input
                        id="login-identifier"
                        type="text"
                        required
                        autoComplete="tel"
                        className="input-field pl-9"
                        value={identifier}
                        onChange={(e) => {
                          setIdentifier(e.target.value);
                          if (otpSent) {
                            setOtpSent(null);
                            setOtpCode('');
                          }
                        }}
                        placeholder="+91 98111 44556 or email"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={otpSubmitting || (Boolean(otpSent) && cooldown > 0)}
                      className="btn-secondary shrink-0 whitespace-nowrap !px-3.5 text-xs"
                    >
                      {otpSubmitting && !otpSent
                        ? 'Sending...'
                        : otpSent
                        ? cooldown > 0
                          ? `${cooldown}s`
                          : 'Resend'
                        : 'Send OTP'}
                    </button>
                  </div>
                </div>

                {otpSent && (
                  <>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900">
                      <p className="flex items-center gap-1.5 font-semibold">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                        OTP sent to {otpSent.maskedTarget} ({otpSent.channel === 'mobile' ? 'Mobile SMS' : 'Email'})
                      </p>
                    </div>

                    {otpSent.demoOtp && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                        <p className="font-semibold">
                          Demo Preview (no SMS / SMTP key configured)
                        </p>
                        <p className="mt-1">
                          OTP:{' '}
                          <button
                            type="button"
                            onClick={() => setOtpCode(otpSent.demoOtp)}
                            className="rounded bg-white px-2 py-0.5 font-mono text-sm font-bold tracking-widest text-brand-900 ring-1 ring-amber-300 hover:bg-amber-100"
                            title="Click to autofill OTP"
                          >
                            {otpSent.demoOtp}
                          </button>
                          <span className="ml-1.5 text-[10px] text-amber-800">(click to fill)</span>
                        </p>
                      </div>
                    )}

                    <div>
                      <label htmlFor="login-otp" className="label-text">6-Digit OTP</label>
                      <input
                        id="login-otp"
                        type="text"
                        inputMode="numeric"
                        pattern="\d{6}"
                        maxLength={6}
                        required
                        autoFocus
                        className="input-field text-center font-mono text-lg font-bold tracking-[0.4em]"
                        value={otpCode}
                        onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="••••••"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={otpSubmitting || otpCode.length !== 6}
                      className="btn-warm w-full py-2.5"
                    >
                      {otpSubmitting ? 'Verifying OTP...' : 'Verify OTP & Sign In'}
                    </button>
                  </>
                )}
              </form>
            </div>

            {/* Divider */}
            <div className="my-5 flex items-center gap-3">
              <div className="h-px flex-1 bg-line" />
              <span className="text-[10px] font-bold uppercase tracking-widest text-muted">
                Or Login with Password
              </span>
              <div className="h-px flex-1 bg-line" />
            </div>

            {/* Section 2: Password Login */}
            <form onSubmit={handlePasswordSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="login-email" className="label-text">Email Address</label>
                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="email"
                  className="input-field"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <label htmlFor="login-password" className="label-text">Password</label>
                <input
                  id="login-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  className="input-field"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
              </div>
              <button type="submit" disabled={pwSubmitting} className="btn-primary w-full py-2.5">
                {pwSubmitting ? 'Verifying Credentials...' : 'Sign In with Password'}
              </button>
            </form>

            <p className="mt-4 text-center text-xs text-muted">
              New to VTS NGO?{' '}
              <Link to="/register" className="font-semibold text-brand-700 hover:underline">
                Create a Donor or Volunteer account
              </Link>
            </p>
          </div>

          {/* Convenient Demo Role Cards */}
          <div className="mt-6">
            <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-muted">
              Quick Demo Credentials (autofills both OTP &amp; Password)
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
