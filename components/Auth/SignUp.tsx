import React, { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { AuthShell, Divider, Field, GoogleButton, googleError } from './AuthShell';

const SignUp: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { signup, signInWithGoogle, redirectError } = useAuth();

  useEffect(() => {
    if (redirectError) setError(googleError(redirectError));
  }, [redirectError]);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) return setError('Use at least 6 characters for your password.');
    if (password !== confirmPassword) return setError('The passwords don’t match.');

    try {
      setError('');
      setLoading(true);
      await signup(email, password);
      navigate('/app/dashboard');
    } catch (err: any) {
      console.error(err);
      if (err.code === 'auth/email-already-in-use') setError('An account with this email already exists. Try signing in.');
      else if (err.code === 'auth/weak-password') setError('That password is too weak. Use at least 6 characters.');
      else if (err.code === 'auth/invalid-email') setError('That email address doesn’t look right.');
      else setError('We couldn’t create your account. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignUp = async () => {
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
      title="Create your account"
      subtitle="Free to start. Build your first agent in minutes."
      error={error}
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="text-neutral-900 font-medium hover:underline underline-offset-2">
            Sign in
          </Link>
        </>
      }
    >
      <GoogleButton onClick={handleGoogleSignUp} disabled={loading} label="Sign up with Google" />
      <Divider />
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <Field label="Email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
        <Field label="Password" type="password" required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 6 characters" />
        <Field label="Confirm password" type="password" required autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="••••••••" />
        <button type="submit" disabled={loading} className="vo-btn-primary w-full h-10 mt-1">
          {loading ? 'Creating account…' : 'Create account'}
        </button>
      </form>
    </AuthShell>
  );
};

export default SignUp;
