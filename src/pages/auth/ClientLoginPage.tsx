/** Connexion de l'espace client (acheteurs). */

import { Link } from 'react-router-dom';

import { paths } from '@/routes/paths';

import { LoginForm } from './login-form';

export function ClientLoginPage() {
  return (
    <LoginForm
      space="client"
      title="Connexion"
      description="Accédez à votre espace pour joindre les fournisseurs et suivre vos demandes."
      footer={
        <>
          Pas encore de compte ?{' '}
          <Link
            to={paths.register}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Créer un compte
          </Link>
        </>
      }
    >
      <p className="text-center text-xs text-muted-foreground">
        Vous êtes fournisseur ?{' '}
        <Link
          to={paths.providerLogin}
          className="underline underline-offset-4 hover:text-foreground"
        >
          Connexion fournisseur
        </Link>
      </p>
    </LoginForm>
  );
}

export default ClientLoginPage;
