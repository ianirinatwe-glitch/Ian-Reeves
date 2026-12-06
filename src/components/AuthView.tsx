import React, { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import {
  Compass,
  Mail,
  Lock,
  User as UserIcon,
  ArrowRight,
  AlertCircle,
  X,
} from "lucide-react";
import {
  auth,
  signInWithGoogle,
  registerUserProfile,
} from "../lib/firebase";
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
} from "firebase/auth";
import {
  SpatialGlassCard,
  FollowText,
  SilkPageTransition,
  GlassShatterSurface,
} from "./LiquidGlass";

interface AuthViewProps {
  onAuthSuccess: () => void;
}

export function AuthView({ onAuthSuccess }: AuthViewProps) {
  const prefersReduced = useReducedMotion();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const switchMode = (newMode: "signin" | "signup" | "forgot") => {
    setMode(newMode);
    setErrorMessage("");
    setSuccessMessage("");
    setConfirmPassword("");
    setFullName("");
  };

  const handleEmailAction = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage("");
    setSuccessMessage("");
    setLoading(true);

    try {
      if (mode === "signin") {
        if (!email || !password)
          throw new Error("Please enter your email and password.");
        const res = await signInWithEmailAndPassword(auth, email, password);
        if (res.user) {
          await registerUserProfile(res.user);
          onAuthSuccess();
        }
      } else if (mode === "signup") {
        if (!email || !password || !fullName) {
          throw new Error("All fields are required for profile generation.");
        }
        if (password !== confirmPassword) {
          throw new Error("Target confirmation passwords do not match.");
        }
        if (password.length < 6) {
          throw new Error(
            "For safety, passwords must be at least 6 characters."
          );
        }
        const res = await createUserWithEmailAndPassword(
          auth,
          email,
          password
        );
        if (res.user) {
          await registerUserProfile({
            ...res.user,
            displayName: fullName,
          } as any);
          onAuthSuccess();
        }
      } else if (mode === "forgot") {
        if (!email) throw new Error("Please enter your email address first.");
        await sendPasswordResetEmail(auth, email);
        setSuccessMessage(
          "A password recovery link has been transmitted to your inbox."
        );
      }
    } catch (err: any) {
      console.error("Auth Exception:", err);
      let friendlyMessage = err.message;
      if (err.code === "auth/user-not-found") {
        friendlyMessage = "No aerospace user registered under this identity.";
      } else if (err.code === "auth/wrong-password") {
        friendlyMessage = "Invalid credentials. Please re-authenticate.";
      } else if (err.code === "auth/email-already-in-use") {
        friendlyMessage =
          "Another researcher is registered with this email address.";
      }
      setErrorMessage(friendlyMessage);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setErrorMessage("");
    setSuccessMessage("");
    setLoading(true);
    try {
      await signInWithGoogle();
      onAuthSuccess();
    } catch (err: any) {
      console.error("Google Auth Exception:", err);
      const errMsg = err.message || "";
      const errCode = err.code || "";

      if (
        errCode === "auth/popup-closed-by-user" ||
        errMsg.includes("closed-by-user") ||
        errCode === "auth/cancelled-popup-request"
      ) {
        setErrorMessage(
          "The Google Authentication popup was closed. If you are using the embedded AI Studio preview iframe, please use Email & Password below or open the applet in a New Tab."
        );
      } else if (errCode === "auth/popup-blocked" || errMsg.includes("blocked")) {
        setErrorMessage(
          "Google Auth popup was blocked by your browser. Allow popups, use Email & Password below, or open in a New Tab."
        );
      } else {
        setErrorMessage(
          "Google certification handshake rejected: " +
            (err.message || "Unknown error. Please try again.")
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#06080D] flex overflow-hidden font-sans text-[#F8FAFC] relative antialiased selection:bg-sky-300/20">
      {/* Subtle spatial refraction backdrop */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_90%_70%_at_30%_20%,rgba(125,211,252,0.075)_0%,transparent_65%)] pointer-events-none" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_80%,rgba(212,196,174,0.05)_0%,transparent_55%)] pointer-events-none" />

      {/* LEFT SIDE (58% Desktop Width): Aerospace Spatial Scene */}
      <div className="hidden md:flex md:w-[58%] border-r border-white/[0.08] pointer-events-none relative flex-col justify-between p-12 overflow-hidden select-none">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,rgba(125,211,252,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(125,211,252,0.04)_1px,transparent_1px)] bg-[size:4rem_4rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_45%,#000_70%,transparent_100%)] opacity-45" />

        {/* Top Branding */}
        <div className="z-10 flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl liquid-glass-floating flex items-center justify-center text-[#7DD3FC]">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-medium font-display tracking-wide text-white uppercase">
              PROJECT OMEGA
            </h1>
            <p className="text-[9px] font-mono text-[#7DD3FC] uppercase tracking-widest">
              Aerodynamic Analysis Suite · Workstation Gate
            </p>
          </div>
        </div>

        {/* Central Spatial Rocket Assembly Illustration */}
        <div className="z-10 flex-1 flex flex-col items-center justify-center relative">
          <motion.div
            className="relative flex flex-col items-center select-none"
            animate={prefersReduced ? undefined : { y: [0, -8, 0] }}
            transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
          >
            <div className="liquid-glass-primary p-10 rounded-full">
              <svg
                className="w-24 h-44 text-[#F8FAFC]/90"
                viewBox="0 0 100 200"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path
                  d="M50 15C50 15 32 45 32 75C32 80 32 140 32 140L50 148L68 140C68 140 68 80 68 75C68 45 50 15 50 15Z"
                  fill="#0B1120"
                  stroke="#7DD3FC"
                  strokeWidth="1.5"
                />
                <rect x="42" y="75" width="16" height="65" fill="#E2E8F0" rx="1" />
                <line
                  x1="50"
                  y1="85"
                  x2="50"
                  y2="135"
                  stroke="#7DD3FC"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx="50"
                  cy="100"
                  r="4.5"
                  fill="#0B1120"
                  stroke="#D4C4AE"
                  strokeWidth="1.2"
                />
                <path
                  d="M32 120L15 145V153H32V120Z"
                  fill="#0B1120"
                  stroke="#7DD3FC"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <path
                  d="M68 120L85 145V153H68V120Z"
                  fill="#0B1120"
                  stroke="#7DD3FC"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </motion.div>
        </div>

        <div className="z-10 font-mono text-[9px] text-[#94A3B8]/70 flex items-center justify-between uppercase">
          <span>SECURE INGRESS v1.8</span>
          <span>ACCREDITED RESEARCH ACCESS</span>
        </div>
      </div>

      {/* RIGHT SIDE (42% Width): Liquid Glass Floating Credential Card */}
      <div className="w-full md:w-[42%] flex flex-col justify-center p-6 sm:p-10 lg:p-14 relative z-10">
        <SpatialGlassCard
          variant="primary"
          tiltStrength={1.6}
          className="w-full max-w-md mx-auto p-7 sm:p-8"
        >
          <div className="space-y-6">
            <div className="space-y-2">
              <div className="flex md:hidden items-center space-x-2.5 mb-4 text-white text-base font-medium font-display">
                <Compass className="w-5 h-5 text-[#7DD3FC]" />
                <span className="tracking-wide">PROJECT OMEGA</span>
              </div>

              <FollowText as="div" strength={2}>
                <h2 className="text-2xl font-normal font-display text-white">
                  {mode === "signin" && "System Ingress"}
                  {mode === "signup" && "Generate Profile"}
                  {mode === "forgot" && "Reset Parameters"}
                </h2>
              </FollowText>
              <p className="text-xs text-[#94A3B8] font-display italic">
                {mode === "signin" &&
                  "Enter your aerospace workstation credentials below."}
                {mode === "signup" &&
                  "Generate credential key for persistent flight analysis."}
                {mode === "forgot" &&
                  "Send recovery payload to your registered email."}
              </p>
            </div>

            {/* Dismissible Glass Shatter Alerts */}
            <GlassShatterSurface
              visible={Boolean(errorMessage)}
              onExited={() => setErrorMessage("")}
            >
              <div className="liquid-glass-dark border-accent-danger/40 text-rose-200 p-3 rounded-xl text-xs flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-accent-danger" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage("")}
                  className="p-0.5 text-text-dim hover:text-text-bright cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </GlassShatterSurface>

            <GlassShatterSurface
              visible={Boolean(successMessage)}
              onExited={() => setSuccessMessage("")}
            >
              <div className="liquid-glass-dark border-accent-success/40 text-teal-200 p-3 rounded-xl text-xs flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <Compass className="w-4 h-4 shrink-0 mt-0.5 text-accent-success" />
                  <span>{successMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setSuccessMessage("")}
                  className="p-0.5 text-text-dim hover:text-text-bright cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </GlassShatterSurface>

            {/* Form with Silk Page Transition on mode switch */}
            <SilkPageTransition sectionKey={`auth-mode-${mode}`}>
              <form onSubmit={handleEmailAction} className="space-y-4">
                {mode === "signup" && (
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-[#94A3B8] uppercase tracking-wider block">
                      Full Researcher Name
                    </label>
                    <div className="relative">
                      <UserIcon className="absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]/60" />
                      <input
                        type="text"
                        required
                        placeholder="Evelyn Chase, Ph.D."
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="glass-input w-full py-2.5 pl-10 pr-4 text-xs"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-[#94A3B8] uppercase tracking-wider block">
                    Official Identifier (Email)
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]/60" />
                    <input
                      type="email"
                      required
                      placeholder="evelyn.chase@domain.edu"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="glass-input w-full py-2.5 pl-10 pr-4 text-xs"
                    />
                  </div>
                </div>

                {mode !== "forgot" && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[10px] font-mono text-[#94A3B8] uppercase tracking-wider">
                        Password Key
                      </label>
                      {mode === "signin" && (
                        <button
                          type="button"
                          onClick={() => switchMode("forgot")}
                          className="text-[10px] font-mono text-[#7DD3FC] hover:underline cursor-pointer"
                        >
                          Forgot?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]/60" />
                      <input
                        type="password"
                        required
                        placeholder="••••••••••••"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        className="glass-input w-full py-2.5 pl-10 pr-4 text-xs"
                      />
                    </div>
                  </div>
                )}

                {mode === "signup" && (
                  <div className="space-y-1">
                    <label className="text-[10px] font-mono text-[#94A3B8] uppercase tracking-wider block">
                      Verify Password Key
                    </label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-2.5 h-4 w-4 text-[#94A3B8]/60" />
                      <input
                        type="password"
                        required
                        placeholder="••••••••••••"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        className="glass-input w-full py-2.5 pl-10 pr-4 text-xs"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="button-satin-active w-full font-display text-[12px] font-bold py-2.5 rounded-xl flex items-center justify-center space-x-1.5 cursor-pointer disabled:opacity-50"
                >
                  <span className="tracking-wide">
                    {loading
                      ? "PROCESSING..."
                      : mode === "signin"
                      ? "AUTHORIZE USER"
                      : mode === "signup"
                      ? "COMMIT PROFILE"
                      : "SEND RECOVERY"}
                  </span>
                  {!loading && <ArrowRight className="w-3.5 h-3.5" />}
                </button>
              </form>
            </SilkPageTransition>

            {mode === "signin" && (
              <div className="space-y-4">
                <div className="relative flex items-center">
                  <div className="flex-grow border-t border-white/10" />
                  <span className="flex-shrink font-mono text-[9px] text-[#94A3B8]/70 px-3 uppercase tracking-widest">
                    OR HANDSHAKE VIA
                  </span>
                  <div className="flex-grow border-t border-white/10" />
                </div>

                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="button-satin w-full font-display text-[11px] font-semibold text-white tracking-wider py-2.5 rounded-xl flex items-center justify-center space-x-2 cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none">
                    <path
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      fill="#4285F4"
                    />
                    <path
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      fill="#34A853"
                    />
                    <path
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                      fill="#FBBC05"
                    />
                    <path
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                      fill="#EA4335"
                    />
                  </svg>
                  <span className="tracking-wide">CONTINUE WITH GOOGLE</span>
                </button>
              </div>
            )}

            <div className="text-center pt-1">
              {mode === "signin" && (
                <p className="text-xs text-[#94A3B8]">
                  No research key?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("signup")}
                    className="text-[#7DD3FC] hover:underline font-semibold cursor-pointer"
                  >
                    Generate Profile
                  </button>
                </p>
              )}

              {mode === "signup" && (
                <p className="text-xs text-[#94A3B8]">
                  Already registered?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("signin")}
                    className="text-[#7DD3FC] hover:underline font-semibold cursor-pointer"
                  >
                    Sign In
                  </button>
                </p>
              )}

              {mode === "forgot" && (
                <button
                  type="button"
                  onClick={() => switchMode("signin")}
                  className="text-xs text-[#7DD3FC] hover:underline font-semibold cursor-pointer"
                >
                  Return to Systems Check
                </button>
              )}
            </div>
          </div>
        </SpatialGlassCard>
      </div>
    </div>
  );
}
