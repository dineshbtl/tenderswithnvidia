import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/supabaseClient";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "sonner";
import { Shield, Loader2, Mail, Lock, ArrowRight, UserPlus } from "lucide-react";

const VECTORS = (
  <svg
    className="auth-vectors"
    viewBox="0 0 1440 900"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    preserveAspectRatio="xMidYMid slice"
  >
    <defs>
      <linearGradient id="glow1" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stopColor="hsl(42 100% 55%)" stopOpacity="0.12" />
        <stop offset="100%" stopColor="hsl(42 100% 55%)" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="glow2" x1="1" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="hsl(255 50% 60%)" stopOpacity="0.1" />
        <stop offset="100%" stopColor="hsl(235 55% 22%)" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="lineGrad" x1="0" y1="0" x2="1" y2="0">
        <stop offset="0%" stopColor="hsl(42 100% 55%)" stopOpacity="0" />
        <stop offset="50%" stopColor="hsl(42 100% 55%)" stopOpacity="0.15" />
        <stop offset="100%" stopColor="hsl(42 100% 55%)" stopOpacity="0" />
      </linearGradient>
    </defs>

    {/* large ambient circles */}
    <circle cx="200" cy="150" r="320" fill="url(#glow1)" />
    <circle cx="1300" cy="750" r="400" fill="url(#glow2)" />
    <circle cx="900" cy="100" r="180" fill="url(#glow1)" />

    {/* grid dots */}
    {Array.from({ length: 18 }).map((_, col) =>
      Array.from({ length: 11 }).map((_, row) => (
        <circle
          key={`${col}-${row}`}
          cx={col * 82 + 20}
          cy={row * 82 + 20}
          r="1"
          fill="hsl(235 25% 45%)"
          opacity={0.2}
        />
      ))
    )}

    {/* diagonal accent lines */}
    <line x1="0" y1="600" x2="500" y2="100" stroke="url(#lineGrad)" strokeWidth="1" />
    <line x1="940" y1="900" x2="1440" y2="400" stroke="url(#lineGrad)" strokeWidth="1" />
    <line x1="400" y1="900" x2="800" y2="500" stroke="url(#lineGrad)" strokeWidth="0.5" />

    {/* abstract hexagon outlines */}
    <polygon
      points="720,80 780,115 780,185 720,220 660,185 660,115"
      fill="none"
      stroke="hsl(42 100% 55%)"
      strokeWidth="0.5"
      opacity="0.12"
    />
    <polygon
      points="1200,600 1260,635 1260,705 1200,740 1140,705 1140,635"
      fill="none"
      stroke="hsl(255 50% 60%)"
      strokeWidth="0.5"
      opacity="0.1"
    />
    <polygon
      points="180,500 230,530 230,590 180,620 130,590 130,530"
      fill="none"
      stroke="hsl(42 100% 55%)"
      strokeWidth="0.5"
      opacity="0.08"
    />

    {/* floating rings */}
    <circle cx="1100" cy="200" r="40" fill="none" stroke="hsl(42 100% 55%)" strokeWidth="0.5" opacity="0.1" />
    <circle cx="340" cy="700" r="55" fill="none" stroke="hsl(255 50% 45%)" strokeWidth="0.5" opacity="0.08" />
  </svg>
);

