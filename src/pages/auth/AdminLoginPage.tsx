/** Connexion du back-office. Aucun lien d'inscription : accès sur invitation. */

import { ShieldCheckIcon } from 'lucide-react';

import { LoginForm } from './login-form';

export function AdminLoginPage() {
  return (
    <LoginForm
      space="admin"
      title="Administration"
      description="Espace réservé aux administrateurs et au personnel autorisé."
      submitLabel="Accéder au back-office"
      footer={
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheckIcon className="size-3.5" />
          Toute connexion est enregistrée dans le journal d'activité.
        </span>
      }
    />
  );
}

export default AdminLoginPage;
