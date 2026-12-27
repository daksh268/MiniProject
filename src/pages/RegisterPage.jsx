import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, HandHeart, KeyRound, Lock, Mail, Smartphone, Users } from 'lucide-react';
import BrandLogo from '../components/BrandLogo.jsx';
import { roleHomePath, useAuth } from '../lib/auth.jsx';

export default function RegisterPage() {
  const [params] = useSearchParams();
  const initialRole = params.get('role') === 'volunteer' ? 'volunteer' : 'donor';
  const { register, sendOtp, registerWithOtp } = useAuth();
  const navigate = useNavigate();

  const [mode, setMode] = useState('otp'); // 'otp' | 'password'
  const [role, setRole] = useState(initialRole);
  const [identifier, setIdentifier] = useState(''); // primary email OR mobile for OTP signup
  const [otpSent, setOtpSent] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    skills: '',
    availability: '',
    interests: '',
    bio: '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handlePasswordRegister = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await register({ ...form, role });
      navigate(roleHomePath(user.role), { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendOtp = async (e) => {
    e?.preventDefault();
    setError('');
    if (!form.name.trim() || form.name.trim().length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!identifier.trim()) {
      setError('Enter your email address or 10-digit mobile number.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await sendOtp(identifier.trim(), 'register');
      setOtpSent(res);
      setOtpCode('');
      setCooldown(res.cooldownSeconds || 30);
    } catch (err) {
      setError(err.message);
      if (err.data?.retryAfter) setCooldown(err.data.retryAfter);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyAndRegister = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const isEmailPrimary = identifier.includes('@');
      const user = await registerWithOtp({
        identifier: identifier.trim(),
        code: otpCode.trim(),
        name: form.name.trim(),
        role,
        email: isEmailPrimary ? '' : form.email.trim(),
        phone: isEmailPrimary ? form.phone.trim() : '',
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

  const isEmailPrimary = identifier.includes('@');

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
            Sign up using an OTP on your mobile number or email. Admin and Staff accounts are provisioned internally.
          </p>

          {/* Signup Mode Toggle */}
          <div className="mt-5 grid grid-cols-2 gap-1.5 rounded-xl bg-canvas p-1">
            <button
              type="button"
              onClick={() => {
                setMode('otp');
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
                mode === 'otp' ? 'bg-white text-brand-900 shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" /> OTP (Email / Mobile)
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('password');
                setError('');
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-all ${
                mode === 'password' ? 'bg-white text-brand-900 shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              <Lock className="h-3.5 w-3.5" /> Password
            </button>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={Boolean(otpSent)}
              onClick={() => setRole('donor')}
              className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-all disabled:opacity-70 ${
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
              disabled={Boolean(otpSent)}
              onClick={() => setRole('volunteer')}
              className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-all disabled:opacity-70 ${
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

          {mode === 'otp' && otpSent ? (
            <form onSubmit={handleVerifyAndRegister} className="mt-6 space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 px-4 py-3 text-xs text-emerald-900">
                <p className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  Verification OTP sent to {otpSent.maskedTarget} ({otpSent.channel === 'email' ? 'Email' : 'Mobile SMS'})
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(null);
                    setOtpCode('');
                    setError('');
                  }}
                  className="mt-1 text-[11px] font-semibold text-brand-700 hover:underline"
                >
                  Edit details or change email/mobile
                </button>
              </div>

              {otpSent.demoOtp && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
                  <p className="font-semibold">
                    Demo Preview Mode (no SMTP / SMS key configured)
                  </p>
                  <p className="mt-1">
                    Your verification OTP is:{' '}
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
                <label htmlFor="register-otp" className="label-text">Enter 6-Digit Verification OTP</label>
                <input
                  id="register-otp"
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  autoFocus
                  className="input-field text-center font-mono text-xl font-bold tracking-[0.4em]"
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="••••••"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || otpCode.length !== 6}
                className="btn-primary w-full py-3"
              >
                {submitting
                  ? 'Verifying & Creating Account...'
                  : role === 'volunteer'
                  ? 'Verify OTP & Submit Application'
                  : 'Verify OTP & Create Donor Account'}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  disabled={cooldown > 0 || submitting}
                  onClick={handleSendOtp}
                  className="text-xs font-semibold text-brand-700 hover:underline disabled:cursor-not-allowed disabled:text-muted"
                >
                  {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
                </button>
              </div>
            </form>
          ) : (
            <form
              onSubmit={mode === 'otp' ? handleSendOtp : handlePasswordRegister}
              className="mt-6 space-y-4"
            >
              <div>
                <label htmlFor="reg-name" className="label-text">Full Name</label>
                <input id="reg-name" required className="input-field" value={form.name} onChange={set('name')} placeholder="Aarav Mehta" />
              </div>

              {mode === 'otp' ? (
                <>
                  <div>
                    <label htmlFor="reg-identifier" className="label-text">
                      Email Address or Mobile Number (for OTP)
                    </label>
                    <div className="relative">
                      {isEmailPrimary || !identifier ? (
                        <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                      ) : (
                        <Smartphone className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                      )}
                      <input
                        id="reg-identifier"
                        type="text"
                        required
                        className="input-field pl-10"
                        value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder="you@example.com or 98XXX XXXXX"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-secondary" className="label-text">
                      {isEmailPrimary ? 'Phone Number (Optional)' : 'Email Address (Optional, for 80G receipts)'}
                    </label>
                    {isEmailPrimary ? (
                      <input
                        id="reg-secondary"
                        className="input-field"
                        value={form.phone}
                        onChange={set('phone')}
                        placeholder="+91 98XXX XXXXX"
                      />
                    ) : (
                      <input
                        id="reg-secondary"
                        type="email"
                        className="input-field"
                        value={form.email}
                        onChange={set('email')}
                        placeholder="you@example.com"
                      />
                    )}
                  </div>
                </>
              ) : (
                <>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-email" className="label-text">Email Address</label>
                      <input id="reg-email" type="email" required className="input-field" value={form.email} onChange={set('email')} placeholder="you@example.com" />
                    </div>
                    <div>
                      <label htmlFor="reg-phone" className="label-text">Phone Number</label>
                      <input id="reg-phone" className="input-field" value={form.phone} onChange={set('phone')} placeholder="+91 98XXX XXXXX" />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="reg-password" className="label-text">Password (min 8 chars, letters + numbers)</label>
                    <input id="reg-password" type="password" required minLength={8} className="input-field" value={form.password} onChange={set('password')} placeholder="Create a strong password" />
                  </div>
                </>
              )}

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

              <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
                {submitting
                  ? mode === 'otp'
                    ? 'Sending OTP...'
                    : 'Creating Account...'
                  : mode === 'otp'
                  ? 'Send Verification OTP'
                  : role === 'volunteer'
                  ? 'Submit Volunteer Application'
                  : 'Create Donor Account'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
