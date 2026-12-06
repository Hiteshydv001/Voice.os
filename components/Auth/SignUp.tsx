import React from 'react';
import { SignUp as ClerkSignUp } from '@clerk/react';
import { AuthShell } from './AuthShell';

const SignUp: React.FC = () => (
  <AuthShell title="Create your account" subtitle="Free to start. Build your first agent in minutes.">
    <ClerkSignUp routing="path" path="/signup" signInUrl="/login" fallbackRedirectUrl="/app/dashboard" />
  </AuthShell>
);

export default SignUp;