const CSS = `
@keyframes auth-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-8px); }
}
@keyframes auth-fade-up {
  from { opacity: 0; transform: translateY(20px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes auth-pulse-ring {
  0% { transform: scale(1); opacity: 0.3; }
  100% { transform: scale(1.6); opacity: 0; }
}
@keyframes auth-shimmer {
  0% { background-position: -200% center; }
  100% { background-position: 200% center; }
}

.auth-root {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(145deg, hsl(225 25% 97%), hsl(225 30% 94%), hsl(235 22% 95%));
  position: relative;
  overflow: hidden;
  padding: 24px;
}

.auth-vectors {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  z-index: 0;
}

.auth-wrapper {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 32px;
  animation: auth-fade-up 0.7s ease-out;
  width: 100%;
  max-width: 420px;
}

/* logo */
.auth-logo-block {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}
.auth-logo-ring {
  position: relative;
  width: 72px;
  height: 72px;
  display: flex;
  align-items: center;
  justify-content: center;
  animation: auth-float 4s ease-in-out infinite;
}
.auth-logo-ring::before {
  content: '';
  position: absolute;
  inset: -6px;
  border-radius: 50%;
  border: 1.5px solid hsl(42 100% 55% / 0.2);
  animation: auth-pulse-ring 2.5s ease-out infinite;
}
.auth-logo-inner {
  width: 56px;
  height: 56px;
  border-radius: 16px;
  background: linear-gradient(135deg, hsl(42 100% 55%), hsl(28 95% 55%));
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 0 30px -5px hsl(42 100% 55% / 0.4);
}
.auth-brand {
  font-family: 'Space Grotesk', system-ui, sans-serif;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.5px;
  background: linear-gradient(135deg, hsl(235 55% 22%) 0%, hsl(255 50% 35%) 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}
.auth-tagline {
  font-size: 13px;
  color: hsl(225 12% 45%);
  letter-spacing: 0.02em;
}

/* card */
.auth-card {
  width: 100%;
  background: linear-gradient(165deg, hsl(0 0% 100% / 0.94), hsl(225 30% 98% / 0.96));
  backdrop-filter: blur(40px);
  border: 1px solid hsl(225 20% 86% / 0.9);
  border-radius: 20px;
  overflow: hidden;
  box-shadow:
    0 12px 28px -12px hsl(235 35% 18% / 0.2),
    0 0 0 1px hsl(225 20% 90% / 0.8) inset;
}

/* tabs */
.auth-tabs {
  display: grid;
  grid-template-columns: 1fr 1fr;
  background: hsl(225 30% 95%);
  padding: 6px;
  gap: 4px;
  border-bottom: 1px solid hsl(225 20% 88%);
}
.auth-tab {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 10px 16px;
  border-radius: 12px;
  font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
  font-size: 13px;
  font-weight: 600;
  color: hsl(225 16% 45%);
  border: none;
  background: transparent;
  cursor: pointer;
  transition: all 0.2s;
}
.auth-tab:hover {
  color: hsl(235 35% 24%);
  background: hsl(225 35% 92%);
}
.auth-tab.active {
  color: hsl(235 55% 22%);
  background: hsl(0 0% 100%);
  box-shadow: 0 1px 4px hsl(225 18% 20% / 0.08);
}

/* body */
.auth-body {
  padding: 28px 28px 24px;
}
.auth-title {
  font-family: 'Space Grotesk', system-ui, sans-serif;
  font-size: 20px;
  font-weight: 700;
  color: hsl(235 35% 16%);
  margin-bottom: 4px;
}
.auth-subtitle {
  font-size: 13px;
  color: hsl(225 12% 46%);
  margin-bottom: 24px;
}

/* fields */
.auth-field {
  margin-bottom: 18px;
}
.auth-label {
  display: block;
  font-size: 12px;
  font-weight: 600;
  color: hsl(225 15% 38%);
  margin-bottom: 7px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.auth-input-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 14px;
  height: 46px;
  background: hsl(0 0% 100%);
  border: 1px solid hsl(225 20% 86%);
  border-radius: 12px;
  transition: all 0.2s;
}
.auth-input-wrap:focus-within {
  border-color: hsl(42 100% 55% / 0.45);
  box-shadow: 0 0 0 3px hsl(42 100% 55% / 0.1);
  background: hsl(0 0% 100%);
}
.auth-input-icon {
  color: hsl(225 10% 55%);
  flex-shrink: 0;
  transition: color 0.2s;
}
.auth-input-wrap:focus-within .auth-input-icon {
  color: hsl(42 100% 55%);
}
.auth-input {
  flex: 1;
  border: none;
  outline: none;
  background: transparent;
  font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
  font-size: 14px;
  color: hsl(235 30% 18%);
  height: 100%;
}
.auth-input::placeholder {
  color: hsl(225 10% 60%);
}

/* submit button */
.auth-submit {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: 48px;
  border-radius: 12px;
  border: none;
  font-family: 'Plus Jakarta Sans', system-ui, sans-serif;
  font-size: 14px;
  font-weight: 700;
  cursor: pointer;
  transition: all 0.2s;
  background: linear-gradient(135deg, hsl(42 100% 55%), hsl(28 95% 55%));
  color: hsl(235 55% 14%);
  box-shadow: 0 0 24px -6px hsl(42 100% 55% / 0.35);
  margin-top: 6px;
}
.auth-submit:hover:not(:disabled) {
  transform: translateY(-1px);
  box-shadow: 0 0 32px -4px hsl(42 100% 55% / 0.45);
}
.auth-submit:active:not(:disabled) {
  transform: translateY(0);
}
.auth-submit:disabled {
  opacity: 0.55;
  cursor: default;
}

/* divider */
.auth-divider {
  display: flex;
  align-items: center;
  gap: 14px;
  margin: 20px 0;
}
.auth-divider-line {
  flex: 1;
  height: 1px;
  background: hsl(225 20% 86%);
}
.auth-divider-text {
  font-size: 11px;
  color: hsl(225 12% 52%);
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

/* features strip */
.auth-features {
  display: flex;
  justify-content: center;
  gap: 24px;
  flex-wrap: wrap;
}
.auth-feature {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  color: hsl(225 12% 44%);
}
.auth-feature-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: hsl(42 100% 55% / 0.5);
}

/* footer */
.auth-footer {
  text-align: center;
  font-size: 11px;
  color: hsl(225 10% 48%);
  letter-spacing: 0.02em;
}
.auth-footer a {
  color: hsl(42 100% 55% / 0.6);
  text-decoration: none;
}
.auth-footer a:hover {
  color: hsl(42 100% 55%);
}

/* shimmer on brand */
.auth-shimmer {
  background: linear-gradient(
    90deg,
    hsl(42 100% 55% / 0) 0%,
    hsl(42 100% 55% / 0.12) 50%,
    hsl(42 100% 55% / 0) 100%
  );
  background-size: 200% 100%;
  animation: auth-shimmer 3s ease-in-out infinite;
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
}
`;

