import { connection } from 'next/server';

import { env } from '@/services/env';

import { AuthCard, DatabaseNotice } from '../AuthCard';
import ForgotForm from './ForgotForm';

export default async function AdminForgotPasswordPage() {
  await connection();

  if (!env.databaseUrl) {
    return (
      <AuthCard title="Forgot password" subtitle="Sign in is not available yet" back="login">
        <DatabaseNotice />
      </AuthCard>
    );
  }

  return <ForgotForm />;
}
