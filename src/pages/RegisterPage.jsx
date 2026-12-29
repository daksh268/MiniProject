import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  HandHeart,
  Mail,
  Users,
  XCircle,
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo.jsx';
import { roleHomePath, useAuth } from '../lib/auth.jsx';

export default function RegisterPage() {
  const [params] = useSearchParams();
  const initialRole = params.get('role') === 'volunteer' ? 'volunteer' : 'donor';
  const { sendOtp, registerWithOtp } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState(initialRole);
  const [otpSent, setOtpSent] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    password: '',
    confirmPassword: '',
    skills: '',
    availability: '',
    interests: '',
    bio: '',
  });
  const [error, setError] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const passwordsMatch =
    Boolean(form.confirmPassword) && form.password === form.confirmPassword;
  const passwordsMismatch =
    Boolean(form.confirmPassword) && form.password !== form.confirmPassword;

  const handleSendEmailOtp = async () => {
    setError('');
    const targetEmail = form.email.trim();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      setError('Please enter a valid email address first to receive the verification OTP.');
      return;
    }
    setSendingOtp(true);
    try {
      const res = await sendOtp(targetEmail, 'register');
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

    if (!form.email.trim()) {
      setError('Email address is required.');
      return;
    }
    if (!otpSent) {
      setError('Please click "Send OTP" next to your email address to verify it first.');
      return;
    }
    if (otpCode.trim().length !== 6) {
      setError('Please enter the 6-digit OTP sent to your email address.');
      return;
    }
    if (
      form.password.length < 8 ||
      !/[A-Za-z]/.test(form.password) ||
      !/[0-9]/.test(form.password)
    ) {
      setError('Password must be at least 8 characters and contain both letters and numbers.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const user = await registerWithOtp({
        identifier: form.email.trim(),
        code: otpCode.trim(),
        name: form.name.trim(),
        role,
        phone: form.phone.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        skills: form.skills,
        availability: form.availability,
        interests: form.interests,
        bio: form.bio,
      });
      navigate(roleHomePath(user.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas px-4 py-10 sm:px-6">
      <div className="mx-auto max-w-xl">
        <div className="mb-6 flex items-center justify-between">
          <Link to="/">
            <BrandLogo />
          </Link>
          <Link to="/login" className="text-sm font-semibold text-brand-700 hover:underline">
            Already registered? Sign In
          </Link>
        </div>

        <div className="card p-6 sm:p-8">
          <h1 className="font-display text-2xl font-semibold text-ink sm:text-3xl">
            Join VTS NGO
          </h1>
          <p className="mt-1 text-sm text-muted">
            Verify your email with a 6-digit OTP and set a strong password to create your account.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setRole('donor')}
              className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-all ${
                role === 'donor'
                  ? 'border-brand-700 bg-brand-50 ring-1 ring-brand-700'
                  : 'border-line bg-white hover:border-brand-300'
              }`}
            >
              <HandHeart className={`h-5 w-5 ${role === 'donor' ? 'text-brand-700' : 'text-muted'}`} />
              <span className="mt-2 text-sm font-bold text-ink">Donor</span>
              <span className="text-xs text-muted">Contribute &amp; get 80G receipts</span>
            </button>

            <button
              type="button"
              onClick={() => setRole('volunteer')}
              className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-all ${
                role === 'volunteer'
                  ? 'border-brand-700 bg-brand-50 ring-1 ring-brand-700'
                  : 'border-line bg-white hover:border-brand-300'
              }`}
            >
              <Users className={`h-5 w-5 ${role === 'volunteer' ? 'text-brand-700' : 'text-muted'}`} />
              <span className="mt-2 text-sm font-bold text-ink">Volunteer</span>
              <span className="text-xs text-muted">Join drives &amp; earn certificates</span>
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm text-rose-800">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="reg-name" className="label-text">Full Name</label>
                <input
                  id="reg-name"
                  required
                  className="input-field"
                  value={form.name}
                  onChange={set('name')}
                  placeholder="Aarav Mehta"
                />
              </div>
              <div>
                <label htmlFor="reg-phone" className="label-text">Mobile Number</label>
                <input
                  id="reg-phone"
                  type="tel"
                  className="input-field"
                  value={form.phone}
                  onChange={set('phone')}
                  placeholder="+91 98XXX XXXXX"
                />
              </div>
            </div>

            {/* Email Address + Inline Send OTP */}
            <div>
              <label htmlFor="reg-email" className="label-text">
                Email Address (OTP Verification)
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    id="reg-email"
                    type="email"
                    required
                    className="input-field pl-9"
                    value={form.email}
                    onChange={(e) => {
                      set('email')(e);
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
                  className="btn-secondary shrink-0 whitespace-nowrap !px-4 text-xs"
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

            {/* Inline Email OTP Input */}
            {otpSent && (
              <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  Verification OTP sent to {otpSent.maskedTarget} (Email)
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
                  <label htmlFor="reg-otp" className="label-text">
                    Enter 6-Digit Email OTP
                  </label>
                  <input
                    id="reg-otp"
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

            {/* Password & Confirm Password */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="reg-password" className="label-text">
                  Password (min 8 chars)
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className="input-field pr-10"
                    value={form.password}
                    onChange={set('password')}
                    placeholder="Letters + numbers"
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

              <div>
                <label htmlFor="reg-confirm-password" className="label-text">
                  Confirm Password
                </label>
                <div className="relative">
                  <input
                    id="reg-confirm-password"
                    type={showConfirm ? 'text' : 'password'}
                    required
                    minLength={8}
                    autoComplete="new-password"
                    className={`input-field pr-10 ${
                      passwordsMismatch
                        ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                        : passwordsMatch
                        ? 'border-emerald-400 focus:border-emerald-500 focus:ring-emerald-500/20'
                        : ''
                    }`}
                    value={form.confirmPassword}
                    onChange={set('confirmPassword')}
                    placeholder="Re-enter password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted hover:text-ink"
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {passwordsMismatch && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-rose-700">
                    <XCircle className="h-3.5 w-3.5" /> Passwords do not match
                  </p>
                )}
                {passwordsMatch && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Passwords match
                  </p>
                )}
              </div>
            </div>

            {role === 'volunteer' && (
              <div className="space-y-4 rounded-2xl border border-brand-100 bg-brand-50/40 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-brand-800">
                  Volunteer Application Details (FR-4.1)
                </p>
                <div>
                  <label className="label-text">Skills</label>
                  <input required className="input-field" value={form.skills} onChange={set('skills')} placeholder="e.g., First Aid, Teaching, Logistics, Photography" />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="label-text">Availability</label>
                    <input required className="input-field" value={form.availability} onChange={set('availability')} placeholder="e.g., Weekends" />
                  </div>
                  <div>
                    <label className="label-text">Areas of Interest</label>
                    <input required className="input-field" value={form.interests} onChange={set('interests')} placeholder="Education, Healthcare, Relief" />
                  </div>
                </div>
                <div>
                  <label className="label-text">Short Bio / Motivation</label>
                  <textarea rows={2} className="input-field" value={form.bio} onChange={set('bio')} placeholder="Why would you like to volunteer with us?" />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={
                submitting ||
                !otpSent ||
                otpCode.length !== 6 ||
                passwordsMismatch
              }
              className="btn-primary w-full py-3"
            >
              {submitting
                ? 'Verifying & Creating Account...'
                : role === 'volunteer'
                ? 'Verify Email & Submit Application'
                : 'Verify Email & Create Donor Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
