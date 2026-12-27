import { LoginForm } from "@/features/auth";

const LoginPage = () => (
    <main className="login-page">
      <section className="login-card">
        <p className="login-brand">RIFFROUTE</p>
        <h1>Welcome to your tour workspace</h1>
        <p>Enter the shared password to continue.</p>
        <LoginForm />
      </section>
    </main>
);

export default LoginPage;
