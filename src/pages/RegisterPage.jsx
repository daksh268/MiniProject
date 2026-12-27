import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, HandHeart, Smartphone, Users } from 'lucide-react';
import BrandLogo from '../components/BrandLogo.jsx';
import { roleHomePath, useAuth } from '../lib/auth.jsx';

export default function RegisterPage() {
  const [params] = useSearchParams();
  const initialRole = params.get('role') === 'volunteer' ? 'volunteer' : 'donor';
  const { register, sendOtp, registerWithOtp } = useAuth();
  const navigate = useNavigate();

  const [role, setRole] = useState(initialRole);
  const [otpSent, setOtpSent] = useState(null);
  const [otpCode, setOtpCode] = useState('');
  const [cooldown, setCooldown] = useState(0);

  const [form, setForm] = useState({
    name: '',
    phone: '',
    email: '',
    password: '',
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

  const handleSendOtp = async () => {
    setError('');
    const target = form.phone.trim();
    if (!target) {
      setError('Please enter your mobile number first to receive the OTP.');
      return;
    }
    setSendingOtp(true);
    try {
      const res = await sendOtp(target, 'register');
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
    setSubmitting(true);
    try {
      if (otpSent) {
        if (otpCode.trim().length !== 6) {
          setError('Please enter the 6-digit OTP sent to your mobile number.');
          setSubmitting(false);
          return;
        }
        const user = await registerWithOtp({
          identifier: form.phone.trim(),
          code: otpCode.trim(),
          name: form.name.trim(),
          role,
          email: form.email.trim(),
          password: form.password,
          skills: form.skills,
          availability: form.availability,
          interests: form.interests,
          bio: form.bio,
        });
        navigate(roleHomePath(user.role), { replace: true });
      } else {
        // Fallback password signup when user enters Email + Password without OTP
        if (!form.email.trim() || !form.password) {
          setError('Please click "Send OTP" to verify your mobile number, or provide both Email and Password.');
          setSubmitting(false);
          return;
        }
        const user = await register({ ...form, role });
        navigate(roleHomePath(user.role), { replace: true });
      }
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
            Verify your mobile number with OTP right here, or sign up with email and password on the same page.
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
            <div>
              <label htmlFor="reg-name" className="label-text">Full Name</label>
              <input id="reg-name" required className="input-field" value={form.name} onChange={set('name')} placeholder="Aarav Mehta" />
            </div>

            {/* Mobile Number + Inline Send OTP */}
            <div>
              <label htmlFor="reg-phone" className="label-text">Mobile Number (OTP Verification)</label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Smartphone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                  <input
                    id="reg-phone"
                    type="tel"
                    required={Boolean(!form.email.trim())}
                    className="input-field pl-9"
                    value={form.phone}
                    onChange={(e) => {
                      set('phone')(e);
                      if (otpSent) {
                        setOtpSent(null);
                        setOtpCode('');
                      }
                    }}
                    placeholder="+91 98XXX XXXXX"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSendOtp}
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

            {/* Inline OTP Input */}
            {otpSent && (
              <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
                <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" />
                  OTP sent to {otpSent.maskedTarget} (Mobile SMS)
                </p>

                {otpSent.demoOtp && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    <span className="font-semibold">Demo Preview (no SMS key set):</span>{' '}
                    <button
                      type="button"
                      onClick={() => setOtpCode(otpSent.demoOtp)}
                      className="ml-1 rounded bg-white px-2 py-0.5 font-mono text-sm font-bold tracking-widest text-brand-900 ring-1 ring-amber-300 hover:bg-amber-100"
                    >
                      {otpSent.demoOtp}
                    </button>
                    <span className="ml-1.5 text-[10px] text-amber-800">(click to fill)</span>
                  </div>
                )}

                <div>
                  <label htmlFor="reg-otp" className="label-text">Enter 6-Digit OTP</label>
                  <input
                    id="reg-otp"
                    type="text"
                    inputMode="numeric"
                    pattern="\d{6}"
                    maxLength={6}
                    required
                    className="input-field bg-white text-center font-mono text-lg font-bold tracking-[0.4em]"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="••••••"
                  />
                </div>
              </div>
            )}

            {/* Email + Password visible on the same page */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="reg-email" className="label-text">
                  Email Address {otpSent ? '(Optional)' : '(For receipts / password)'}
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required={!otpSent}
                  className="input-field"
                  value={form.email}
                  onChange={set('email')}
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <label htmlFor="reg-password" className="label-text">
                  Password {otpSent ? '(Optional)' : '(Min 8 chars)'}
                </label>
                <input
                  id="reg-password"
                  type="password"
                  required={!otpSent}
                  minLength={otpSent && !form.password ? undefined : 8}
                  className="input-field"
                  value={form.password}
                  onChange={set('password')}
                  placeholder={otpSent ? 'Optional if using OTP' : 'Letters + numbers'}
                />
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
              disabled={submitting || (Boolean(otpSent) && otpCode.length !== 6)}
              className="btn-primary w-full py-3"
            >
              {submitting
                ? 'Creating Account...'
                : otpSent
                ? role === 'volunteer'
                  ? 'Verify OTP & Submit Application'
                  : 'Verify OTP & Create Donor Account'
                : role === 'volunteer'
                ? 'Submit Volunteer Application'
                : 'Create Donor Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
