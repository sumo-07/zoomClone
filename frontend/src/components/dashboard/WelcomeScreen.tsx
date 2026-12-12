"use client";

import { useRef, useState } from "react";
import { ApiError } from "@/lib/api";
import styles from "./WelcomeScreen.module.css";

interface Props {
  onDefault: () => Promise<void>;
  onSignIn: (email: string, password: string) => Promise<void>;
  onSignUp: (name: string, email: string, password: string, passwordConfirm: string) => Promise<void>;
}

export function WelcomeScreen({ onDefault, onSignIn, onSignUp }: Props) {
  const [mode, setMode] = useState<"welcome" | "signin" | "signup">("welcome");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const fieldErrorsRef = useRef<Record<string, string>>({});
  const passwordLength = Array.from(password).length;
  const emailLocalPart = email.trim().toLowerCase().split("@")[0];
  const passwordRequirements = [
    { label: "8–64 characters", met: passwordLength >= 8 && passwordLength <= 64, error: "Password must be 8–64 characters" },
    { label: "A lowercase letter", met: /\p{Ll}/u.test(password), error: "Add a lowercase letter" },
    { label: "An uppercase letter", met: /\p{Lu}/u.test(password), error: "Add an uppercase letter" },
    { label: "A number", met: /\p{Nd}/u.test(password), error: "Add a number" },
    { label: "A special character, such as ! or #", met: /[\p{P}\p{S}]/u.test(password), error: "Add a special character" },
    { label: "No spaces at the beginning or end", met: Boolean(password) && password === password.trim(), error: "Password cannot start or end with spaces" },
    { label: "Not a common password", met: Boolean(password) && !["password123", "12345678", "qwerty123"].includes(password.toLowerCase()), error: "Choose a less common password" },
    { label: "Does not contain your email name", met: Boolean(emailLocalPart) && Boolean(password) && !password.toLowerCase().includes(emailLocalPart), error: "Password cannot contain the email name" },
  ];
  const passwordScore = passwordRequirements.filter((requirement) => requirement.met).length;
  const passwordIsStrong = passwordScore === passwordRequirements.length;
  const passwordStrength = passwordIsStrong ? "Strong" : passwordScore >= 4 ? "Keep going" : "Weak";
  const passwordStrengthClass = passwordIsStrong ? styles.strengthStrong : passwordScore >= 4 ? styles.strengthMedium : styles.strengthWeak;

  const validate = (field: string) => {
    const next = { ...fieldErrorsRef.current };
    if (field === "name" && mode === "signup") {
      const clean = name.trim().replace(/\s+/g, " ");
      if (clean.length < 2 || clean.length > 50) next.name = "Name must be 2–50 characters";
      else if (!/^[\p{L} '\-’]+$/u.test(clean)) next.name = "Use letters, spaces, hyphens, and apostrophes only";
      else delete next.name;
    }
    if (field === "email") {
      const clean = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) || clean.length > 254) next.email = "Enter a valid email address";
      else if (mode === "signup" && clean === "alex.morgan@zoom.local") next.email = "This email address is reserved";
      else delete next.email;
    }
    if (field === "password") {
      if (!password) next.password = "Password is required";
      else if (mode === "signup") {
        const missingRequirement = passwordRequirements.find((requirement) => !requirement.met);
        if (missingRequirement) next.password = missingRequirement.error;
        else delete next.password;
      } else delete next.password;
    }
    if (field === "password_confirm" && mode === "signup") {
      if (!passwordConfirm) next.password_confirm = "Confirm your password";
      else if (passwordConfirm !== password) next.password_confirm = "Passwords do not match";
      else delete next.password_confirm;
    }
    setFieldErrors(next);
    fieldErrorsRef.current = next;
    return next[field];
  };

  const continueDefault = async () => {
    setBusy(true);
    setError("");
    try {
      await onDefault();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to continue as the default user.");
    } finally {
      setBusy(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const fields = mode === "signup" ? ["name", "email", "password", "password_confirm"] : ["email", "password"];
    const invalid = fields.map(validate).some(Boolean);
    if (invalid) {
      setPassword("");
      setPasswordConfirm("");
      return;
    }
    setBusy(true);
    setError("");
    setFieldErrors({});
    fieldErrorsRef.current = {};
    try {
      if (mode === "signup") await onSignUp(name.trim().replace(/\s+/g, " "), email.trim().toLowerCase(), password, passwordConfirm);
      else await onSignIn(email.trim().toLowerCase(), password);
    } catch (err) {
      setPassword("");
      setPasswordConfirm("");
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        setFieldErrors(err.fieldErrors);
        fieldErrorsRef.current = err.fieldErrors;
      } else if (mode === "signup" && err instanceof ApiError && err.status === 409) {
        const duplicate = { email: "An account with this email already exists" };
        setFieldErrors(duplicate);
        fieldErrorsRef.current = duplicate;
      }
      else setError(err instanceof Error ? err.message : "Unable to continue.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className={styles.page}>
      <header className={styles.header}><span className={styles.brand}>zoom</span><span className={styles.workplace}>Workplace</span></header>
      <section className={styles.card}>
        <div className={styles.logo}>zoom</div>
        {mode === "welcome" ? (
          <>
            <h1>Meetings made easy</h1>
            <p>Sign in or continue with the shared default user.</p>
            <button className={styles.primary} onClick={() => setMode("signin")}>Sign in</button>
            <button className={styles.secondary} onClick={() => setMode("signup")}>Create an account</button>
            <div className={styles.divider}><span>or</span></div>
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button className={styles.defaultButton} onClick={() => void continueDefault()} disabled={busy}>{busy ? "Please wait…" : "Continue as default user"}</button>
          </>
        ) : (
          <form onSubmit={(event) => void submit(event)}>
            <h1>{mode === "signup" ? "Create your account" : "Sign in"}</h1>
            <p>{mode === "signup" ? "Your meetings will be private to your account." : "Sign in to see meetings saved to your account."}</p>
            {mode === "signup" && <label>Full name<input required maxLength={50} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} onBlur={() => validate("name")} aria-invalid={Boolean(fieldErrors.name)} />{fieldErrors.name && <span className={styles.fieldError}>{fieldErrors.name}</span>}</label>}
            <label>Email address<input required type="email" autoComplete="email" maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} onBlur={() => validate("email")} aria-invalid={Boolean(fieldErrors.email)} />{fieldErrors.email && <span className={styles.fieldError}>{fieldErrors.email}</span>}</label>
            <label>Password
              <div className={styles.passwordField}>
                <input required type={showPassword ? "text" : "password"} minLength={mode === "signup" ? 8 : 1} maxLength={mode === "signup" ? 64 : 128} autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(event) => setPassword(event.target.value)} onBlur={() => validate("password")} aria-invalid={Boolean(fieldErrors.password)} />
                <button type="button" className={styles.showPassword} onClick={() => setShowPassword((show) => !show)} aria-label={showPassword ? "Hide password" : "Show password"}>{showPassword ? "Hide" : "Show"}</button>
              </div>
              {mode === "signup" && <>
                <div className={`${styles.strengthTracker} ${passwordStrengthClass}`}>
                  <div className={styles.strengthMeter} role="meter" aria-label="Password strength" aria-valuemin={0} aria-valuemax={passwordRequirements.length} aria-valuenow={passwordScore} aria-valuetext={passwordStrength}>
                    <span className={styles.strengthSegment} />
                    <span className={styles.strengthSegment} />
                    <span className={styles.strengthSegment} />
                  </div>
                  <span className={styles.strengthLabel}>{passwordStrength}</span>
                </div>
                <ul className={styles.requirementList} aria-label="Password requirements">
                  {passwordRequirements.map((requirement) => (
                    <li key={requirement.label} className={requirement.met ? styles.requirementMet : styles.requirementNeeded}>
                      <span aria-hidden="true">{requirement.met ? "✓" : "+"}</span>
                      {requirement.label}
                    </li>
                  ))}
                </ul>
              </>}
              {fieldErrors.password && <span className={styles.fieldError}>{fieldErrors.password}</span>}
            </label>
            {mode === "signup" && <label>Confirm password<input required type={showPassword ? "text" : "password"} autoComplete="new-password" value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} onBlur={() => validate("password_confirm")} aria-invalid={Boolean(fieldErrors.password_confirm)} />{fieldErrors.password_confirm && <span className={styles.fieldError}>{fieldErrors.password_confirm}</span>}</label>}
            {error && <p className={styles.error} role="alert">{error}</p>}
            <button className={styles.primary} disabled={busy || (mode === "signup" && !passwordIsStrong)}>{busy ? "Please wait…" : mode === "signup" ? "Sign up" : "Continue"}</button>
            <button type="button" className={styles.link} onClick={() => { setError(""); setFieldErrors({}); fieldErrorsRef.current = {}; setPassword(""); setPasswordConfirm(""); setMode(mode === "signup" ? "signin" : "signup"); }}>{mode === "signup" ? "Already have an account? Sign in" : "New to Zoom? Sign up"}</button>
            <button type="button" className={styles.link} onClick={() => { setError(""); setPassword(""); setPasswordConfirm(""); setMode("welcome"); }}>Back</button>
          </form>
        )}
      </section>
      <footer className={styles.footer}>By continuing, you agree to the Terms of Service and Privacy Statement.</footer>
    </main>
  );
}
