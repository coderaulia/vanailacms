import { connection } from 'next/server';

import { env } from '@/services/env';

import { AuthCard, DatabaseNotice } from './AuthCard';
import LoginForm from './LoginForm';

export default async function AdminLoginPage() {
  // Read DATABASE_URL when the page is asked for, not when the site is built.
  await connection();

  if (!env.databaseUrl) {
    return (
      <AuthCard title="Admin Sign In" subtitle="Sign in is not available yet">
        <DatabaseNotice />
      </AuthCard>
    );
  }

  return <LoginForm />;
}
