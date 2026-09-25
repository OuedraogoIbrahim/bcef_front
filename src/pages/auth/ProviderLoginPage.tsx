/**
 * Connexion de l'espace fournisseur. Il n'y a pas d'inscription publique ici :
 * les comptes fournisseurs sont créés par l'administration BCEF.
 */

import { Link } from 'react-router-dom';

import { paths } from '@/routes/paths';
import { useSettings } from '@/context/settings-context';

import { LoginForm } from './login-form';

export function ProviderLoginPage() {
  const { platformName } = useSettings();

  return (
    <LoginForm
      space="provider"
      title="Espace fournisseur"
      description="Gérez vos annonces, vos documents et vos paiements de publication."
      footer={
        <div className="space-y-1 text-center">
          <p className="text-sm text-muted-foreground">
            Vous n'avez pas encore de compte fournisseur ?
          </p>
          <p className="text-xs text-muted-foreground">
            Veuillez contacter l'administration de {platformName || 'la plateforme'} pour ouvrir votre compte et obtenir vos accès.
          </p>
        </div>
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
