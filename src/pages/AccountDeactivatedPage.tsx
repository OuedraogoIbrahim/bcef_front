/**
 * Compte désactivé — l'administrateur a suspendu le compte alors que la session
 * était ouverte. Le token reste valide côté navigateur, mais l'API refuse
 * désormais toutes les données (403 `ACCOUNT_DEACTIVATED`).
 *
 * L'écran explique la situation, donne les coordonnées du support et propose la
 * seule action encore utile : se déconnecter proprement.
 */

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MailIcon, PhoneIcon, ShieldOffIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/hooks/use-auth';
import { useSettings } from '@/context/settings-context';
import { paths } from '@/routes/paths';
import { SPACE_LOGIN_PATH } from '@/types/auth';

export function AccountDeactivatedPage() {
  const { logout, user, space, isAuthenticated } = useAuth();
  const { supportPhone, supportEmail, platformName } = useSettings();
  const navigate = useNavigate();

  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = async () => {
    // Destination calculée avant la purge : `space` repasse à null juste après.
    const target = space ? SPACE_LOGIN_PATH[space] : paths.login;

    setIsLoggingOut(true);

    try {
      await logout();
      navigate(target, { replace: true });
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-svh max-w-md flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <span className="grid size-11 place-items-center rounded-xl bg-destructive/10 text-destructive">
        <ShieldOffIcon className="size-5" />
      </span>

      <div className="space-y-1.5">
        <h1 className="font-heading text-xl font-semibold">Compte désactivé</h1>
        <p className="text-sm text-muted-foreground">
          {user?.first_name ? `${user.first_name}, votre` : 'Votre'} compte a été
          désactivé par l'administrateur {platformName}. L'accès aux annonces et à vos
          données est suspendu jusqu'à sa réactivation.
        </p>
      </div>

      <div className="w-full space-y-2 rounded-xl border bg-muted/40 p-4 text-left">
        <p className="text-sm font-medium">Contacter le support</p>

        {supportPhone ? (
          <a
            href={`tel:${supportPhone.replace(/\s+/g, '')}`}
            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <PhoneIcon className="size-4 shrink-0" />
            {supportPhone}
          </a>
        ) : null}

        {supportEmail ? (
          <a
            href={`mailto:${supportEmail}`}
            className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <MailIcon className="size-4 shrink-0" />
            {supportEmail}
          </a>
        ) : null}
      </div>

      <div className="flex flex-wrap justify-center gap-2">
        {isAuthenticated ? (
          <Button size="sm" onClick={handleLogout} disabled={isLoggingOut}>
            {isLoggingOut ? <Spinner className="size-4" /> : null}
            Se déconnecter
          </Button>
        ) : (
          <Button size="sm" render={<Link to={paths.login} />}>
            Aller à la connexion
          </Button>
        )}
      </div>
    </div>
  );
}

export default AccountDeactivatedPage;
