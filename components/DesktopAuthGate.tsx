"use client";

import { DesktopLanguagePicker, useDesktopLocale } from "@/src/desktop-i18n";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { ArrowRight, ExternalLink, Eye, EyeOff, LockKeyhole, LogOut, Mail, ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { shouldApplyAuthSnapshot } from "@/lib/authState";
import { getPixoresDesktopBridge, isPixoresDesktop } from "@/src/video-maker/adapters/runtime";
import styles from "./DesktopAuthGate.module.css";

type DesktopAuthGateProps = {
  children: ReactNode;
  required?: boolean;
  showAccountDock?: boolean;
  experience?: "desktop" | "online";
};

type DesktopAuthContextValue = {
  userEmail: string;
};

type AuthState = "checking" | "signed-out" | "signed-in";

const PIXORES_WEBSITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://www.pixores.com").replace(/\/$/, "");
let cachedSignedInEmail = "";
const DesktopAuthContext = createContext<DesktopAuthContextValue>({ userEmail: "" });

export function useDesktopAuth() {
  return useContext(DesktopAuthContext);
}

export default function DesktopAuthGate({ children, required = true, showAccountDock = true, experience = "desktop" }: DesktopAuthGateProps) {
  const { t } = useDesktopLocale();
  const [mustAuthenticate, setMustAuthenticate] = useState(required);
  const [authState, setAuthState] = useState<AuthState>(required ? "checking" : "signed-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState("Sign in with the Pixores account you use on the web.");
  const [loading, setLoading] = useState(false);
  const [userEmail, setUserEmail] = useState(cachedSignedInEmail);
  const authTracker = useRef({ hasAuthenticatedSession: Boolean(cachedSignedInEmail) });
  const authContextValue = useMemo(() => ({ userEmail }), [userEmail]);

  useEffect(() => {
    let active = true;
    const nextMustAuthenticate = required || isPixoresDesktop();
    queueMicrotask(() => {
      if (!active) return;
      setMustAuthenticate(nextMustAuthenticate);
      setAuthState(nextMustAuthenticate ? "checking" : "signed-in");
    });

    if (!nextMustAuthenticate) {
      return () => {
        active = false;
      };
    }

    const bridge = getPixoresDesktopBridge();
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      bridge?.logAuthDiagnostic?.({ event, hasSession: Boolean(session) });
      if (!shouldApplyAuthSnapshot(authTracker.current, event, session)) return;
      cachedSignedInEmail = session?.user.email || "";
      setUserEmail(cachedSignedInEmail);
      setAuthState(session?.user ? "signed-in" : "signed-out");
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [required]);

  async function signIn() {
    const cleanEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setMessage("Enter a valid email address.");
      return;
    }
    if (password.length < 8) {
      setMessage("Password must contain at least 8 characters.");
      return;
    }

    setLoading(true);
    setMessage("Checking your Pixores account...");
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
      if (error || !data.user) {
        setMessage(error?.message || "Sign in failed. Check your email and password.");
        return;
      }

      cachedSignedInEmail = data.user.email || cleanEmail;
      authTracker.current.hasAuthenticatedSession = true;
      setUserEmail(cachedSignedInEmail);
      setPassword("");
      setAuthState("signed-in");
    } catch (error) {
      const detail = error instanceof Error ? error.message : "The secure session could not be saved.";
      setMessage(`${detail} Close Pixores, reopen it, and try again.`);
    } finally {
      setLoading(false);
    }
  }

  async function resetPassword() {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setMessage("Enter your email first, then choose Forgot password.");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${PIXORES_WEBSITE_URL}/reset-password`,
    });
    setLoading(false);
    setMessage(error ? error.message : "Password reset email sent.");
  }

  async function openWebsiteAccount() {
    const url = `${PIXORES_WEBSITE_URL}/account?mode=signup`;
    const bridge = getPixoresDesktopBridge();
    if (bridge?.openExternalUrl) {
      await bridge.openExternalUrl(url);
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
  }

  async function signOut() {
    await supabase.auth.signOut();
    authTracker.current.hasAuthenticatedSession = false;
    cachedSignedInEmail = "";
    setUserEmail("");
    setAuthState("signed-out");
    setMessage(`You signed out. Sign in to use Pixores ${experience === "desktop" ? "Video Maker Pro" : "creator tools"}.`);
  }

  if (!mustAuthenticate) return children;

  if (authState === "checking") {
    return (
      <main className={styles.screen} aria-live="polite">
        <DesktopLanguagePicker />
        <section className={styles.checkingCard}>
          <span className={styles.brandIcon}><Image src="/logo.png" alt="" width={44} height={44} priority /></span>
          <div className={styles.loadingRing} />
          <h1>{t("Starting Pixores")}</h1>
          <p>{t("Verifying your secure account session...")}</p>
        </section>
      </main>
    );
  }

  if (authState === "signed-out") {
    return (
      <main className={styles.screen}>
        <DesktopLanguagePicker />
        <div className={styles.ambientOne} />
        <div className={styles.ambientTwo} />
        <section className={styles.authLayout}>
          <div className={styles.pitchPanel}>
            <span className={styles.brand}><span className={styles.brandIcon}><Image src="/logo.png" alt="" width={44} height={44} priority /></span> Pixores</span>
            <span className={styles.eyebrow}>{t("Professional video creation")}</span>
            <h1>{t("Your studio.")}<br />{t("Your stories.")}</h1>
            <p>{t("Edit, animate, create social clips, and export professional video from one focused workspace.")}</p>
            <ul>
              <li><ShieldCheck size={18} /> {t("Your projects stay connected to your Pixores account")}</li>
              <li><ShieldCheck size={18} /> {t("Local desktop rendering and project files")}</li>
              <li><ShieldCheck size={18} /> {t("One account for Pixores web and desktop tools")}</li>
            </ul>
          </div>

          <form className={styles.loginCard} onSubmit={(event) => { event.preventDefault(); void signIn(); }}>
            <span className={styles.secureLabel}><LockKeyhole size={15} /> {t("Secure account access")}</span>
            <h2>{t("Welcome back")}</h2>
            <p>{experience === "desktop" ? t("Sign in before entering Pixores Video Maker Pro.") : "Sign in before entering Pixores creator tools."}</p>

            <label>
              {t("Email address")}
              <span className={styles.inputShell}><Mail size={18} /><input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" /></span>
            </label>
            <label>
              {t("Password")}
              <span className={styles.inputShell}>
                <LockKeyhole size={18} />
                <input type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={t("8 characters or more")} />
                <button type="button" onClick={() => setShowPassword((current) => !current)} aria-label={showPassword ? t("Hide password") : t("Show password")}>{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
              </span>
            </label>

            <div className={styles.loginMeta}>
              <button type="button" onClick={() => void resetPassword()} disabled={loading}>{t("Forgot password?")}</button>
            </div>
            <button className={styles.signInButton} type="submit" disabled={loading}>{loading ? t("Signing in...") : <>{t("Sign In")} <ArrowRight size={18} /></>}</button>
            <p className={styles.message} role="status">{t(message)}</p>
            <div className={styles.divider}><span>{t("New to Pixores?")}</span></div>
            <button className={styles.createButton} type="button" onClick={() => void openWebsiteAccount()}>
              {t("Create Account on Pixores.com")} <ExternalLink size={16} />
            </button>
          </form>
        </section>
      </main>
    );
  }

  return (
    <DesktopAuthContext.Provider value={authContextValue}>
      {children}
      <DesktopLanguagePicker />
      {showAccountDock && <div className={styles.accountDock} title={userEmail}>
        <span>{userEmail.slice(0, 1).toUpperCase()}</span>
        <div><small>{t("Signed in")}</small><strong>{userEmail}</strong></div>
        <button type="button" onClick={() => void signOut()} aria-label={t("Sign out of Pixores")}><LogOut size={16} /></button>
      </div>}
    </DesktopAuthContext.Provider>
  );
}
