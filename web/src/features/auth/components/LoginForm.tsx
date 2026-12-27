"use client";

import { useLogin } from "../hooks/useLogin";

export const LoginForm = () => {
  const { submit, loading, error } = useLogin();
  return (
    <form onSubmit={(event) => { void submit(event); }}>
      <label htmlFor="password">Password</label>
      <input id="password" name="password" type="password" autoComplete="current-password" required />
      {error && <p className="login-error" role="alert">{error}</p>}
      <button className="tour-button" type="submit" disabled={loading}>
        {loading ? "Signing in..." : "Enter workspace"}
      </button>
    </form>
  );
};
