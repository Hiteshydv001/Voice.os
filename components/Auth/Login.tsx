import React from 'react';
import { SignIn } from '@clerk/react';
import { AuthShell } from './AuthShell';

const Login: React.FC = () => (
  <AuthShell title="Welcome back" subtitle="Sign in to your voice agents.">
    <SignIn routing="path" path="/login" signUpUrl="/signup" fallbackRedirectUrl="/app/dashboard" />
  </AuthShell>
);

export default Login;
