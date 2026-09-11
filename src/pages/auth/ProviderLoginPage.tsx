/**
 * Connexion de l'espace fournisseur. Il n'y a pas d'inscription publique ici :
 * les comptes fournisseurs sont créés par l'administration BCEF.
 */

import { Link } from 'react-router-dom';

import { paths } from '@/routes/paths';

import { LoginForm } from './login-form';

export function ProviderLoginPage() {
  return (
    <LoginForm
      space="provider"
      title="Espace fournisseur"
      description="Gérez vos annonces, vos documents et vos paiements de publication."
      footer={
        <>
          Vous n'avez pas encore de compte fournisseur ?{' '}
          <Link
            to={paths.becomeProvider}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Demander un accès
          </Link>
        </>
      }
    >
      <p className="text-center text-xs text-muted-foreground">
        Vous êtes acheteur ?{' '}
        <Link
          to={paths.login}
          className="underline underline-offset-4 hover:text-foreground"
        >
          Connexion client
        </Link>
      </p>
    </LoginForm>
  );
}

export default ProviderLoginPage;
