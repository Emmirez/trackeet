import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import * as yup from "yup";
import {
  Eye,
  EyeOff,
  Mail,
  Lock,
  User,
  Building2,
  Phone,
  ArrowRight,
  CheckCircle,
  ArrowLeft,
  Store,
} from "lucide-react";
import { authAPI } from "../../services/api.js";
import toast from "react-hot-toast";
import Navbar from "../landing/Navbar.jsx";
import Footer from "../landing/Footer.jsx";
import { useSearchParams } from "react-router-dom";
import { useNavigate, useLocation } from "react-router-dom";
import GoogleButton from "../../components/auth/GoogleButton.jsx";
import useAuthStore from "../../store/authStore.js";
import api from "../../services/api.js";

const CATEGORIES = [
  {
    value: "fashion",
    emoji: "👗",
    label: "Fashion & Clothing",
    desc: "Clothes, shoes, accessories",
  },
  {
    value: "food",
    emoji: "🍔",
    label: "Food & Catering",
    desc: "Restaurants, caterers, vendors",
  },
  {
    value: "beauty",
    emoji: "💅",
    label: "Beauty & Salon",
    desc: "Hair, nails, makeup, spa",
  },
  {
    value: "pharmacy",
    emoji: "💊",
    label: "Pharmacy",
    desc: "Drugs, supplements, medical",
  },
  {
    value: "electronics",
    emoji: "📱",
    label: "Electronics",
    desc: "Phones, gadgets, repairs",
  },
  {
    value: "pos",
    emoji: "💳",
    label: "POS & Financial Services",
    desc: "POS, transfers, financial",
  },
  {
    value: "grocery",
    emoji: "🛒",
    label: "Grocery & Supermarket",
    desc: "Food items, provisions",
  },
  {
    value: "furniture",
    emoji: "🪑",
    label: "Furniture",
    desc: "Furniture, decor, fittings",
  },
  {
    value: "home_services",
    emoji: "🔧",
    label: "Home Services",
    desc: "Plumbers, electricians, cleaners",
  },
  {
    value: "printing",
    emoji: "🖨️",
    label: "Printing & Branding",
    desc: "Flyers, banners, branding",
  },
  {
    value: "freelance",
    emoji: "💻",
    label: "Freelancers & Creatives",
    desc: "Designers, developers, writers",
  },
  {
    value: "general",
    emoji: "🏪",
    label: "General Business",
    desc: "Any other business type",
  },
];

// Nigerian mobile: 0803…, 0703…, 0906…, +234803…, 234803…
const NG_PHONE = /^(?:\+?234|0)[789][01]\d{8}$/;
const cleanPhone = (v = "") => v.replace(/[\s\-()]/g, "");
const PHONE_MSG = "Enter a valid phone number, e.g. 0803 123 4567";

const schema = yup.object({
  firstName: yup.string().trim().required("First name required"),
  lastName: yup.string().trim().required("Last name required"),
  businessName: yup.string().trim().required("Business name required"),
  email: yup.string().trim().lowercase().email("Invalid email").required("Email required"),
  phone: yup
    .string()
    .required("Phone required")
    .test("ng-phone", PHONE_MSG, (v) => NG_PHONE.test(cleanPhone(v))),
  password: yup
    .string()
    .min(6, "Password must be at least 6 characters")
    .required(),
  confirmPassword: yup
    .string()
    .oneOf([yup.ref("password")], "Passwords do not match")
    .required("Please confirm your password"),
});

