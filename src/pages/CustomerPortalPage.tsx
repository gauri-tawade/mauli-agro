import React, { useCallback, useEffect, useState } from 'react';
import {
  BellRing,
  Bookmark,
  CheckCircle2,
  FileDown,
  LocateFixed,
  LogOut,
  Package,
  Printer,
  QrCode,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { signInWithPopup } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';
import { useApp } from '../context/AppContext.tsx';
import { PageTopBar } from '../components/PageTopBar.tsx';
import {
  formatUnitShort,
  pickLang,
  type CustomerScannedItem,
  type OrderRecord,
  type Product,
  type Quotation,
  type RateAlert,
  type UserProfile,
} from '../types.ts';
import { lookupPincode } from '../utils/pincodeLookup.ts';
import { downloadBrandedQuotation } from '../utils/pdfQuote.ts';

export const CustomerPortalPage: React.FC = () => {
  const {
    lang,
    user,
    token,
    business,
    returnUrl,
    setReturnUrl,
    setAuthSession,
    logout,
    rates,
    apiFetch,
    navigate,
    savedIds,
    activeQrSource,
    toggleSavedProduct,
  } = useApp();

  // Auth method & Email + Password / Forgot Password / Mobile OTP states
  const mobileOtpEnabled = Boolean(business.mobile_otp_enabled);
  const [authMethod, setAuthMethod] = useState<'email' | 'otp'>('email');
  const [emailView, setEmailView] = useState<'login' | 'register' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [demoResetCode, setDemoResetCode] = useState('');
  const [authSuccessMsg, setAuthSuccessMsg] = useState('');

  // Mobile OTP states (enabled when feature flag is ON)
  const [mobile, setMobile] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [isRegistered, setIsRegistered] = useState(true);
  const [demoOtp, setDemoOtp] = useState<string | undefined>(undefined);
  const [otp, setOtp] = useState('');

  // Buyer registration profile fields
  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState('Trader');
  const [companyName, setCompanyName] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [pincode, setPincode] = useState('431512');
  const [district, setDistrict] = useState('Hingoli');
  const [taluka, setTaluka] = useState('Vasmat');
  const [authErr, setAuthErr] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Dashboard data
  const [tab, setTab] = useState<'rates' | 'saved' | 'scanned' | 'quotes' | 'orders' | 'alerts' | 'profile'>('rates');
  const [savedList, setSavedList] = useState<Array<Product & { rate_inr?: number }>>([]);
  const [scannedList, setScannedList] = useState<CustomerScannedItem[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [alerts, setAlerts] = useState<RateAlert[]>([]);
  const [alertPid, setAlertPid] = useState<number>(rates[0]?.product_id || 1);
  const [targetRate, setTargetRate] = useState('15500');
  const [profileMsg, setProfileMsg] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!token) return;
    try {
      const [data, scanData] = await Promise.all([
        apiFetch<{
          saved: Array<Product & { rate_inr?: number }>;
          quotations: Quotation[];
          orders: OrderRecord[];
          alerts: RateAlert[];
        }>('/api/customer/dashboard'),
        apiFetch<{ items: CustomerScannedItem[] }>('/api/customer/scanned-products').catch(() => ({ items: [] })),
      ]);
      setSavedList(data.saved);
      setScannedList(scanData.items);
      setQuotations(data.quotations);
      setOrders(data.orders);
      setAlerts(data.alerts);
    } catch {
      // ignore transient
    }
  }, [apiFetch, token]);

  useEffect(() => {
    if (token && user?.role === 'customer') {
      loadDashboard();
    }
  }, [token, user, loadDashboard]);

  const handlePincodeChange = (val: string) => {
    setPincode(val);
    const hit = lookupPincode(val);
    if (hit) {
      setDistrict(hit.district);
      setTaluka(hit.taluka);
    }
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      () => {
        setDistrict('Hingoli');
        setTaluka('Vasmat (GPS Detected)');
        setPincode('431512');
      },
      () => {}
    );
  };

  const handleEmailLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    setAuthSuccessMsg('');
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/customer/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAuthSession(res.token, res.user);
      if (returnUrl && returnUrl !== '/dashboard') {
        const dest = returnUrl;
        setReturnUrl(null);
        navigate(dest, true);
      }
    } catch (err) {
      setAuthErr((err as Error).message);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    setAuthSuccessMsg('');
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/customer/register', {
        method: 'POST',
        body: JSON.stringify({
          name,
          email,
          password,
          mobile,
          business_type: businessType,
          company_name: companyName,
          gst_number: gstNumber,
          district,
          taluka,
          pincode,
          qr_source: activeQrSource || '',
        }),
      });
      setAuthSession(res.token, res.user);
      if (returnUrl && returnUrl !== '/dashboard') {
        const dest = returnUrl;
        setReturnUrl(null);
        navigate(dest, true);
      }
    } catch (err) {
      setAuthErr((err as Error).message);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleForgotRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    setAuthSuccessMsg('');
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string; demoResetCode?: string }>(
        '/api/auth/customer/forgot-password',
        {
          method: 'POST',
          body: JSON.stringify({ email }),
        }
      );
      setResetStep('confirm');
      setDemoResetCode(res.demoResetCode || '');
      setAuthSuccessMsg(res.message);
    } catch (err) {
      setAuthErr((err as Error).message);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    setAuthSuccessMsg('');
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ ok: boolean; message: string }>('/api/auth/customer/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email, code: resetCode, newPassword }),
      });
      setEmailView('login');
      setResetStep('request');
      setPassword('');
      setNewPassword('');
      setResetCode('');
      setDemoResetCode('');
      setAuthSuccessMsg(res.message || 'Password updated! Please sign in.');
    } catch (err) {
      setAuthErr((err as Error).message);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ isRegistered: boolean; existingUser: { name: string } | null; demoOtp?: string }>(
        '/api/auth/customer/request-otp',
        {
          method: 'POST',
          body: JSON.stringify({ mobile }),
        }
      );
      setOtpSent(true);
      setIsRegistered(res.isRegistered);
      setDemoOtp(res.demoOtp);
      if (res.existingUser?.name) setName(res.existingUser.name);
    } catch (err) {
      setAuthErr((err as Error).message);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthErr('');
    setAuthBusy(true);
    try {
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/customer/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          mobile,
          otp,
          name,
          business_type: businessType,
          company_name: companyName,
          gst_number: gstNumber,
          district,
          taluka,
          pincode,
          qr_source: activeQrSource || '',
        }),
      });
      setAuthSession(res.token, res.user);
      if (returnUrl && returnUrl !== '/dashboard') {
        const dest = returnUrl;
        setReturnUrl(null);
        navigate(dest, true);
      }
    } catch (err) {
      setAuthErr((err as Error).message);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthErr('');
    setAuthBusy(true);
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await cred.user.getIdToken();
      const res = await apiFetch<{ token: string; user: UserProfile }>('/api/auth/firebase', {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      });
      setAuthSession(res.token, res.user);
      if (returnUrl && returnUrl !== '/dashboard') {
        const dest = returnUrl;
        setReturnUrl(null);
        navigate(dest, true);
      }
    } catch (err) {
      const msg = (err as { code?: string; message?: string })?.code === 'auth/popup-closed-by-user'
        ? ''
        : (err as Error).message || 'Google Sign-In failed.';
      if (msg) setAuthErr(msg);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/customer/rate-alerts', {
      method: 'POST',
      body: JSON.stringify({ product_id: alertPid, target_rate_quintal: Number(targetRate), channel: 'whatsapp' }),
    });
    await loadDashboard();
  };

  const handleDeleteAlert = async (id: number) => {
    await apiFetch(`/api/customer/rate-alerts/${id}`, { method: 'DELETE' });
    await loadDashboard();
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    await apiFetch('/api/customer/profile', {
      method: 'PUT',
      body: JSON.stringify({ name, business_type: businessType, company_name: companyName, gst_number: gstNumber, district, taluka, pincode }),
    });
    setProfileMsg('Profile saved.');
  };

  // Redirect privileged users to /admin shortcut
  if (user && (user.role === 'admin' || user.role === 'staff')) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 space-y-6">
        <PageTopBar crumbs={[{ label: lang === 'mr' ? 'ग्राहक पोर्टल' : lang === 'hi' ? 'ग्राहक पोर्टल' : 'Buyer Portal' }]} />
        <div className="mx-auto max-w-lg text-center space-y-4 py-8">
          <h1 className="font-display text-2xl font-bold text-[#3E2723]">Signed in as {user.name} ({user.role})</h1>
          <div className="flex justify-center gap-3">
            <button type="button" onClick={() => navigate('/admin')} className="rounded-lg bg-[#3E2723] px-5 py-2.5 text-sm font-semibold text-white cursor-pointer">
              Open Admin & CRM Workspace
            </button>
            <button type="button" onClick={logout} className="rounded-lg border border-[#D7CCB8] px-5 py-2.5 text-sm font-semibold text-[#3E2723] cursor-pointer">
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── UNAUTHENTICATED: FREE-TIER EMAIL + PASSWORD & FEATURE-FLAGGED OTP ─────
  if (!user) {
    return (
      <div className="bg-[#FDFBF7] py-10 min-h-[75vh]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <PageTopBar crumbs={[{ label: lang === 'mr' ? 'ग्राहक लॉगिन' : lang === 'hi' ? 'ग्राहक लॉगिन' : 'Buyer Login' }]} />
        </div>
        <div className="mx-auto max-w-md px-4">
          <div className="rounded-2xl border border-[#E6DEC8] bg-white p-6 sm:p-8 shadow-sm">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">
              {lang === 'mr' ? 'शेतकरी व व्यापारी पोर्टल' : lang === 'hi' ? 'किसान व व्यापारी पोर्टल' : 'Buyer & Farmer Portal'}
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#3E2723]">
              {authMethod === 'otp' && mobileOtpEnabled
                ? lang === 'mr'
                  ? 'मोबाईल / WhatsApp OTP लॉगिन'
                  : lang === 'hi'
                  ? 'मोबाइल / WhatsApp OTP लॉगिन'
                  : 'Mobile / WhatsApp OTP Login'
                : lang === 'mr'
                ? 'खरेदीदार ईमेल आणि पासवर्ड लॉगिन'
                : lang === 'hi'
                ? 'खरीदार ईमेल और पासवर्ड लॉगिन'
                : 'Buyer Email & Password Portal'}
            </h1>
            <p className="mt-1.5 text-xs text-[#6D4C41]">
              Access live wholesale turmeric rates, saved varieties, PDF quotations, rate alerts, and QR scan history.
            </p>

            {/* Primary Auth Mode Selector (Mobile OTP shown only when feature flag is enabled in Admin Settings) */}
            {mobileOtpEnabled && (
              <div className="mt-4 grid grid-cols-2 rounded-lg border border-[#E6DEC8] bg-[#FDFBF7] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('email');
                    setAuthErr('');
                  }}
                  className={`rounded-md py-1.5 font-semibold cursor-pointer ${
                    authMethod === 'email' ? 'bg-[#3E2723] text-white' : 'text-[#5D4037]'
                  }`}
                >
                  Email &amp; Password
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMethod('otp');
                    setAuthErr('');
                  }}
                  className={`rounded-md py-1.5 font-semibold cursor-pointer ${
                    authMethod === 'otp' ? 'bg-[#3E2723] text-white' : 'text-[#5D4037]'
                  }`}
                >
                  Mobile OTP
                </button>
              </div>
            )}

            {authSuccessMsg && (
              <div className="mt-4 rounded-lg border border-[#2E7D32]/30 bg-[#2E7D32]/5 p-3 text-xs font-medium text-[#2E7D32]">
                {authSuccessMsg}
              </div>
            )}

            {authMethod === 'email' || !mobileOtpEnabled ? (
              <div className="mt-5 space-y-4">
                <div className="flex gap-2 border-b border-[#EFE7D6] pb-2 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setEmailView('login');
                      setAuthErr('');
                    }}
                    className={`px-2.5 py-1 rounded cursor-pointer ${
                      emailView === 'login' ? 'bg-[#F4C430] text-[#3E2723]' : 'text-[#5D4037]'
                    }`}
                  >
                    {lang === 'mr' ? 'साइन इन' : lang === 'hi' ? 'साइन इन' : 'Sign In'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmailView('register');
                      setAuthErr('');
                    }}
                    className={`px-2.5 py-1 rounded cursor-pointer ${
                      emailView === 'register' ? 'bg-[#F4C430] text-[#3E2723]' : 'text-[#5D4037]'
                    }`}
                  >
                    {lang === 'mr' ? 'नवीन खाते' : lang === 'hi' ? 'नया खाता' : 'Register'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEmailView('forgot');
                      setResetStep('request');
                      setAuthErr('');
                    }}
                    className={`ml-auto px-2 py-1 rounded cursor-pointer ${
                      emailView === 'forgot' ? 'bg-[#EFE7D6] text-[#3E2723]' : 'text-[#6D4C41] underline'
                    }`}
                  >
                    {lang === 'mr' ? 'पासवर्ड विसरलात?' : lang === 'hi' ? 'पासवर्ड भूल गए?' : 'Forgot Password?'}
                  </button>
                </div>

                {emailView === 'login' && (
                  <form onSubmit={handleEmailLogin} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-[#5D4037] mb-1">Email Address</label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="trader@example.com"
                        className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 text-sm text-[#3E2723]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#5D4037] mb-1">Password</label>
                      <input
                        type="password"
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 text-sm text-[#3E2723]"
                      />
                    </div>
                    {authErr && <p className="text-xs text-[#C62828]">{authErr}</p>}
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full rounded-lg bg-[#3E2723] py-2.5 text-sm font-semibold text-white hover:bg-[#2A1A17] cursor-pointer"
                    >
                      {authBusy ? 'Signing In...' : 'Sign In with Email'}
                    </button>
                  </form>
                )}

                {emailView === 'register' && (
                  <form onSubmit={handleEmailRegister} className="space-y-3">
                    <input
                      type="text"
                      required
                      placeholder="Full Name *"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm"
                    />
                    <input
                      type="email"
                      required
                      placeholder="Email Address *"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm"
                    />
                    <input
                      type="password"
                      required
                      minLength={6}
                      placeholder="Create Password (min 6 characters) *"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm"
                    />
                    <input
                      type="tel"
                      placeholder="10-Digit Mobile / WhatsApp (Optional)"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <select
                        value={businessType}
                        onChange={(e) => setBusinessType(e.target.value)}
                        className="rounded-lg border border-[#D7CCB8] bg-white px-2.5 py-2 text-xs"
                      >
                        <option value="Trader">Trader</option>
                        <option value="Farmer">Farmer</option>
                        <option value="Spice Mill">Spice Mill</option>
                        <option value="Distributor">Distributor</option>
                        <option value="Exporter">Exporter</option>
                        <option value="Corporate">Corporate Buyer</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Company Name"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="PIN Code (Auto-fills)"
                        value={pincode}
                        onChange={(e) => handlePincodeChange(e.target.value)}
                        className="rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleUseGps}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2.5 py-2 text-xs font-medium text-[#3E2723] cursor-pointer"
                      >
                        <LocateFixed className="h-3.5 w-3.5 text-[#2E7D32]" />
                        <span>Auto GPS</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="District"
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Taluka"
                        value={taluka}
                        onChange={(e) => setTaluka(e.target.value)}
                        className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs"
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="GSTIN (Optional)"
                      value={gstNumber}
                      onChange={(e) => setGstNumber(e.target.value)}
                      className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs"
                    />
                    {authErr && <p className="text-xs text-[#C62828]">{authErr}</p>}
                    <button
                      type="submit"
                      disabled={authBusy}
                      className="w-full rounded-lg bg-[#2E7D32] py-2.5 text-sm font-semibold text-white hover:bg-[#236327] cursor-pointer"
                    >
                      {authBusy ? 'Creating Account...' : 'Create Free Buyer Account'}
                    </button>
                  </form>
                )}

                {emailView === 'forgot' && (
                  <div className="space-y-3">
                    {resetStep === 'request' ? (
                      <form onSubmit={handleForgotRequest} className="space-y-3">
                        <p className="text-xs text-[#5D4037]">
                          Enter your registered buyer email address to receive a 6-digit password reset code.
                        </p>
                        <input
                          type="email"
                          required
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="Registered email address"
                          className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 text-sm"
                        />
                        {authErr && <p className="text-xs text-[#C62828]">{authErr}</p>}
                        <button
                          type="submit"
                          disabled={authBusy}
                          className="w-full rounded-lg bg-[#F4C430] py-2.5 text-sm font-semibold text-[#3E2723] hover:bg-[#EAA221] cursor-pointer"
                        >
                          {authBusy ? 'Sending Code...' : 'Send Email Reset Code'}
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleResetConfirm} className="space-y-3">
                        {demoResetCode && (
                          <div className="rounded-lg border border-[#2E7D32]/30 bg-[#2E7D32]/5 p-2.5 text-xs text-[#2E7D32]">
                            Email Reset Verification Code: <strong className="font-mono-num">{demoResetCode}</strong>
                          </div>
                        )}
                        <input
                          type="text"
                          required
                          maxLength={6}
                          value={resetCode}
                          onChange={(e) => setResetCode(e.target.value)}
                          placeholder="6-Digit Email Code"
                          className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 font-mono-num text-sm"
                        />
                        <input
                          type="password"
                          required
                          minLength={6}
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="New Password (min 6 chars)"
                          className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 text-sm"
                        />
                        {authErr && <p className="text-xs text-[#C62828]">{authErr}</p>}
                        <button
                          type="submit"
                          disabled={authBusy}
                          className="w-full rounded-lg bg-[#2E7D32] py-2.5 text-sm font-semibold text-white cursor-pointer"
                        >
                          {authBusy ? 'Updating Password...' : 'Reset Password'}
                        </button>
                      </form>
                    )}
                  </div>
                )}

                {!mobileOtpEnabled && (
                  <p className="text-[11px] text-[#6D4C41]">
                    Mobile SMS/WhatsApp OTP is an optional paid upgrade currently turned off by Admin.
                  </p>
                )}
              </div>
            ) : !otpSent ? (
              <form onSubmit={handleRequestOtp} className="mt-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#5D4037] mb-1">10-Digit Mobile / WhatsApp Number</label>
                  <input
                    type="tel"
                    required
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="9876543210"
                    className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 font-mono-num text-sm text-[#3E2723]"
                  />
                </div>
                {authErr && <p className="text-xs text-[#C62828]">{authErr}</p>}
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-lg bg-[#F4C430] py-2.5 text-sm font-semibold text-[#3E2723] hover:bg-[#EAA221] cursor-pointer"
                >
                  {authBusy ? 'Sending OTP...' : 'Send WhatsApp / SMS OTP'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="mt-6 space-y-4">
                {demoOtp && (
                  <div className="rounded-lg border border-[#2E7D32]/30 bg-[#2E7D32]/5 p-3 text-xs text-[#2E7D32]">
                    Sandbox OTP for verification: <strong className="font-mono-num text-sm">{demoOtp}</strong>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-[#5D4037] mb-1">6-Digit OTP *</label>
                  <input
                    type="text"
                    required
                    maxLength={6}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder="Enter 6-digit OTP"
                    className="w-full rounded-lg border border-[#D7CCB8] px-3.5 py-2.5 font-mono-num text-sm text-[#3E2723]"
                  />
                </div>

                {!isRegistered && (
                  <div className="space-y-3 border-t border-[#EFE7D6] pt-3">
                    <div className="text-xs font-semibold text-[#3E2723]">Complete Buyer Registration</div>
                    <input
                      type="text"
                      required
                      placeholder="Full Name *"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm"
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <select
                        value={businessType}
                        onChange={(e) => setBusinessType(e.target.value)}
                        className="rounded-lg border border-[#D7CCB8] bg-white px-2.5 py-2 text-xs"
                      >
                        <option value="Trader">Trader</option>
                        <option value="Farmer">Farmer</option>
                        <option value="Spice Mill">Spice Mill</option>
                        <option value="Distributor">Distributor</option>
                        <option value="Exporter">Exporter</option>
                      </select>
                      <input
                        type="text"
                        placeholder="Company Name"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="PIN Code (Auto-fills)"
                        value={pincode}
                        onChange={(e) => handlePincodeChange(e.target.value)}
                        className="rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleUseGps}
                        className="inline-flex items-center justify-center gap-1 rounded-lg border border-[#D7CCB8] bg-[#FDFBF7] px-2.5 py-2 text-xs font-medium text-[#3E2723] cursor-pointer"
                      >
                        <LocateFixed className="h-3.5 w-3.5 text-[#2E7D32]" />
                        <span>Auto GPS</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        placeholder="District"
                        value={district}
                        onChange={(e) => setDistrict(e.target.value)}
                        className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        placeholder="Taluka"
                        value={taluka}
                        onChange={(e) => setTaluka(e.target.value)}
                        className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-xs"
                      />
                    </div>
                    <input
                      type="text"
                      placeholder="GSTIN (Optional)"
                      value={gstNumber}
                      onChange={(e) => setGstNumber(e.target.value)}
                      className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-xs"
                    />
                  </div>
                )}

                {authErr && <p className="text-xs text-[#C62828]">{authErr}</p>}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setOtpSent(false)}
                    className="rounded-lg border border-[#D7CCB8] px-4 py-2.5 text-xs font-semibold text-[#5D4037] cursor-pointer"
                  >
                    Change Number
                  </button>
                  <button
                    type="submit"
                    disabled={authBusy}
                    className="flex-1 rounded-lg bg-[#3E2723] py-2.5 text-xs font-semibold text-white hover:bg-[#2A1A17] cursor-pointer"
                  >
                    {authBusy ? 'Verifying...' : 'Verify & Open Dashboard'}
                  </button>
                </div>
              </form>
            )}

            <div className="my-5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-[#8D6E63]">
              <span className="h-px flex-1 bg-[#E6DEC8]" />
              <span>{lang === 'mr' ? 'किंवा' : lang === 'hi' ? 'या' : 'OR'}</span>
              <span className="h-px flex-1 bg-[#E6DEC8]" />
            </div>

            <button
              type="button"
              disabled={authBusy}
              onClick={handleGoogleSignIn}
              className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#D7CCB8] bg-white px-4 py-2.5 text-sm font-semibold text-[#3E2723] shadow-xs transition hover:bg-[#FAF6EE] disabled:opacity-60 cursor-pointer"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.37 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.37 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>{lang === 'mr' ? 'Google ने लॉगिन करा' : lang === 'hi' ? 'Google से साइन इन करें' : 'Continue with Google'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ── AUTHENTICATED CUSTOMER DASHBOARD ─────────────────────────────────────
  return (
    <div className="bg-[#FDFBF7] py-8 min-h-[80vh]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        <PageTopBar crumbs={[{ label: lang === 'mr' ? 'ग्राहक डॅशबोर्ड' : lang === 'hi' ? 'ग्राहक डैशबोर्ड' : 'Customer Dashboard' }]} />
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E6DEC8] bg-white p-6">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#2E7D32]">
              {user.business_type || 'Wholesale Buyer'} · {user.district || 'Maharashtra'}
            </div>
            <h1 className="mt-1 font-display text-2xl font-bold text-[#3E2723]">
              Welcome, {user.name} {user.company_name ? `(${user.company_name})` : ''}
            </h1>
            <div className="text-xs text-[#6D4C41] font-mono-num">
              {user.mobile ? `+91 ${user.mobile}` : user.email || ''}
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] px-4 py-2 text-xs font-semibold text-[#3E2723] hover:bg-[#FDFBF7] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'rates', label: 'Live Rates', icon: TrendingUp },
            { id: 'quotes', label: `My Quotations (${quotations.length})`, icon: FileDown },
            { id: 'orders', label: `Orders (${orders.length})`, icon: Package },
            { id: 'saved', label: `Saved (${savedList.length})`, icon: Bookmark },
            { id: 'scanned', label: `Scanned Products (${scannedList.length})`, icon: QrCode },
            { id: 'alerts', label: `Rate Alerts (${alerts.length})`, icon: BellRing },
            { id: 'profile', label: 'Business Profile', icon: CheckCircle2 },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id as typeof tab)}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer ${
                  tab === item.id ? 'bg-[#3E2723] text-white' : 'border border-[#E6DEC8] bg-white text-[#5D4037]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {tab === 'rates' && (
          <div className="rounded-2xl border border-[#E6DEC8] bg-white overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#EFE7D6] bg-[#FDFBF7] text-xs uppercase text-[#6D4C41]">
                <tr>
                  <th className="px-5 py-3">Variety</th>
                  <th className="px-4 py-3">Grade</th>
                  <th className="px-4 py-3 text-right">Today Rate (₹/qtl)</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F5EFE2]">
                {rates.map((r) => (
                  <tr key={r.product_id}>
                    <td className="px-5 py-3 font-semibold text-[#3E2723]">
                      {pickLang(r as unknown as Record<string, unknown>, 'title', lang)}
                    </td>
                    <td className="px-4 py-3 text-[#5D4037]">
                      {pickLang(r as unknown as Record<string, unknown>, 'grade', lang)}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-bold text-[#3E2723]">
                      ₹{r.rate_inr.toLocaleString('en-IN')}
                      <span className="ml-1 text-xs font-normal text-[#6D4C41]">{formatUnitShort(r.unit)}</span>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => navigate('/rates')}
                        className="rounded-lg bg-[#F4C430] px-3 py-1.5 text-xs font-semibold text-[#3E2723] cursor-pointer"
                      >
                        Calculate & Quote
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'quotes' && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {quotations.map((q) => (
              <div key={q.id} className="rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-xs font-bold text-[#2E7D32]">{q.quote_number}</span>
                  <span className="text-xs text-[#6D4C41]">Valid until {q.valid_until}</span>
                </div>
                <div className="font-display text-lg font-bold text-[#3E2723]">{q.product_name}</div>
                <div className="font-mono-num text-sm text-[#5D4037]">
                  {q.quantity_kg.toLocaleString('en-IN')} kg @ ₹{q.unit_rate_per_kg}/kg · Total{' '}
                  <strong className="text-[#3E2723]">₹{q.total_inr.toLocaleString('en-IN')}</strong>
                </div>
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => downloadBrandedQuotation(q, lang, 'print', business)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#3E2723] px-3 py-1.5 text-xs font-semibold text-white cursor-pointer"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    <span>Print / PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadBrandedQuotation(q, lang, 'download', business)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7CCB8] px-3 py-1.5 text-xs font-semibold text-[#3E2723] cursor-pointer"
                  >
                    <FileDown className="h-3.5 w-3.5" />
                    <span>Download</span>
                  </button>
                </div>
              </div>
            ))}
            {!quotations.length && <p className="text-sm text-[#6D4C41]">No quotations generated yet.</p>}
          </div>
        )}

        {tab === 'orders' && (
          <div className="space-y-3">
            {orders.map((o) => (
              <div key={o.id} className="rounded-2xl border border-[#E6DEC8] bg-white p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="font-mono-num text-xs font-bold text-[#2E7D32]">{o.order_number} · {o.status}</div>
                  <div className="mt-1 font-display text-lg font-bold text-[#3E2723]">{o.product_name}</div>
                  <div className="text-xs text-[#6D4C41]">{o.tracking_note}</div>
                </div>
                <div className="text-right font-mono-num">
                  <div className="text-sm font-bold text-[#3E2723]">₹{o.total_inr.toLocaleString('en-IN')}</div>
                  <div className="text-xs text-[#6D4C41]">{o.quantity_kg.toLocaleString('en-IN')} kg</div>
                </div>
              </div>
            ))}
            {!orders.length && <p className="text-sm text-[#6D4C41]">No orders yet.</p>}
          </div>
        )}

        {tab === 'saved' && (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            {savedList.map((p) => (
              <div key={p.id} className="rounded-2xl border border-[#E6DEC8] bg-white overflow-hidden">
                <img src={p.image_url} alt={p.title_en} className="h-40 w-full object-cover" />
                <div className="p-4 space-y-2">
                  <div className="font-bold text-[#3E2723]">{pickLang(p as unknown as Record<string, unknown>, 'title', lang)}</div>
                  <div className="font-mono-num text-sm font-semibold text-[#2E7D32]">
                    ₹{(p.rate_inr || 16000).toLocaleString('en-IN')}
                    {formatUnitShort(rates.find((r) => r.product_id === p.id)?.unit)}
                  </div>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => navigate(`/products/${p.slug}`)} className="flex-1 rounded-lg bg-[#3E2723] py-1.5 text-xs font-semibold text-white cursor-pointer">
                      Inspect
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await toggleSavedProduct(p.id);
                        loadDashboard();
                      }}
                      className="rounded-lg border border-[#D7CCB8] px-3 py-1.5 text-xs text-[#C62828] cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === 'scanned' && (
          <div className="space-y-4">
            {scannedList.length === 0 ? (
              <div className="rounded-2xl border border-[#E6DEC8] bg-white p-6 text-sm text-[#6D4C41]">
                No QR scans recorded under your account yet. Use &quot;Scan QR&quot; in the header to scan any bag or product sticker.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                {scannedList.map((item) => {
                  const isBookmarked = item.product_id ? savedIds.includes(item.product_id) : false;
                  return (
                    <div key={item.id} className="rounded-2xl border border-[#E6DEC8] bg-white overflow-hidden flex flex-col">
                      {item.image_url && <img src={item.image_url} alt={item.title_en} className="h-36 w-full object-cover" />}
                      <div className="p-4 space-y-2 flex-1 flex flex-col">
                        <div className="text-[11px] font-mono-num text-[#6D4C41]">Scanned {item.scanned_at.slice(0, 10)}</div>
                        <div className="font-bold text-[#3E2723]">{pickLang(item as unknown as Record<string, unknown>, 'title', lang)}</div>
                        {item.rate_inr != null && (
                          <div className="font-mono-num text-sm font-semibold text-[#2E7D32]">
                            ₹{item.rate_inr.toLocaleString('en-IN')} / {formatUnitShort(item.unit || undefined)}
                          </div>
                        )}
                        <div className="mt-auto pt-2 flex gap-2">
                          <button
                            type="button"
                            onClick={() => navigate(item.slug ? `/products/${item.slug}` : item.scanned_url)}
                            className="flex-1 rounded-lg bg-[#3E2723] py-1.5 text-xs font-semibold text-white cursor-pointer"
                          >
                            Open Product
                          </button>
                          {item.product_id && (
                            <button
                              type="button"
                              onClick={async () => {
                                await toggleSavedProduct(item.product_id!);
                                loadDashboard();
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#D7CCB8] px-3 py-1.5 text-xs font-semibold text-[#3E2723] cursor-pointer"
                            >
                              <Bookmark className="h-3.5 w-3.5" fill={isBookmarked ? '#EAA221' : 'none'} />
                              <span>{isBookmarked ? 'Saved' : 'Save'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'alerts' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form onSubmit={handleCreateAlert} className="lg:col-span-4 rounded-2xl border border-[#E6DEC8] bg-white p-5 space-y-3">
              <div className="font-bold text-[#3E2723]">Create New Rate Alert</div>
              <select value={alertPid} onChange={(e) => setAlertPid(Number(e.target.value))} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm">
                {rates.map((r) => (
                  <option key={r.product_id} value={r.product_id}>
                    {pickLang(r as unknown as Record<string, unknown>, 'title', lang)} (Now ₹{r.rate_inr})
                  </option>
                ))}
              </select>
              <input type="number" value={targetRate} onChange={(e) => setTargetRate(e.target.value)} className="w-full rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-sm" />
              <button type="submit" className="w-full rounded-lg bg-[#F4C430] py-2 text-xs font-semibold text-[#3E2723] cursor-pointer">
                Add Alert
              </button>
            </form>

            <div className="lg:col-span-8 space-y-3">
              {alerts.map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-xl border border-[#E6DEC8] bg-white p-4">
                  <div>
                    <div className="font-semibold text-[#3E2723]">{pickLang(a as unknown as Record<string, unknown>, 'title', lang)}</div>
                    <div className="text-xs text-[#6D4C41] font-mono-num">
                      Target: ₹{a.target_rate_quintal}/qtl · Current: ₹{a.current_rate}/qtl · {a.is_triggered ? 'TARGET REACHED' : 'Watching'}
                    </div>
                  </div>
                  <button type="button" onClick={() => handleDeleteAlert(a.id)} className="text-[#C62828] p-2 cursor-pointer" aria-label="Delete alert">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="max-w-xl rounded-2xl border border-[#E6DEC8] bg-white p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-[#3E2723]">Update Business Profile</h2>
            <div className="grid grid-cols-2 gap-3">
              <input type="text" value={name || user.name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm" />
              <input type="text" value={companyName || user.company_name || ''} onChange={(e) => setCompanyName(e.target.value)} placeholder="Company" className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm" />
              <input type="text" value={district || user.district || ''} onChange={(e) => setDistrict(e.target.value)} placeholder="District" className="rounded-lg border border-[#D7CCB8] px-3 py-2 text-sm" />
              <input type="text" value={gstNumber || user.gst_number || ''} onChange={(e) => setGstNumber(e.target.value)} placeholder="GSTIN" className="rounded-lg border border-[#D7CCB8] px-3 py-2 font-mono-num text-sm" />
            </div>
            {profileMsg && <p className="text-xs text-[#2E7D32]">{profileMsg}</p>}
            <button type="submit" className="rounded-lg bg-[#3E2723] px-5 py-2 text-xs font-semibold text-white cursor-pointer">
              Save Changes
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