export default function Auth() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<"login" | "register">("login");
  const { session } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (session) navigate("/");
  }, [session, navigate]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) toast.error(error.message);
    else { toast.success("Logged in successfully"); navigate("/"); }
    setLoading(false);
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signUp({ email, password });
    if (error) toast.error(error.message);
    else toast.success("Verification email sent! Please check your inbox.");
    setLoading(false);
  };

  const isLogin = tab === "login";

  return (
    <>
      <style>{CSS}</style>
      <div className="auth-root">
        {VECTORS}

        <div className="auth-wrapper">
          {/* Logo */}
          <div className="auth-logo-block">
            <div className="auth-logo-ring">
              <div className="auth-logo-inner" style={{ position: "relative" }}>
                <div className="auth-shimmer" />
                <Shield size={26} color="hsl(235 55% 14%)" strokeWidth={2.2} />
              </div>
            </div>
            <div className="auth-brand">BTL TARA</div>
            <div className="auth-tagline">Tender Analysis & Recommendation Assistant (TARA)</div>
          </div>

          {/* Card */}
          <div className="auth-card">
            <div className="auth-tabs">
              <button
                className={`auth-tab ${isLogin ? "active" : ""}`}
                onClick={() => setTab("login")}
              >
                <ArrowRight size={13} />
                Sign In
              </button>
              <button
                className={`auth-tab ${!isLogin ? "active" : ""}`}
                onClick={() => setTab("register")}
              >
                <UserPlus size={13} />
                Register
              </button>
            </div>

            <div className="auth-body">
              <div className="auth-title">
                {isLogin ? "Welcome back" : "Create account"}
              </div>
              <div className="auth-subtitle">
                {isLogin
                  ? "Enter your credentials to access the dashboard"
                  : "Start tracking tenders with AI-powered analysis"}
              </div>

              <form onSubmit={isLogin ? handleLogin : handleSignUp}>
                <div className="auth-field">
                  <label className="auth-label">Email address</label>
                  <div className="auth-input-wrap">
                    <Mail size={16} className="auth-input-icon" />
                    <input
                      className="auth-input"
                      type="email"
                      placeholder="name@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoComplete="email"
                    />
                  </div>
                </div>

                <div className="auth-field">
                  <label className="auth-label">Password</label>
                  <div className="auth-input-wrap">
                    <Lock size={16} className="auth-input-icon" />
                    <input
                      className="auth-input"
                      type="password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      autoComplete={isLogin ? "current-password" : "new-password"}
                    />
                  </div>
                </div>

                <button className="auth-submit" type="submit" disabled={loading}>
                  {loading ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <>
                      {isLogin ? "Sign in to Dashboard" : "Create Account"}
                      <ArrowRight size={15} />
                    </>
                  )}
                </button>
              </form>

              <div className="auth-divider">
                <div className="auth-divider-line" />
                <span className="auth-divider-text">Secured with Supabase</span>
                <div className="auth-divider-line" />
              </div>

              <div className="auth-features">
                <div className="auth-feature">
                  <div className="auth-feature-dot" />
                  AI Eligibility
                </div>
                <div className="auth-feature">
                  <div className="auth-feature-dot" />
                  30+ Portals
                </div>
                <div className="auth-feature">
                  <div className="auth-feature-dot" />
                  Hindi OCR
                </div>
                <div className="auth-feature">
                  <div className="auth-feature-dot" />
                  Local LLM
                </div>
              </div>
            </div>
          </div>

          <div className="auth-footer">
            &copy; 2026 BTL - TARA. Tender Analysis & Recommendation Assistant. All rights reserved.
          </div>
        </div>
      </div>
    </>
  );
}
