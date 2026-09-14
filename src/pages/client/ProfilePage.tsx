/**
 * Profil client : identité, avatar, mot de passe.
 *
 * Trois formulaires indépendants qui tapent trois routes distinctes
 * (`PUT /v1/client/profile`, `POST /v1/client/profile/avatar`,
 * `PUT /v1/client/auth/password`). Chacun garde ses propres erreurs 422 pour
 * qu'un échec sur le mot de passe ne fasse pas perdre une modification
 * d'identité en cours de saisie.
 */

import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheckIcon,
  KeyRoundIcon,
  SaveIcon,
  SparklesIcon,
  UploadIcon,
  UserIcon,
} from 'lucide-react';

import { FormField } from '@/components/shared/form-field';
import { PageHeader } from '@/components/shared/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/hooks/use-auth';
import { getValidationErrors, storageUrl } from '@/lib/api-client';
import { formatDate } from '@/lib/format';
import { notify } from '@/lib/notify';
import { authService } from '@/services/auth.service';
import { paths } from '@/routes/paths';

/** Avatar : 2 Mo suffisent largement pour une photo de profil. */
const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const AVATAR_ACCEPT = 'image/jpeg,image/png,image/webp';

const EMPTY_PASSWORD = {
  current_password: '',
  password: '',
  password_confirmation: '',
};

