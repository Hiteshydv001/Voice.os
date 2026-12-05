import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { AuthShell, Divider, Field, GoogleButton, googleError } from './AuthShell';

const Login: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, signInWithGoogle, redirectError } = useAuth();

  useEffect(() => {
    if (redirectError) setError(googleError(redirectError));
  }, [redirectError]);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError('');
      setLoading(true);
      await login(email, password);
      navigate('/app/dashboard');
    } catch (err: any) {
      console.error(err);
      setError('That email and password don’t match.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    try {
      setError('');
      setLoading(true);
      await signInWithGoogle();
      navigate('/app/dashboard');
    } catch (err: any) {
      console.error(err);
      setError(googleError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your voice agents."
      error={error}
      footer={
        <>
          New here?{' '}
          <Link to="/signup" className="text-neutral-900 font-medium hover:underline underline-offset-2">
            Create an account
          </Link>
        </>
      }
    >
      <GoogleButton onClick={handleGoogleSignIn} disabled={loading} label="Continue with Google" />
      <Divider />
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <Field label="Email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
        <Field label="Password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
        <button type="submit" disabled={loading} className="vo-btn-primary w-full h-10 mt-1">
          {loading ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthShell>
  );
};

export default Login;
