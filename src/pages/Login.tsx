import { useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { 
  ShieldCheck, 
  ArrowRight, 
  Loader2, 
  KeyRound, 
  Mail, 
  User, 
  Lock,
  Eye,
  EyeOff,
  Hash,
  CheckCircle2,
  RefreshCw
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

export default function Login() {
  const navigate = useNavigate();
  const { 
    signInWithEmail, 
    signUpWithEmail,
    sendPasswordReset, 
    collegeDomain, 
    user
  } = useAuth();

  // If already authenticated, redirect to home
  useEffect(() => {
    if (user) {
      navigate('/');
    }
  }, [user, navigate]);

  // Clean 2-Way Slidebar: 'signin' | 'register'
  const [tab, setTab] = useState<'signin' | 'register'>('signin');
  const [isForgot, setIsForgot] = useState(false);

  // Form Fields
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  
  // Password Visibility Toggles
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // 6-Digit Outlook OTP State for Registration
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [otpSent, setOtpSent] = useState(false);
  const [challengeToken, setChallengeToken] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const [loading, setLoading] = useState(false);

  const isEmailValidDomain = !email || email.toLowerCase().trim().endsWith(`@${collegeDomain.toLowerCase()}`);
  const isPasswordValid = password.length >= 6;
  const doPasswordsMatch = password === confirmPassword;

  // Resend cooldown timer
  useEffect(() => {
    if (cooldown > 0) {
      const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [cooldown]);

  // Focus first OTP input when screen changes to OTP verification
  useEffect(() => {
    if (otpSent && inputRefs.current[0]) {
      inputRefs.current[0].focus();
    }
  }, [otpSent]);

  // Handle digit input change
  const handleDigitChange = (index: number, value: string) => {
    const cleaned = value.replace(/[^0-9]/g, '');
    if (!cleaned && value !== '') return;

    const newDigits = [...otpDigits];
    newDigits[index] = cleaned.slice(-1);
    setOtpDigits(newDigits);

    if (cleaned && index < 5 && inputRefs.current[index + 1]) {
      inputRefs.current[index + 1]?.focus();
    }

    const combined = newDigits.join('');
    if (combined.length === 6 && !newDigits.includes('')) {
      handleVerifyOutlookOtp(combined);
    }
  };

  // Handle Backspace and Arrow keys
  const handleDigitKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (!otpDigits[index] && index > 0 && inputRefs.current[index - 1]) {
        const newDigits = [...otpDigits];
        newDigits[index - 1] = '';
        setOtpDigits(newDigits);
        inputRefs.current[index - 1]?.focus();
      } else {
        const newDigits = [...otpDigits];
        newDigits[index] = '';
        setOtpDigits(newDigits);
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  // Handle paste of 6-digit code
  const handleDigitPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').trim().replace(/[^0-9]/g, '');
    if (pasted.length === 6) {
      setOtpDigits(pasted.split(''));
      inputRefs.current[5]?.focus();
      handleVerifyOutlookOtp(pasted);
    }
  };

  // Step 1 of Registration: Validate fields & send 6-digit OTP via Outlook SMTP
  const handleSendOutlookOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    if (!name.trim()) {
      toast.error('Please enter your full name.');
      return;
    }

    if (!cleanEmail.endsWith(`@${collegeDomain.toLowerCase()}`)) {
      toast.error(`Institutional access only. Email must end with @${collegeDomain}`);
      return;
    }

    if (!password) {
      toast.error('Password is mandatory for creating an account.');
      return;
    }

    if (password.length < 6) {
      toast.error('Password must be at least 6 characters long.');
      return;
    }

    if (password !== confirmPassword) {
      toast.error('Passwords do not match. Please re-enter your confirm password.');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch('/api/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail, name: name.trim() }),
      });

      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(`API returned non-JSON response (HTTP ${res.status}). Check /api/send-otp configuration.`);
      }

      if (!res.ok || !data.challengeToken) {
        throw new Error(data.error || `Failed to send 6-digit OTP to Outlook (HTTP ${res.status}).`);
      }

      setChallengeToken(data.challengeToken);
      setOtpSent(true);
      setCooldown(30);
      setOtpDigits(['', '', '', '', '', '']);
      toast.success('6-digit OTP sent to your Amrita Outlook inbox!');
    } catch (error: any) {
      console.error('Outlook OTP send error:', error);
      toast.error(error.message || 'Failed to send 6-digit OTP via Outlook.');
    } finally {
      setLoading(false);
    }
  };

  // Step 2 of Registration: Verify 6-digit Outlook OTP, then create Firebase Account
  const handleVerifyOutlookOtp = async (codeToVerify?: string) => {
    const code = codeToVerify || otpDigits.join('');
    if (code.length !== 6) {
      toast.error('Please enter all 6 digits from your Outlook email.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    setLoading(true);
    try {
      const verifyRes = await fetch('/api/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          otp: code,
          challengeToken,
        }),
      });

      const verifyRaw = await verifyRes.text();
      let verifyData: any = {};
      try {
        verifyData = verifyRaw ? JSON.parse(verifyRaw) : {};
      } catch {
        throw new Error(`Verification API returned non-JSON response (HTTP ${verifyRes.status}).`);
      }

      if (!verifyRes.ok || !verifyData.verified) {
        throw new Error(verifyData.error || 'Invalid or expired 6-digit OTP.');
      }

      await signUpWithEmail(cleanEmail, password, name.trim());
      toast.success('Outlook OTP verified & account created! Welcome to UniMart.');
      navigate('/');
    } catch (error: any) {
      console.error('Registration/OTP verification error:', error);
      if (error.code === 'auth/email-already-in-use') {
        toast.error('An account already exists for this institutional email. Switched to Sign In.');
        setOtpSent(false);
        setTab('signin');
      } else if (error.code === 'auth/weak-password') {
        toast.error('Password is too weak. Please use at least 6 characters.');
      } else {
        toast.error(error.message || 'Verification failed.');
      }
    } finally {
      setLoading(false);
    }
  };

  // Sign In Flow (Email & Password via Firebase Auth)
  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail.endsWith(`@${collegeDomain.toLowerCase()}`)) {
      toast.error(`Institutional access only. Email must end with @${collegeDomain}`);
      return;
    }

    setLoading(true);
    try {
      if (isForgot) {
        await sendPasswordReset(cleanEmail);
        toast.success('Password reset link sent to your Outlook inbox!');
        setIsForgot(false);
      } else {
        await signInWithEmail(cleanEmail, password);
        toast.success('Welcome back to UniMart!');
        navigate('/');
      }
    } catch (error: any) {
      console.error('Firebase auth error:', error);
      const code = error.code;
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
        toast.error('Invalid credentials. Check your password or use forgot password.');
      } else if (code === 'auth/user-not-found') {
        toast.error('No account found for this institutional email. Please register.');
        setTab('register');
      } else {
        toast.error(error.message || 'Authentication error.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#000000] flex items-center justify-center p-4 selection:bg-white selection:text-black">
      <div className="w-full max-w-md space-y-6 text-center">
        
        {/* Brand Emblem */}
        <div className="flex flex-col items-center gap-3">
          <Link 
            to="/" 
            className="w-12 h-12 rounded-xl bg-gradient-to-b from-white via-zinc-200 to-zinc-300 text-black flex items-center justify-center shadow-[0_0_20px_rgba(255,255,255,0.25)] hover:scale-105 active:scale-95 transition-transform"
          >
            <svg className="w-6 h-6 fill-current" viewBox="0 0 24 24">
              <path d="M12 2L1 21h22L12 2zm0 4.5l7.5 13H4.5L12 6.5z"/>
            </svg>
          </Link>
          <div>
            <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-white">UniMart</h1>
            <p className="text-xs text-zinc-500 font-mono mt-0.5 tracking-wider">THE CAMPUS EXCHANGE PLATFORM</p>
          </div>
        </div>

        {/* Luxury Authentication Chassis */}
        <div className="luxury-surface rounded-3xl p-7 sm:p-8 text-left space-y-6">
          
          {/* Top Clean Slidebar Segmented Switcher: Sign In vs Register */}
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#09090b] border border-white/[0.08] luxury-inset-sm">
            <button
              type="button"
              onClick={() => { 
                setTab('signin'); 
                setOtpSent(false);
                setIsForgot(false); 
              }}
              className={`py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 flex items-center justify-center gap-1.5 ${
                tab === 'signin'
                  ? 'bg-white text-black shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <span>Sign In</span>
            </button>
            <button
              type="button"
              onClick={() => { 
                setTab('register'); 
                setOtpSent(false);
                setIsForgot(false); 
              }}
              className={`py-2.5 rounded-xl text-xs font-semibold transition-all duration-200 flex items-center justify-center gap-1.5 ${
                tab === 'register'
                  ? 'bg-white text-black shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <span>Register</span>
              <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-emerald-500/20 text-emerald-300 font-mono border border-emerald-500/30">OTP</span>
            </button>
          </div>

          {/* Section Header */}
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-white tracking-tight">
              {tab === 'signin' && (isForgot ? 'Reset Password' : 'Sign in to UniMart')}
              {tab === 'register' && (otpSent ? 'Verify Outlook OTP' : 'Create Student Account')}
            </h2>
            <p className="text-xs text-zinc-400 tracking-tight">
              {tab === 'signin' && (isForgot ? 'Enter your institutional email to recover access.' : 'Access your verified student account.')}
              {tab === 'register' && (otpSent ? 'Enter the 6-digit code sent to your Amrita Outlook mail.' : 'Password & 6-digit Outlook OTP verification required.')}
            </p>

            {/* Institutional Domain Tag */}
            <div className="pt-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-white/[0.04] border border-white/[0.08] text-[11px] font-mono text-zinc-400">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                <span>Domain:</span>
                <span className="text-zinc-200 font-semibold">@{collegeDomain}</span>
              </span>
            </div>
          </div>

          {/* TAB 1: REGISTER WITH MANDATORY PASSWORD + OUTLOOK 6-DIGIT OTP */}
          {tab === 'register' && (
            <div>
              {!otpSent ? (
                <form onSubmit={handleSendOutlookOtp} className="space-y-4">
                  {/* Student Full Name */}
                  <div>
                    <label className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider block mb-1.5 font-mono">
                      Student Full Name <span className="text-rose-400">*</span>
                    </label>
                    <div className="relative flex items-center">
                      <User className="w-4 h-4 text-zinc-500 absolute left-3.5" />
                      <input 
                        type="text" 
                        placeholder="e.g. Rahul Sharma" 
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        required
                        className="w-full luxury-inset-sm rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/[0.3] tracking-tight"
                      />
                    </div>
                  </div>

                  {/* Institutional Email */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider font-mono">
                        Institutional Email <span className="text-rose-400">*</span>
                      </label>
                      {!isEmailValidDomain && (
                        <span className="text-[10px] font-mono text-amber-400">
                          Must end with @{collegeDomain}
                        </span>
                      )}
                    </div>
                    <div className="relative flex items-center">
                      <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5" />
                      <input 
                        type="email" 
                        placeholder={`ch.sc.u4xxxxxxxx@${collegeDomain}`} 
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        required
                        className={`w-full luxury-inset-sm rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none tracking-tight transition-colors ${
                          !isEmailValidDomain ? 'border-amber-500/50' : 'focus:border-white/[0.3]'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Mandatory Password */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider font-mono">
                        Password (Mandatory) <span className="text-rose-400">*</span>
                      </label>
                      <span className={`text-[10px] font-mono ${password.length >= 6 ? 'text-emerald-400' : 'text-zinc-500'}`}>
                        {password.length > 0 && (password.length >= 6 ? '✓ Valid length' : 'Min 6 chars')}
                      </span>
                    </div>
                    <div className="relative flex items-center">
                      <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5" />
                      <input 
                        type={showPassword ? 'text' : 'password'} 
                        placeholder="At least 6 characters" 
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        minLength={6}
                        className="w-full luxury-inset-sm rounded-xl pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/[0.3] tracking-tight"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 text-zinc-500 hover:text-zinc-300 transition-colors"
                        tabIndex={-1}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Mandatory Confirm Password */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider font-mono">
                        Confirm Password <span className="text-rose-400">*</span>
                      </label>
                      {confirmPassword.length > 0 && (
                        <span className={`text-[10px] font-mono ${doPasswordsMatch ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {doPasswordsMatch ? '✓ Passwords match' : '✕ Passwords do not match'}
                        </span>
                      )}
                    </div>
                    <div className="relative flex items-center">
                      <KeyRound className="w-4 h-4 text-zinc-500 absolute left-3.5" />
                      <input 
                        type={showConfirmPassword ? 'text' : 'password'} 
                        placeholder="Re-enter your password" 
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        required
                        minLength={6}
                        className={`w-full luxury-inset-sm rounded-xl pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none tracking-tight transition-colors ${
                          confirmPassword.length > 0 && !doPasswordsMatch ? 'border-rose-500/50' : 'focus:border-white/[0.3]'
                        }`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 text-zinc-500 hover:text-zinc-300 transition-colors"
                        tabIndex={-1}
                      >
                        {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Submit Button: Send 6-Digit OTP to Outlook */}
                  <button 
                    type="submit" 
                    className="w-full luxury-btn-white py-3.5 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50 mt-2" 
                    disabled={loading || !isEmailValidDomain || !email || !name.trim() || !isPasswordValid || !doPasswordsMatch}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-black" />
                        <span>Sending 6-Digit OTP to Outlook...</span>
                      </>
                    ) : (
                      <>
                        <Hash className="w-3.5 h-3.5" />
                        <span>Send 6-Digit OTP to Outlook</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </form>
              ) : (
                /* Step 2: 6-Box Numeric Outlook OTP Verification */
                <div className="space-y-6 text-center">
                  <div className="w-12 h-12 rounded-2xl bg-white/[0.04] border border-white/[0.1] flex items-center justify-center mx-auto text-emerald-400">
                    <Hash className="w-6 h-6" />
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs text-zinc-400">
                      Enter the 6-digit OTP sent to your Outlook inbox:
                      <br />
                      <span className="font-mono text-zinc-200 font-semibold">{email}</span>
                    </p>
                    <p className="text-[11px] text-amber-400/90">
                      Not in Focused Inbox? Check Outlook&apos;s <strong>Other</strong> tab or <strong>Junk Email</strong> folder.
                    </p>
                  </div>

                  {/* 6 Digit Input Boxes */}
                  <div className="flex justify-center gap-2 sm:gap-2.5" onPaste={handleDigitPaste}>
                    {otpDigits.map((digit, idx) => (
                      <input
                        key={idx}
                        ref={(el) => { inputRefs.current[idx] = el; }}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleDigitChange(idx, e.target.value)}
                        onKeyDown={(e) => handleDigitKeyDown(idx, e)}
                        className={`w-11 h-14 sm:w-12 sm:h-14 rounded-2xl bg-[#09090b] border text-center font-mono text-xl font-bold text-white transition-all focus:outline-none ${
                          digit 
                            ? 'border-white text-white shadow-[0_0_12px_rgba(255,255,255,0.15)] ring-1 ring-white/30' 
                            : 'border-white/[0.12] hover:border-white/[0.24] focus:border-white focus:ring-2 focus:ring-white/20'
                        }`}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleVerifyOutlookOtp()}
                    disabled={loading || otpDigits.includes('')}
                    className="w-full luxury-btn-white py-3.5 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-black" />
                        <span>Verifying & Creating Account...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Verify Outlook OTP & Create Account</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setOtpSent(false)}
                      className="text-xs text-zinc-500 hover:text-white transition-colors"
                    >
                      ← Edit details
                    </button>

                    <button
                      type="button"
                      onClick={() => handleSendOutlookOtp()}
                      disabled={cooldown > 0 || loading}
                      className="text-xs text-zinc-400 hover:text-white transition-colors inline-flex items-center gap-1.5 disabled:opacity-40"
                    >
                      <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                      <span>{cooldown > 0 ? `Resend (${cooldown}s)` : 'Resend OTP'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: SIGN IN (PURE FIREBASE AUTH) */}
          {tab === 'signin' && (
            <div>
              <form onSubmit={handleSignIn} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider font-mono">
                      Institutional Email
                    </label>
                    {!isEmailValidDomain && (
                      <span className="text-[10px] font-mono text-amber-400">
                        Must end with @{collegeDomain}
                      </span>
                    )}
                  </div>
                  <div className="relative flex items-center">
                    <Mail className="w-4 h-4 text-zinc-500 absolute left-3.5" />
                    <input 
                      type="email" 
                      placeholder={`ch.sc.u4xxxxxxxx@${collegeDomain}`} 
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      className={`w-full luxury-inset-sm rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none tracking-tight transition-colors ${
                        !isEmailValidDomain ? 'border-amber-500/50' : 'focus:border-white/[0.3]'
                      }`}
                    />
                  </div>
                </div>

                {!isForgot && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider font-mono">
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => setIsForgot(true)}
                        className="text-[10px] text-zinc-400 hover:text-white transition-colors"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative flex items-center">
                      <Lock className="w-4 h-4 text-zinc-500 absolute left-3.5" />
                      <input 
                        type={showPassword ? 'text' : 'password'} 
                        placeholder="••••••••" 
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        className="w-full luxury-inset-sm rounded-xl pl-10 pr-10 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-white/[0.3] tracking-tight"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 text-zinc-500 hover:text-zinc-300 transition-colors"
                        tabIndex={-1}
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <button 
                  type="submit" 
                  className="w-full luxury-btn-white py-3.5 rounded-2xl text-xs font-semibold flex items-center justify-center gap-2 disabled:opacity-50 mt-2" 
                  disabled={loading || !isEmailValidDomain || !email}
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-black" />
                      <span>Authorizing...</span>
                    </>
                  ) : (
                    <>
                      <span>{isForgot ? 'Send Password Reset Link' : 'Sign In to Campus Exchange'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </form>

              {isForgot && (
                <div className="text-center pt-2">
                  <button
                    type="button"
                    onClick={() => setIsForgot(false)}
                    className="text-xs text-zinc-400 hover:text-white transition-colors"
                  >
                    ← Back to Sign In
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Institutional Single Account Badge */}
          <div className="pt-4 border-t border-white/[0.08] flex items-center gap-2 text-[11px] text-zinc-400 justify-center">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="tracking-tight">
              One verified account per @{collegeDomain} student
            </span>
          </div>
        </div>

        <p className="text-[11px] text-zinc-600 font-mono tracking-tight">
          Protected Institutional Gateway · Firebase & Outlook OTP
        </p>

      </div>
    </div>
  );
}