export default function RegisterPage() {
  const [showPwd, setShowPwd] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [showVerifyMessage, setShowVerifyMessage] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [resending, setResending] = useState(false);
  const [step, setStep] = useState(1);
  const [selectedCategory, setSelectedCategory] = useState("");

  const [searchParams] = useSearchParams();
  const refCode = searchParams.get("ref") || "";

  const [referralCode, setReferralCode] = useState(refCode);
  const [showReferralInput, setShowReferralInput] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  // Google sign up: holds the Google token + name while we ask for business details
  const [google, setGoogle] = useState(() =>
    location.state?.googleCredential
      ? {
          credential: location.state.googleCredential,
          ...location.state.googleProfile,
        }
      : null,
  );
  const [gBusiness, setGBusiness] = useState("");
  const [gPhone, setGPhone] = useState("");

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: yupResolver(schema),
  });

  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", h);
    return () => window.removeEventListener("scroll", h);
  }, []);

  // const onSubmit = async (data) => {
  //   setIsLoading(true);
  //   try {
  //     await authAPI.register({ ...data, businessCategory: selectedCategory, ref: refCode || undefined });
  //     setRegisteredEmail(data.email);
  //     setShowVerifyMessage(true);
  //   } catch (err) {
  //     toast.error(
  //       err.response?.data?.message || err.message || "Registration failed",
  //     );
  //   } finally {
  //     setIsLoading(false);
  //   }
  // };

  const onSubmit = async (data) => {
    setIsLoading(true);
    try {
      const res = await authAPI.register({
        ...data,
        phone: cleanPhone(data.phone),
        businessCategory: selectedCategory,
        ref: refCode || referralCode || undefined,
      });
      const { token, user } = res.data;

      // Log user in directly
      api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
      useAuthStore.getState().setUser(user);
      useAuthStore.getState().setToken(token);

      toast.success("Welcome to Trackeet! 🎉");
      navigate("/dashboard");
    } catch (err) {
      toast.error(
        err.response?.data?.message || err.message || "Registration failed",
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogle = async (credential, extra = {}) => {
    setIsLoading(true);
    try {
      const res = await authAPI.google({
        credential,
        businessCategory: selectedCategory,
        ref: refCode || referralCode || undefined,
        ...extra,
      });

      // New user → show the short business form
      if (res.data.needsProfile) {
        setGoogle({ credential, ...res.data.profile });
        return;
      }

      if (res.data.requires2FA) {
        toast("This account uses 2FA. Please sign in.", { icon: "🔐" });
        navigate("/login");
        return;
      }

      const { token, user, isNew } = res.data;
      api.defaults.headers.common["Authorization"] = `Bearer ${token}`;
      useAuthStore.getState().setUser(user);
      useAuthStore.getState().setToken(token);
      toast.success(isNew ? "Welcome to Trackeet! 🎉" : "Welcome back!");
      navigate("/dashboard");
    } catch (err) {
      const msg = err.response?.data?.message || "Google sign-up failed";
      toast.error(msg);
      if (err.response?.status === 401) setGoogle(null); // token expired
    } finally {
      setIsLoading(false);
    }
  };

  const submitGoogle = (e) => {
    e.preventDefault();
    if (!google.firstName?.trim()) return toast.error("First name required");
    if (!gBusiness.trim()) return toast.error("Business name required");
    if (!gPhone.trim()) return toast.error("Phone required");
    if (!NG_PHONE.test(cleanPhone(gPhone))) return toast.error(PHONE_MSG);
    handleGoogle(google.credential, {
      firstName: google.firstName.trim(),
      lastName: (google.lastName || "").trim(),
      businessName: gBusiness.trim(),
      phone: cleanPhone(gPhone),
    });
  };

  const handleResend = async () => {
    setResending(true);
    try {
      await authAPI.resendVerification(registeredEmail);
      toast.success("Verification email resent! Check inbox and spam.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to resend");
    } finally {
      setResending(false);
    }
  };

  return (
    <div className="font-poppins min-h-screen flex flex-col">
      <Navbar scrolled={scrolled} />

      <div className="flex-1 flex items-center justify-center bg-gradient-to-br from-primary-50 via-white to-purple-50 dark:from-dark dark:via-surface dark:to-dark px-4 py-32">
        <div className="w-full max-w-lg">
          <div className="text-center mb-8">
            <img
              src="/Trackeet-logo.png"
              alt="Trackeet"
              className="w-14 h-14 mx-auto mb-4"
            />
            {!showVerifyMessage && (
              <>
                <h1 className="text-2xl font-bold text-dark dark:text-white">
                  {step === 1
                    ? "What type of business?"
                    : "Create free account"}
                </h1>
                <p className="text-dark-500 dark:text-gray-400 mt-1">
                  {step === 1
                    ? "We'll customize Trackeet for your industry"
                    : "5 invoices free. No credit card needed."}
                </p>
                <div className="flex items-center justify-center gap-2 mt-4">
                  {[1, 2].map((s) => (
                    <div
                      key={s}
                      className={`h-1.5 rounded-full transition-all ${
                        s === step
                          ? "w-8 bg-primary"
                          : s < step
                            ? "w-4 bg-primary/40"
                            : "w-4 bg-gray-200"
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>

          {showVerifyMessage ? (
            <div className="card text-center space-y-5">
              <div className="w-20 h-20 bg-success-light rounded-full flex items-center justify-center mx-auto">
                <CheckCircle size={40} className="text-success" />
              </div>
              <div>
                <h2 className="text-xl font-black text-dark dark:text-white">
                  Account Created! 🎉
                </h2>
                <p className="text-dark-400 text-sm mt-1">
                  Your Trackeet account has been successfully created.
                </p>
              </div>
              <div className="p-4 bg-primary-light dark:bg-primary/10 rounded-xl text-left">
                <p className="text-sm font-semibold text-dark dark:text-white mb-1">
                  📧 Check your email
                </p>
                <p className="text-sm text-dark-400">
                  We sent a verification link to{" "}
                  <strong className="text-dark dark:text-white">
                    {registeredEmail}
                  </strong>
                  . Click the link to verify and activate your account.
                </p>
              </div>
              <div className="p-3 bg-warning-light rounded-xl text-left">
                <p className="text-xs font-semibold text-warning">
                  📬 Can't find the email?
                </p>
                <p className="text-xs text-dark-500 mt-0.5">
                  Check your <strong>spam or junk folder</strong> and mark it as
                  "Not Spam".
                </p>
              </div>
              <button
                onClick={handleResend}
                disabled={resending}
                className="text-sm text-primary font-semibold hover:underline disabled:opacity-50"
              >
                {resending ? "Sending..." : "Resend verification email →"}
              </button>
              <Link to="/login" className="btn btn-primary w-full">
                Go to Login <ArrowRight size={16} />
              </Link>
              <p className="text-xs text-dark-400">
                Once verified, log in with your email and password.
              </p>
            </div>
          ) : step === 1 ? (
            <div className="card">
              <div className="grid grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1 no-scrollbar">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat.value}
                    onClick={() => setSelectedCategory(cat.value)}
                    className={`flex flex-col items-start gap-1 p-3 rounded-2xl border-2 transition-all text-left
                      ${
                        selectedCategory === cat.value
                          ? "bg-primary-light border-primary"
                          : "border-dark-200 dark:border-gray-700 hover:border-primary/40"
                      }`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="text-2xl">{cat.emoji}</span>
                      {selectedCategory === cat.value && (
                        <div className="w-5 h-5 bg-primary rounded-full flex items-center justify-center">
                          <CheckCircle size={12} className="text-white" />
                        </div>
                      )}
                    </div>
                    <p
                      className={`text-sm font-bold leading-tight ${selectedCategory === cat.value ? "text-primary" : "text-dark dark:text-white"}`}
                    >
                      {cat.label}
                    </p>
                    <p className="text-xs text-dark-400 leading-tight">
                      {cat.desc}
                    </p>
                  </button>
                ))}
              </div>

              <button
                onClick={() => {
                  if (!selectedCategory)
                    return toast.error("Please select your business type");
                  setStep(2);
                }}
                className="btn btn-primary w-full mt-4"
              >
                Continue <ArrowRight size={16} />
              </button>

              <p className="text-center text-sm text-dark-500 mt-4">
                Already have an account?{" "}
                <Link
                  to="/login"
                  className="text-primary font-semibold hover:underline"
                >
                  Sign in
                </Link>
              </p>
            </div>
          ) : (
            <div className="card">
              {/* Referral code */}
              {refCode ? (
                <div className="flex items-center gap-2 mb-4 p-3 bg-success-light rounded-xl border border-success/20">
                  <span className="text-lg">🎁</span>
                  <div>
                    <p className="text-xs font-bold text-success">
                      Referral code applied: {refCode}
                    </p>
                    <p className="text-xs text-dark-400">
                      You'll get 1 free month when you upgrade to any paid plan
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mb-4">
                  {!showReferralInput ? (
                    <button
                      type="button"
                      onClick={() => setShowReferralInput(true)}
                      className="text-xs text-primary font-semibold hover:underline flex items-center gap-1"
                    >
                      🎁 Have a referral code?
                    </button>
                  ) : (
                    <div className="flex gap-2 items-center">
                      <input
                        value={referralCode}
                        onChange={(e) =>
                          setReferralCode(e.target.value.toUpperCase())
                        }
                        placeholder="Enter referral code"
                        className="input flex-1 font-mono font-bold text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setShowReferralInput(false);
                          setReferralCode("");
                        }}
                        className="text-xs text-dark-400 hover:text-danger"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                  {referralCode && (
                    <p className="text-xs text-success font-semibold mt-1">
                      🎁 You'll get 1 free month when you upgrade!
                    </p>
                  )}
                </div>
              )}
              {/* Selected category badge */}
              <div className="flex items-center gap-2 mb-4 p-3 bg-primary-light rounded-xl">
                <span className="text-xl">
                  {CATEGORIES.find((c) => c.value === selectedCategory)?.emoji}
                </span>
                <div className="flex-1">
                  <p className="text-sm font-bold text-primary">
                    {
                      CATEGORIES.find((c) => c.value === selectedCategory)
                        ?.label
                    }
                  </p>
                  <p className="text-xs text-dark-400">
                    Trackeet will be customized for your industry
                  </p>
                </div>
                <button
                  onClick={() => setStep(1)}
                  className="text-xs text-primary font-semibold hover:underline"
                >
                  Change
                </button>
              </div>

              {google ? (
                <form onSubmit={submitGoogle} className="space-y-4">
                  <div className="flex items-center gap-3 p-3 rounded-xl border border-dark-200 dark:border-gray-700">
                    <svg viewBox="0 0 48 48" className="w-6 h-6 flex-shrink-0">
                      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
                    </svg>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs text-dark-400">Signing up with Google</p>
                      <p className="text-sm font-semibold text-dark dark:text-white truncate">
                        {google.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setGoogle(null)}
                      className="text-xs text-primary font-semibold hover:underline flex-shrink-0"
                    >
                      Change
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { n: "firstName", l: "First Name" },
                      { n: "lastName", l: "Last Name" },
                    ].map((f) => (
                      <div key={f.n}>
                        <label className="input-label">{f.l}</label>
                        <div className="relative">
                          <User
                            size={15}
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400"
                          />
                          <input
                            value={google[f.n] || ""}
                            onChange={(e) =>
                              setGoogle((g) => ({ ...g, [f.n]: e.target.value }))
                            }
                            className="input pl-9"
                            placeholder={f.l}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div>
                    <label className="input-label">Business Name</label>
                    <div className="relative">
                      <Building2
                        size={15}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400"
                      />
                      <input
                        value={gBusiness}
                        onChange={(e) => setGBusiness(e.target.value)}
                        placeholder="e.g. Amaka Fashion Store"
                        className="input pl-9"
                        autoFocus
                      />
                    </div>
                  </div>

                  <div>
                    <label className="input-label">Phone Number</label>
                    <div className="relative">
                      <Phone
                        size={15}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400"
                      />
                      <input
                        value={gPhone}
                        onChange={(e) => setGPhone(e.target.value)}
                        type="tel"
                        autoComplete="tel"
                        inputMode="tel"
                        placeholder="+234 800 000 0000"
                        className="input pl-9"
                      />
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setStep(1)}
                      className="btn btn-ghost border border-dark-200 dark:border-gray-700 px-4"
                    >
                      <ArrowLeft size={16} />
                    </button>
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="btn btn-primary flex-1"
                    >
                      {isLoading ? (
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <>
                          <Store size={16} /> Create Account
                        </>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                <>
              <GoogleButton
                text="signup_with"
                onCredential={(c) => handleGoogle(c)}
                disabled={isLoading}
              />

              <div className="relative my-5">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-dark-200 dark:border-gray-700" />
                </div>
                <div className="relative flex justify-center">
                  <span className="bg-white dark:bg-surface px-3 text-xs text-dark-400">
                    or sign up with email
                  </span>
                </div>
              </div>

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { n: "firstName", l: "First Name" },
                    { n: "lastName", l: "Last Name" },
                  ].map((f) => (
                    <div key={f.n}>
                      <label className="input-label">{f.l}</label>
                      <div className="relative">
                        <User
                          size={15}
                          className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400"
                        />
                        <input
                          {...register(f.n)}
                          className={`input pl-9 ${errors[f.n] ? "border-danger" : ""}`}
                          placeholder={f.l}
                        />
                      </div>
                      {errors[f.n] && (
                        <p className="input-error">{errors[f.n].message}</p>
                      )}
                    </div>
                  ))}
                </div>

                {[
                  {
                    n: "businessName",
                    l: "Business Name",
                    i: Building2,
                    t: "text",
                    p: "e.g. Amaka Fashion Store",
                    a: "organization",
                  },
                  {
                    n: "email",
                    l: "Email Address",
                    i: Mail,
                    t: "email",
                    p: "you@business.com",
                    a: "email",
                  },
                  {
                    n: "phone",
                    l: "Phone Number",
                    i: Phone,
                    t: "tel",
                    p: "+234 800 000 0000",
                    a: "tel",
                  },
                ].map((f) => (
                  <div key={f.n}>
                    <label className="input-label">{f.l}</label>
                    <div className="relative">
                      <f.i
                        size={15}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400"
                      />
                      <input
                        {...register(f.n)}
                        type={f.t}
                        autoComplete={f.a}
                        placeholder={f.p}
                        className={`input pl-9 ${errors[f.n] ? "border-danger" : ""}`}
                      />
                    </div>
                    {errors[f.n] && (
                      <p className="input-error">{errors[f.n].message}</p>
                    )}
                  </div>
                ))}

                <div>
                  <label className="input-label">Password</label>
                  <div className="relative">
                    <Lock
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400"
                    />
                    <input
                      {...register("password")}
                      type={showPwd ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Min 6 characters"
                      className={`input pl-9 pr-9 ${errors.password ? "border-danger" : ""}`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPwd(!showPwd)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-400"
                    >
                      {showPwd ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="input-error">{errors.password.message}</p>
                  )}
                </div>

                <div>
                  <label className="input-label">Confirm Password</label>
                  <div className="relative">
                    <Lock
                      size={15}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-400"
                    />
                    <input
                      {...register("confirmPassword")}
                      type={showPwd ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="Re-enter your password"
                      className={`input pl-9 pr-9 ${errors.confirmPassword ? "border-danger" : ""}`}
                    />
                  </div>
                  {errors.confirmPassword && (
                    <p className="input-error">
                      {errors.confirmPassword.message}
                    </p>
                  )}
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setStep(1)}
                    className="btn btn-ghost border border-dark-200 dark:border-gray-700 px-4"
                  >
                    <ArrowLeft size={16} />
                  </button>
                  <button
                    type="submit"
                    disabled={isLoading}
                    className="btn btn-primary flex-1"
                  >
                    {isLoading ? (
                      <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <>
                        <Store size={16} /> Create Account
                      </>
                    )}
                  </button>
                </div>
              </form>
                </>
              )}

              <p className="text-center text-sm text-dark-500 mt-4">
                Already have an account?{" "}
                <Link
                  to="/login"
                  className="text-primary font-semibold hover:underline"
                >
                  Sign in
                </Link>
              </p>
            </div>
          )}
        </div>
      </div>

      <Footer />
    </div>
  );
}
