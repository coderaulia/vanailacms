import { connection } from 'next/server';

import { env } from '@/services/env';

import { AuthCard, DatabaseNotice } from '../AuthCard';
import ResetForm from './ResetForm';

export default async function AdminResetPasswordPage() {
  await connection();

  if (!env.databaseUrl) {
    return (
      <AuthCard title="New password" subtitle="Sign in is not available yet" back="login">
        <DatabaseNotice />
      </AuthCard>
    );
  }

  return <ResetForm />;
}
