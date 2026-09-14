/**
 * Profil du compte fournisseur.
 *
 * ⚠️ Contrairement à l'espace client, le backend fournisseur n'expose **ni**
 * mise à jour d'identité **ni** upload d'avatar : `provider.php` ne déclare que
 * `GET auth/me` et `PUT auth/change-password`. L'identité est donc affichée en
 * lecture seule, avec le chemin réel pour la faire corriger (le support), et le
 * seul formulaire de la page est le changement de mot de passe.
 *
 * Ce qui relève de l'entreprise — nom commercial, contacts publics, logo — vit
 * sur la page « Profil entreprise », qui possède, elle, ses routes d'écriture.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheckIcon,
  BuildingIcon,
  KeyRoundIcon,
  MailIcon,
  PhoneIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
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
import { useSettings } from '@/context/settings-context';
import { getValidationErrors, storageUrl } from '@/lib/api-client';
import { ROLE_LABEL } from '@/lib/constants';
import {
  formatDate,
  formatPhone,
  initials,
  mailtoHref,
  telHref,
} from '@/lib/format';
import { notify } from '@/lib/notify';
import { authService } from '@/services/auth.service';
import { paths } from '@/routes/paths';
import type { RoleSlug } from '@/types/models';

const EMPTY_PASSWORD = {
  current_password: '',
  password: '',
  password_confirmation: '',
};

export function ProfilePage() {
  const { user, role } = useAuth();
  const { supportPhone, supportEmail } = useSettings();

  const [password, setPassword] = useState(EMPTY_PASSWORD);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSaving, setIsSaving] = useState(false);

  const complete =
    password.current_password !== '' &&
    password.password !== '' &&
    password.password_confirmation !== '';

  const update = (key: keyof typeof password) => (value: string) =>
    setPassword((previous) => ({ ...previous, [key]: value }));

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!complete) return;

    setFieldErrors({});
    setIsSaving(true);

    try {
      await authService.changePassword('provider', password);
      setPassword(EMPTY_PASSWORD);
      notify.success('Mot de passe modifié.');
    } catch (cause) {
      setFieldErrors(getValidationErrors(cause));
      notify.apiError(cause, "Le mot de passe n'a pas pu être modifié.");
    } finally {
      setIsSaving(false);
    }
  };

  const roleLabel = role ? (ROLE_LABEL[role as RoleSlug] ?? role) : null;
  const isVerified = user?.is_identity_verified === true;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mon compte"
        description="Vos identifiants de connexion et l'état de votre compte fournisseur."
        eyebrow={
          roleLabel ? <Badge variant="secondary">{roleLabel}</Badge> : null
        }
      />

      {isVerified ? null : (
        <Alert>
          <ShieldAlertIcon />
          <AlertTitle>Identité non vérifiée</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              La vérification d'identité est exigée avant la validation de vos
              annonces par l'administration.
            </span>
            <Button size="sm" render={<Link to={paths.providerKyc} />}>
              Déposer ma pièce
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="min-w-0 space-y-6">
          {/* ---------------------------------------------------------------- */}
          {/* Identité — lecture seule (aucune route d'écriture côté backend)  */}
          {/* ---------------------------------------------------------------- */}
          <section className="space-y-5 rounded-xl border bg-card p-6">
            <div className="space-y-1">
              <h2 className="font-heading text-base font-semibold">
                Informations personnelles
              </h2>
              <p className="text-xs text-muted-foreground">
                Ces informations identifient le titulaire du compte. Elles ne
                sont pas modifiables en ligne.
              </p>
            </div>

            <Separator />

            <dl className="grid gap-5 sm:grid-cols-2">
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Prénom</dt>
                <dd className="text-sm font-medium">{user?.first_name ?? '—'}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Nom</dt>
                <dd className="text-sm font-medium">{user?.last_name ?? '—'}</dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">E-mail</dt>
                <dd className="flex items-center gap-1.5 text-sm font-medium">
                  <MailIcon className="size-3.5 shrink-0 text-muted-foreground" />
                  <span className="truncate">{user?.email ?? '—'}</span>
                </dd>
              </div>
              <div className="space-y-1">
                <dt className="text-xs text-muted-foreground">Téléphone</dt>
                <dd className="flex items-center gap-1.5 text-sm font-medium">
                  <PhoneIcon className="size-3.5 shrink-0 text-muted-foreground" />
                  {formatPhone(user?.phone)}
                </dd>
              </div>
            </dl>

            <div className="space-y-2 rounded-lg border border-dashed bg-muted/30 p-4">
              <p className="text-xs font-medium">
                Une correction à apporter à votre identité ?
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Un changement de nom, d'e-mail ou de téléphone se fait par le
                support, qui vérifie la pièce d'identité correspondante.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button
                  size="sm"
                  variant="outline"
                  nativeButton={false}
                  render={<a href={telHref(supportPhone) ?? undefined} />}
                >
                  <PhoneIcon />
                  {supportPhone}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  nativeButton={false}
                  render={
                    <a
                      href={
                        mailtoHref(
                          supportEmail,
                          'Correction de mes informations fournisseur',
                        ) ?? undefined
                      }
                    />
                  }
                >
                  <MailIcon />
                  {supportEmail}
                </Button>
              </div>
            </div>
          </section>

          {/* ---------------------------------------------------------------- */}
          {/* Mot de passe                                                    */}
          {/* ---------------------------------------------------------------- */}
          <form
            noValidate
            onSubmit={(event) => void handleSubmit(event)}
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
                error={fieldErrors.current_password}
              >
                {(control) => (
                  <Input
                    {...control}
                    type="password"
                    value={password.current_password}
                    onChange={(event) =>
                      update('current_password')(event.target.value)
                    }
                    autoComplete="current-password"
                    disabled={isSaving}
                  />
                )}
              </FormField>

              <div className="grid gap-5 sm:grid-cols-2">
                <FormField
                  label="Nouveau mot de passe"
                  required
                  error={fieldErrors.password || fieldErrors.new_password}
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="password"
                      value={password.password}
                      onChange={(event) => update('password')(event.target.value)}
                      autoComplete="new-password"
                      disabled={isSaving}
                    />
                  )}
                </FormField>

                <FormField
                  label="Confirmation"
                  required
                  error={
                    fieldErrors.password_confirmation ||
                    fieldErrors.new_password_confirmation
                  }
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="password"
                      value={password.password_confirmation}
                      onChange={(event) =>
                        update('password_confirmation')(event.target.value)
                      }
                      autoComplete="new-password"
                      disabled={isSaving}
                    />
                  )}
                </FormField>
              </div>

              <Button
                type="submit"
                variant="outline"
                disabled={!complete || isSaving}
              >
                <span style={{ display: 'contents' }}>
                  {isSaving ? <Spinner /> : <KeyRoundIcon />}
                </span>
                <span>Modifier le mot de passe</span>
              </Button>
            </FieldGroup>
          </form>
        </div>

        {/* ------------------------------------------------------------------ */}
        {/* Récapitulatif                                                     */}
        {/* ------------------------------------------------------------------ */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="space-y-4 rounded-xl border bg-card p-5 text-center">
            <Avatar className="mx-auto size-20">
              {user?.avatar ? (
                <AvatarImage src={storageUrl(user.avatar) ?? undefined} alt="" />
              ) : null}
              <AvatarFallback className="text-lg">
                {user ? initials(user) : <UserIcon className="size-6" />}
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

            {isVerified ? (
              <Badge className="gap-1.5">
                <BadgeCheckIcon className="size-3" />
                Identité vérifiée
              </Badge>
            ) : (
              <Badge variant="outline" className="gap-1.5">
                <ShieldAlertIcon className="size-3" />
                Identité à vérifier
              </Badge>
            )}
          </div>

          <div className="space-y-2.5 rounded-xl border bg-card p-5">
            <h2 className="font-heading text-sm font-semibold">Mon compte</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Activité</dt>
                <dd className="font-medium">{roleLabel ?? '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Compte actif</dt>
                <dd className="font-medium">
                  {user?.is_active === false ? 'Suspendu' : 'Oui'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Membre depuis</dt>
                <dd className="font-medium">{formatDate(user?.created_at)}</dd>
              </div>
            </dl>

            <Separator />

            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start"
              render={<Link to={paths.providerCompany} />}
            >
              <BuildingIcon />
              Profil entreprise
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start"
              render={<Link to={paths.providerKyc} />}
            >
              <ShieldCheckIcon />
              Vérification d'identité
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default ProfilePage;
