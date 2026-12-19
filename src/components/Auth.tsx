import { useState } from "react";
import { ArrowRight, Eye, EyeOff, Sparkles } from "lucide-react";
import { supabase } from "../lib/supabaseClient";

export default function Auth() {
  const [isLogin, setIsLogin] = useState(true);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirmationEmail, setConfirmationEmail] = useState("");

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setLoading(true); setMessage(""); setError(""); setConfirmationEmail("");
    try {
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else {
        const { data, error } = await supabase.auth.signUp({
          email, password,
          options: { data: { full_name: fullName.trim() }, emailRedirectTo: `${window.location.origin}/` },
        });
        if (error) throw error;
        if (data.session) setMessage("Your account has been created successfully.");
        else { setConfirmationEmail(email); setMessage("A confirmation email has been requested. Please check your inbox and spam folder."); }
      }
    } catch (err) { setError(err instanceof Error ? err.message : "Something went wrong."); }
    finally { setLoading(false); }
  };

  const resendConfirmation = async () => {
    if (!confirmationEmail) return;
    setLoading(true); setError("");
    const { error } = await supabase.auth.resend({ type: "signup", email: confirmationEmail, options: { emailRedirectTo: `${window.location.origin}/` } });
    if (error) setError(error.message); else setMessage("A new confirmation email has been requested. Check your inbox and spam folder.");
    setLoading(false);
  };

  const demoEmail = import.meta.env.VITE_DEMO_EMAIL || "briefready.demo@gmail.com";
  const demoPassword = import.meta.env.VITE_DEMO_PASSWORD || "BriefReady@Demo2027!";

  const handleDemoLogin = async () => {
    setLoading(true); setError(""); setMessage("");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email: demoEmail, password: demoPassword });
      if (error) throw error;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Demo access failed.";
      setError(message.toLowerCase().includes("invalid login credentials")
        ? "The shared demo account has not been created in Supabase yet. Create the demo user with the credentials shown above, then try again."
        : message);
    } finally { setLoading(false); }
  };

  return <div className="auth-container">
    <form className="auth-card" onSubmit={handleSubmit}>
      <div className="auth-brand"><div className="brand-mark"><span/><span/><span/></div><h1>brief<span>ready</span></h1></div>
      <p className="auth-subtitle">{isLogin ? "Welcome back. Sign in to continue." : "Create your own space to organise client requests."}</p>
      <div className="demo-login-card">
        <div className="demo-card-heading"><div><b>Explore BriefReady</b><small>Use the shared demo account to explore BriefReady. Demo projects are visible to other demo visitors.</small></div><span>DEMO</span></div>
        <div className="demo-credentials">
        <div><small>DEMO EMAIL</small><strong>{demoEmail}</strong></div>
        <div><small>DEMO PASSWORD</small><strong>{demoPassword}</strong></div>
      </div>
      <button type="button" className="demo-login-button" onClick={handleDemoLogin} disabled={loading}>{loading ? "Opening demo…" : "Continue as demo"}<Sparkles size={16}/><ArrowRight size={16}/></button>
      </div>
      <div className="auth-divider"><span>{isLogin ? "OR SIGN IN" : "OR CREATE YOUR OWN SPACE"}</span></div>
      {!isLogin && <><label htmlFor="auth-full-name">Full Name</label><input id="auth-full-name" type="text" value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Enter your full name" autoComplete="name" required /></>}
      <label htmlFor="auth-email">Email address</label><input id="auth-email" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Enter your email address" autoComplete="email" required />
      <label htmlFor="auth-password">Password</label><div className="password-field"><input id="auth-password" type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password" minLength={6} autoComplete={isLogin ? "current-password" : "new-password"} required /><button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff size={17}/> : <Eye size={17}/>}</button></div>
      {error && <p role="alert" className="auth-error">{error}</p>}{message && <p role="status" className="auth-message">{message}</p>}
      {confirmationEmail && <button type="button" className="resend-confirmation" onClick={resendConfirmation} disabled={loading}>Didn't receive the email? Resend confirmation</button>}
      <button type="submit" disabled={loading}>{loading ? "Please wait…" : isLogin ? "Sign In" : "Create Account"}</button>
      <p className="auth-switch">{isLogin ? "New to BriefReady?" : "Already have an account?"} <button type="button" className="auth-toggle" onClick={() => { setIsLogin(!isLogin); setError(""); setMessage(""); setConfirmationEmail(""); }}>{isLogin ? "Create your own space" : "Sign In"}</button></p>
    </form>
  </div>;
}