export function ProfilePage() {
  const { user, hasLifetimeAccess, setUser } = useAuth();
  const fileInput = useRef<HTMLInputElement>(null);

  /* Identité --------------------------------------------------------------- */
  const [identity, setIdentity] = useState({
    first_name: user?.first_name ?? '',
    last_name: user?.last_name ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
  });
  const [identityErrors, setIdentityErrors] = useState<Record<string, string[]>>({});
  const [isSavingIdentity, setIsSavingIdentity] = useState(false);

  /* Mot de passe ---------------------------------------------------------- */
  const [password, setPassword] = useState(EMPTY_PASSWORD);
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string[]>>({});
  const [isSavingPassword, setIsSavingPassword] = useState(false);

  /* Avatar ---------------------------------------------------------------- */
  const [isUploading, setIsUploading] = useState(false);

  const initials = `${user?.first_name?.[0] ?? ''}${user?.last_name?.[0] ?? ''}`.toUpperCase();

  const identityChanged =
    identity.first_name !== (user?.first_name ?? '') ||
    identity.last_name !== (user?.last_name ?? '') ||
    identity.email !== (user?.email ?? '') ||
    identity.phone !== (user?.phone ?? '');

  const passwordComplete =
    password.current_password !== '' &&
    password.password !== '' &&
    password.password_confirmation !== '';

  const updateIdentity = (key: keyof typeof identity) => (value: string) =>
    setIdentity((previous) => ({ ...previous, [key]: value }));

  const updatePassword = (key: keyof typeof password) => (value: string) =>
    setPassword((previous) => ({ ...previous, [key]: value }));

  const handleIdentitySubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!identityChanged) return;

    setIdentityErrors({});
    setIsSavingIdentity(true);

    try {
      const updated = await authService.updateClientProfile(identity);
      setUser(updated);
      notify.success('Profil mis à jour.');
    } catch (cause) {
      setIdentityErrors(getValidationErrors(cause));
      notify.apiError(cause, "Le profil n'a pas pu être enregistré.");
    } finally {
      setIsSavingIdentity(false);
    }
  };

  const handlePasswordSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!passwordComplete) return;

    setPasswordErrors({});
    setIsSavingPassword(true);

    try {
      await authService.changePassword('client', password);
      setPassword(EMPTY_PASSWORD);
      notify.success('Mot de passe modifié.');
    } catch (cause) {
      setPasswordErrors(getValidationErrors(cause));
      notify.apiError(cause, "Le mot de passe n'a pas pu être modifié.");
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleAvatarChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Le champ est réinitialisé tout de suite : rechoisir le même fichier
    // après un échec doit redéclencher l'événement.
    event.target.value = '';
    if (!file) return;

    if (file.size > AVATAR_MAX_BYTES) {
      notify.error('Image trop volumineuse (2 Mo maximum).');
      return;
    }

    setIsUploading(true);

    try {
      const updated = await authService.uploadClientAvatar(file);
      setUser(updated);
      notify.success('Photo de profil mise à jour.');
    } catch (cause) {
      notify.apiError(cause, "La photo n'a pas pu être envoyée.");
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mon profil"
        description="Vos informations de contact servent aux fournisseurs que vous joignez."
        eyebrow={
          hasLifetimeAccess ? (
            <Badge className="gap-1.5">
              <BadgeCheckIcon className="size-3" />
              Accès à vie actif
            </Badge>
          ) : null
        }
      />

      {hasLifetimeAccess ? null : (
        <Alert>
          <SparklesIcon />
          <AlertTitle>Accès à vie non activé</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              Les coordonnées des fournisseurs restent masquées tant que votre
              accès n'est pas réglé.
            </span>
            <Button size="sm" render={<Link to={paths.clientActivate} />}>
              Activer mon accès
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="min-w-0 space-y-6">
          {/* -------------------------------------------------------------- */}
          {/* Identité                                                      */}
          {/* -------------------------------------------------------------- */}
          <form
            noValidate
            onSubmit={(event) => void handleIdentitySubmit(event)}
            className="space-y-5 rounded-xl border bg-card p-6"
          >
            <div className="space-y-1">
              <h2 className="font-heading text-base font-semibold">
                Informations personnelles
              </h2>
              <p className="text-xs text-muted-foreground">
                Le téléphone est celui qui sert au règlement Orange Money.
              </p>
            </div>

            <Separator />

            <FieldGroup>
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="Prénom" required error={identityErrors.first_name}>
                  {(control) => (
                    <Input
                      {...control}
                      value={identity.first_name}
                      onChange={(event) =>
                        updateIdentity('first_name')(event.target.value)
                      }
                      autoComplete="given-name"
                    />
                  )}
                </FormField>

                <FormField label="Nom" required error={identityErrors.last_name}>
                  {(control) => (
                    <Input
                      {...control}
                      value={identity.last_name}
                      onChange={(event) =>
                        updateIdentity('last_name')(event.target.value)
                      }
                      autoComplete="family-name"
                    />
                  )}
                </FormField>
              </div>

              <FormField label="E-mail" required error={identityErrors.email}>
                {(control) => (
                  <Input
                    {...control}
                    type="email"
                    value={identity.email}
                    onChange={(event) => updateIdentity('email')(event.target.value)}
                    autoComplete="email"
                  />
                )}
              </FormField>

              <FormField
                label="Téléphone"
                required
                description="Format local ou international : 70 00 00 00 ou +226 70 00 00 00."
                error={identityErrors.phone}
              >
                {(control) => (
                  <Input
                    {...control}
                    type="tel"
                    value={identity.phone}
                    onChange={(event) => updateIdentity('phone')(event.target.value)}
                    autoComplete="tel"
                  />
                )}
              </FormField>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="submit"
                  disabled={!identityChanged || isSavingIdentity}
                >
                  <span style={{ display: 'contents' }}>
                    {isSavingIdentity ? <Spinner /> : <SaveIcon />}
                  </span>
                  <span>Enregistrer</span>
                </Button>
                {identityChanged ? (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() =>
                      setIdentity({
                        first_name: user?.first_name ?? '',
                        last_name: user?.last_name ?? '',
                        email: user?.email ?? '',
                        phone: user?.phone ?? '',
                      })
                    }
                  >
                    Annuler
                  </Button>
                ) : null}
              </div>
            </FieldGroup>
          </form>

          {/* -------------------------------------------------------------- */}
          {/* Mot de passe                                                  */}
          {/* -------------------------------------------------------------- */}
          <form
            noValidate
            onSubmit={(event) => void handlePasswordSubmit(event)}
            className="space-y-5 rounded-xl border bg-card p-6"
          >
            <div className="space-y-1">
              <h2 className="font-heading text-base font-semibold">
                Mot de passe
              </h2>
              <p className="text-xs text-muted-foreground">
                Huit caractères minimum, avec majuscule, minuscule et chiffre.
              </p>
            </div>

            <Separator />

            <FieldGroup>
              <FormField
                label="Mot de passe actuel"
                required
                error={passwordErrors.current_password}
              >
                {(control) => (
                  <Input
                    {...control}
                    type="password"
                    value={password.current_password}
                    onChange={(event) =>
                      updatePassword('current_password')(event.target.value)
                    }
                    autoComplete="current-password"
                  />
                )}
              </FormField>

              <div className="grid gap-5 sm:grid-cols-2">
                <FormField
                  label="Nouveau mot de passe"
                  required
                  error={passwordErrors.password || passwordErrors.new_password}
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="password"
                      value={password.password}
                      onChange={(event) =>
                        updatePassword('password')(event.target.value)
                      }
                      autoComplete="new-password"
                    />
                  )}
                </FormField>

                <FormField
                  label="Confirmation"
                  required
                  error={
                    passwordErrors.password_confirmation ||
                    passwordErrors.new_password_confirmation
                  }
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="password"
                      value={password.password_confirmation}
                      onChange={(event) =>
                        updatePassword('password_confirmation')(event.target.value)
                      }
                      autoComplete="new-password"
                    />
                  )}
                </FormField>
              </div>

              <Button
                type="submit"
                variant="outline"
                disabled={!passwordComplete || isSavingPassword}
              >
                <span style={{ display: 'contents' }}>
                  {isSavingPassword ? <Spinner /> : <KeyRoundIcon />}
                </span>
                <span>Modifier le mot de passe</span>
              </Button>
            </FieldGroup>
          </form>
        </div>

        {/* ---------------------------------------------------------------- */}
        {/* Avatar et récapitulatif                                         */}
        {/* ---------------------------------------------------------------- */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="space-y-4 rounded-xl border bg-card p-5 text-center">
            <Avatar className="mx-auto size-20">
              {user?.avatar ? (
                <AvatarImage src={storageUrl(user.avatar) ?? undefined} alt="" />
              ) : null}
              <AvatarFallback className="text-lg">
                {initials || <UserIcon className="size-6" />}
              </AvatarFallback>
            </Avatar>

            <div className="space-y-0.5">
              <p className="font-heading text-sm font-semibold">
                {user ? `${user.first_name} ${user.last_name}` : '—'}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {user?.email}
              </p>
            </div>

            <input
              ref={fileInput}
              type="file"
              accept={AVATAR_ACCEPT}
              hidden
              onChange={(event) => void handleAvatarChange(event)}
            />

            <Button
              variant="outline"
              size="sm"
              className="w-full"
              disabled={isUploading}
              onClick={() => fileInput.current?.click()}
            >
              <span style={{ display: 'contents' }}>
                {isUploading ? <Spinner /> : <UploadIcon />}
              </span>
              <span>Changer la photo</span>
            </Button>

            <p className="text-xs text-muted-foreground">
              JPG, PNG ou WebP — 2 Mo maximum.
            </p>
          </div>

          <div className="space-y-2.5 rounded-xl border bg-card p-5">
            <h2 className="font-heading text-sm font-semibold">Mon compte</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Accès à vie</dt>
                <dd className="font-medium">
                  {hasLifetimeAccess ? 'Actif' : 'Non activé'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Membre depuis</dt>
                <dd className="font-medium">{formatDate(user?.created_at)}</dd>
              </div>
              {typeof user?.payments_count === 'number' ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-xs text-muted-foreground">Paiements</dt>
                  <dd className="font-medium tabular-nums">
                    {user.payments_count}
                  </dd>
                </div>
              ) : null}
            </dl>

            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              render={<Link to={paths.clientPayments} />}
            >
              Voir mes paiements
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default ProfilePage;
