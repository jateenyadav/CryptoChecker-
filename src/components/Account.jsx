import { useEffect, useRef, useState } from "react";
import { useAccount } from "../hooks/useAccount.js";
import { useDemoMutation, useLoginMutation, useLogoutMutation, useRegisterMutation } from "../store/api.js";

const errorText = (e) => e?.data?.error || "Something went wrong. Please try again.";

/** Navbar account control. Hidden entirely when the server has no database yet. */
export function AccountMenu() {
  const { dbOn, user, loadingUser } = useAccount();
  const [open, setOpen] = useState(false);
  const [logout] = useLogoutMutation();
  if (!dbOn || loadingUser) return null;
  if (user) {
    return (
      <div className="account">
        <span className="account__name" title={user.demo ? "Demo account (deleted after 24 hours)" : user.email}>
          {user.demo ? "Demo" : user.name}
        </span>
        <button className="btn btn--ghost btn--sm" onClick={() => logout()}>Sign out</button>
      </div>
    );
  }
  return (
    <>
      <button className="btn btn--primary btn--sm" onClick={() => setOpen(true)}>Sign in</button>
      {open && <SignInDialog onClose={() => setOpen(false)} />}
    </>
  );
}

/** "Try demo" + sign in / create account. */
export function SignInDialog({ onClose }) {
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [login, l] = useLoginMutation();
  const [register, r] = useRegisterMutation();
  const [demo, d] = useDemoMutation();
  const [error, setError] = useState(null);
  const ref = useRef(null);
  const busy = l.isLoading || r.isLoading || d.isLoading;

  useEffect(() => {
    const el = ref.current;
    el?.showModal?.();
    return () => el?.close?.();
  }, []);

  const run = (p) => p.unwrap().then(onClose, (e) => setError(errorText(e)));
  const submit = (e) => {
    e.preventDefault();
    setError(null);
    run(mode === "login" ? login({ email: form.email, password: form.password }) : register(form));
  };
  const field = (k) => ({ value: form[k], onChange: (e) => setForm({ ...form, [k]: e.target.value }) });

  return (
    <dialog ref={ref} className="dialog" onClose={onClose} onCancel={onClose} aria-labelledby="signin-title">
      <form className="dialog__body" onSubmit={submit}>
        <div className="dialog__head">
          <h2 id="signin-title">{mode === "login" ? "Sign in" : "Create an account"}</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <p className="dialog__hint">Your watchlist and portfolio from this browser move into the account.</p>
        <button type="button" className="btn btn--accent btn--block" disabled={busy} onClick={() => { setError(null); run(demo()); }}>
          Try the demo, no sign-up
        </button>
        <div className="dialog__or"><span>or</span></div>
        {mode === "register" && (
          <label className="field"><span>Name</span><input className="input" autoComplete="name" required maxLength={80} {...field("name")} /></label>
        )}
        <label className="field"><span>Email</span><input className="input" type="email" autoComplete="email" required {...field("email")} /></label>
        <label className="field"><span>Password</span><input className="input" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} required minLength={8} {...field("password")} /></label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="btn btn--primary btn--block" disabled={busy}>{mode === "login" ? "Sign in" : "Create account"}</button>
        <button type="button" className="link-btn" onClick={() => { setError(null); setMode(mode === "login" ? "register" : "login"); }}>
          {mode === "login" ? "New here? Create an account" : "Have an account? Sign in"}
        </button>
      </form>
    </dialog>
  );
}

/** Short calm note shown where an account would be needed but the server has no database yet. */
export function AccountsSoonNote({ what = "Accounts" }) {
  return (
    <p className="soft-note" data-testid="accounts-soon">
      <span className="soft-note__dot" aria-hidden="true" /> {what} switch on soon. Your watchlist and portfolio are saved in this browser for now.
    </p>
  );
}

/** Ask a guest to sign in (with the demo one click away). */
export function SignInPrompt({ children }) {
  const { dbOn } = useAccount();
  const [open, setOpen] = useState(false);
  if (!dbOn) return <AccountsSoonNote />;
  return (
    <div className="signin-prompt">
      <p>{children}</p>
      <button className="btn btn--primary" onClick={() => setOpen(true)}>Sign in or try the demo</button>
      {open && <SignInDialog onClose={() => setOpen(false)} />}
    </div>
  );
}
