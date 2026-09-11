/**
 * Fiche d'un compte.
 *
 * Point d'entrée unique pour tout ce qui touche à un utilisateur : identité,
 * rôle, entreprise (pour un fournisseur), pièce d'identité et activation. Les
 * routes d'écriture étant éclatées côté backend, la page les regroupe en
 * sections indépendantes, chacune avec son propre état d'enregistrement.
 *
 * ⚠️ `POST /v1/admin/users/{id}/roles` **ajoute** un rôle : le backend ne
 * propose pas de retrait, la page parle donc d'attribution et non de
 * remplacement.
 * ⚠️ L'entreprise se lit sur une route séparée (`/users/{id}/company`) et peut
 * ne pas exister : création puis mise à jour sont deux routes distinctes.
 * ⚠️ Le logo s'envoie après coup, en `multipart/form-data`, comme partout
 * ailleurs sur la plateforme.
 */

import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeftIcon,
  BadgeCheckIcon,
  BuildingIcon,
  IdCardIcon,
  MailIcon,
  PhoneIcon,
  SaveIcon,
  ShieldCheckIcon,
  Trash2Icon,
  UploadIcon,
  UserIcon,
} from 'lucide-react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { FormField } from '@/components/shared/form-field';
import { PageHeader } from '@/components/shared/page-header';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useAsync } from '@/hooks/use-async';
import { getValidationErrors, storageUrl } from '@/lib/api-client';
import {
  CITY_OPTIONS,
  IDENTITY_DOCUMENT_TYPE_LABEL,
  ROLE_LABEL,
} from '@/lib/constants';
import {
  formatDate,
  formatDateTime,
  fullName,
  initials,
  mailtoHref,
  telHref,
} from '@/lib/format';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import { paths } from '@/routes/paths';
import type { AdminUser, Company, RoleSlug } from '@/types/models';
import type { SelectOption } from '@/types/ui';

const LOGO_ACCEPT = 'image/jpeg,image/png,image/webp';
const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const MIN_PASSWORD_LENGTH = 8;

interface IdentityForm {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  password: string;
}

interface CompanyForm {
  company_name: string;
  email: string;
  contact_1: string;
  contact_2: string;
  whatsapp_contact: string;
  address: string;
  city: string;
  description: string;
}

const EMPTY_COMPANY_FORM: CompanyForm = {
  company_name: '',
  email: '',
  contact_1: '',
  contact_2: '',
  whatsapp_contact: '',
  address: '',
  city: '',
  description: '',
};

/** Libellés des rôles d'un compte, que le backend les hydrate ou non. */
function roleLabels(user: AdminUser): string[] {
  return (user.roles ?? []).map((role) => {
    const slug = typeof role === 'string' ? role : role.slug;
    return (
      ROLE_LABEL[slug as RoleSlug] ?? (typeof role === 'string' ? role : role.name)
    );
  });
}

function toCompanyForm(company: Company | null): CompanyForm {
  if (!company) return EMPTY_COMPANY_FORM;

  return {
    company_name: company.company_name,
    email: company.email ?? '',
    contact_1: company.contact_1 ?? '',
    contact_2: company.contact_2 ?? '',
    whatsapp_contact: company.whatsapp_contact ?? '',
    address: company.address ?? '',
    city: company.city ?? '',
    description: company.description ?? '',
  };
}

function DetailSkeleton() {
  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-6">
        <Skeleton className="h-72 rounded-xl" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
      <div className="space-y-6">
        <Skeleton className="h-56 rounded-xl" />
        <Skeleton className="h-44 rounded-xl" />
      </div>
    </div>
  );
}

export function UserDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const request = useAsync(
    () => (id ? adminService.user(id) : Promise.reject(new Error('Compte inconnu'))),
    [id],
  );

  const companyRequest = useAsync(
    () => (id ? adminService.userCompany(id) : Promise.resolve(null)),
    [id],
  );

  const rolesRequest = useAsync(() => adminService.roles(), []);

  /* --- Identité ---------------------------------------------------------- */
  const [identityForm, setIdentityForm] = useState<IdentityForm | null>(null);
  const [identityErrors, setIdentityErrors] = useState<Record<string, string[]>>({});
  const [isSavingIdentity, setIsSavingIdentity] = useState(false);

  /* --- Entreprise -------------------------------------------------------- */
  const [companyForm, setCompanyForm] = useState<CompanyForm | null>(null);
  const [companyErrors, setCompanyErrors] = useState<Record<string, string[]>>({});
  const [isSavingCompany, setIsSavingCompany] = useState(false);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const logoInput = useRef<HTMLInputElement>(null);

  /* --- Rôle, activation, suppression ------------------------------------- */
  const [roleToAssign, setRoleToAssign] = useState<number | null>(null);
  const [isAssigning, setIsAssigning] = useState(false);
  const [isToggling, setIsToggling] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  const user = request.data;
  const company = companyRequest.data ?? null;

  // Les formulaires sont initialisés à la première donnée reçue, puis vivent
  // leur vie : on ne les écrase pas à chaque rafraîchissement.
  const identity: IdentityForm = identityForm ?? {
    first_name: user?.first_name ?? '',
    last_name: user?.last_name ?? '',
    email: user?.email ?? '',
    phone: user?.phone ?? '',
    password: '',
  };

  const companyValues: CompanyForm = companyForm ?? toCompanyForm(company);

  const updateIdentity =
    <K extends keyof IdentityForm>(key: K) =>
    (value: IdentityForm[K]) =>
      setIdentityForm({ ...identity, [key]: value });

  const updateCompany =
    <K extends keyof CompanyForm>(key: K) =>
    (value: CompanyForm[K]) =>
      setCompanyForm({ ...companyValues, [key]: value });

  const roleOptions: SelectOption<number>[] = (rolesRequest.data ?? []).map(
    (role) => ({
      value: role.id,
      label: ROLE_LABEL[role.slug as RoleSlug] ?? role.name,
      description: role.slug,
    }),
  );

  const handleSaveIdentity = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!id || isSavingIdentity) return;

    setIdentityErrors({});
    setIsSavingIdentity(true);

    try {
      const saved = await adminService.updateUser(id, {
        first_name: identity.first_name.trim(),
        last_name: identity.last_name.trim(),
        email: identity.email.trim(),
        phone: identity.phone.trim(),
        // Champ laissé vide = mot de passe inchangé.
        ...(identity.password ? { password: identity.password } : {}),
      });

      request.setData(saved);
      setIdentityForm({ ...identity, password: '' });
      notify.success('Compte mis à jour.');
    } catch (cause) {
      setIdentityErrors(getValidationErrors(cause));
      notify.apiError(cause, "Le compte n'a pas pu être mis à jour.");
    } finally {
      setIsSavingIdentity(false);
    }
  };

  const handleSaveCompany = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!id || isSavingCompany) return;

    setCompanyErrors({});
    setIsSavingCompany(true);

    const payload = {
      company_name: companyValues.company_name.trim(),
      email: companyValues.email.trim() || null,
      contact_1: companyValues.contact_1.trim(),
      contact_2: companyValues.contact_2.trim() || null,
      whatsapp_contact: companyValues.whatsapp_contact.trim() || null,
      address: companyValues.address.trim() || null,
      city: companyValues.city.trim() || null,
      description: companyValues.description.trim() || null,
    };

    try {
      const saved = company
        ? await adminService.updateUserCompany(id, payload)
        : await adminService.createUserCompany(id, payload);

      companyRequest.setData(saved);
      setCompanyForm(toCompanyForm(saved));
      notify.success(
        company ? 'Profil entreprise mis à jour.' : 'Profil entreprise créé.',
      );
    } catch (cause) {
      setCompanyErrors(getValidationErrors(cause));
      notify.apiError(cause, "Le profil entreprise n'a pas pu être enregistré.");
    } finally {
      setIsSavingCompany(false);
    }
  };

  const handleLogoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Réinitialisé tout de suite : rechoisir le même fichier après un échec
    // doit redéclencher l'événement.
    event.target.value = '';
    if (!file || !id) return;

    if (file.size > LOGO_MAX_BYTES) {
      notify.error('Image trop volumineuse (2 Mo maximum).');
      return;
    }

    setIsUploadingLogo(true);

    try {
      await adminService.uploadUserCompanyLogo(id, file);
      await companyRequest.reload();
      notify.success('Logo mis à jour.');
    } catch (cause) {
      notify.apiError(cause, "Le logo n'a pas pu être envoyé.");
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleAssignRole = async () => {
    if (!id || roleToAssign === null || isAssigning) return;

    setIsAssigning(true);

    try {
      await adminService.assignUserRole(id, roleToAssign);
      setRoleToAssign(null);
      await request.reload();
      notify.success('Rôle attribué.');
    } catch (cause) {
      notify.apiError(cause, "Le rôle n'a pas pu être attribué.");
    } finally {
      setIsAssigning(false);
    }
  };

  const handleToggleActive = async () => {
    if (!id || isToggling) return;

    setIsToggling(true);

    try {
      await adminService.toggleUserActive(id);
      await request.reload();
    } catch (cause) {
      notify.apiError(cause, "L'état du compte n'a pas pu être modifié.");
    } finally {
      setIsToggling(false);
    }
  };

  const handleDelete = async () => {
    if (!id) return;

    await adminService.deleteUser(id);
    notify.success('Compte supprimé.');

    void navigate(paths.adminUsers);
  };

  if (request.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-72" />
        <DetailSkeleton />
      </div>
    );
  }

  if (request.error || !user) {
    return (
      <EmptyState
        title="Compte introuvable"
        description={request.error ?? "Ce compte n'existe pas ou a été supprimé."}
        icon={UserIcon}
        action={
          <Button variant="outline" render={<Link to={paths.adminUsers} />} nativeButton={false}>
            Retour aux utilisateurs
          </Button>
        }
      />
    );
  }

  const document_ = user.latest_identity_document;
  const logoUrl = storageUrl(company?.logo);
  const labels = roleLabels(user);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Button
            variant="ghost"
            size="sm"
            render={<Link to={paths.adminUsers} />}
            nativeButton={false}
          >
            <ArrowLeftIcon />
            Utilisateurs
          </Button>
        }
        title={fullName(user)}
        description={`Compte #${user.id} · inscrit le ${formatDate(user.created_at)}`}
        actions={
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Switch
                id="user-active"
                checked={user.is_active !== false}
                onCheckedChange={() => void handleToggleActive()}
                disabled={isToggling}
              />
              <label htmlFor="user-active" className="text-sm">
                {user.is_active === false ? 'Désactivé' : 'Actif'}
              </label>
            </div>
            <Button variant="outline" onClick={() => setIsDeleteOpen(true)}>
              <Trash2Icon />
              Supprimer
            </Button>
          </div>
        }
      />

      {user.is_active === false ? (
        <Alert variant="destructive">
          <ShieldCheckIcon />
          <AlertTitle>Compte désactivé</AlertTitle>
          <AlertDescription>
            Son titulaire ne peut plus se connecter. Ses annonces publiées
            restent en ligne.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          {/* -------------------------------------------------------------- */}
          {/* Identité                                                      */}
          {/* -------------------------------------------------------------- */}
          <form noValidate onSubmit={(event) => void handleSaveIdentity(event)}>
            <Card>
              <CardHeader>
                <CardTitle>Identité</CardTitle>
                <CardDescription>
                  Les coordonnées de connexion du titulaire.
                </CardDescription>
              </CardHeader>

              <CardContent>
                <FieldGroup>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <FormField
                      label="Prénom"
                      required
                      error={identityErrors.first_name}
                    >
                      {(control) => (
                        <Input
                          {...control}
                          value={identity.first_name}
                          onChange={(event) =>
                            updateIdentity('first_name')(event.target.value)
                          }
                          disabled={isSavingIdentity}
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
                          disabled={isSavingIdentity}
                        />
                      )}
                    </FormField>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <FormField label="E-mail" required error={identityErrors.email}>
                      {(control) => (
                        <Input
                          {...control}
                          type="email"
                          value={identity.email}
                          onChange={(event) =>
                            updateIdentity('email')(event.target.value)
                          }
                          disabled={isSavingIdentity}
                        />
                      )}
                    </FormField>

                    <FormField label="Téléphone" required error={identityErrors.phone}>
                      {(control) => (
                        <Input
                          {...control}
                          type="tel"
                          value={identity.phone}
                          onChange={(event) =>
                            updateIdentity('phone')(event.target.value)
                          }
                          disabled={isSavingIdentity}
                        />
                      )}
                    </FormField>
                  </div>

                  <FormField
                    label="Nouveau mot de passe"
                    error={identityErrors.password}
                    description={`Laissez vide pour ne pas le changer. Au moins ${MIN_PASSWORD_LENGTH} caractères.`}
                  >
                    {(control) => (
                      <Input
                        {...control}
                        type="password"
                        value={identity.password}
                        onChange={(event) =>
                          updateIdentity('password')(event.target.value)
                        }
                        autoComplete="new-password"
                        disabled={isSavingIdentity}
                      />
                    )}
                  </FormField>
                </FieldGroup>
              </CardContent>

              <CardFooter className="justify-end">
                <Button type="submit" disabled={isSavingIdentity}>
                  {isSavingIdentity ? <Spinner /> : <SaveIcon />}
                  Enregistrer
                </Button>
              </CardFooter>
            </Card>
          </form>

          {/* -------------------------------------------------------------- */}
          {/* Entreprise                                                    */}
          {/* -------------------------------------------------------------- */}
          <form noValidate onSubmit={(event) => void handleSaveCompany(event)}>
            <Card>
              <CardHeader>
                <CardTitle>Profil entreprise</CardTitle>
                <CardDescription>
                  {company
                    ? 'Les coordonnées publiées sur les annonces, une fois l’accès à vie payé par le client.'
                    : "Ce compte n'a pas encore de profil entreprise. Créez-le pour qu'il puisse publier."}
                </CardDescription>
              </CardHeader>

              <CardContent>
                {companyRequest.isLoading ? (
                  <Skeleton className="h-64" />
                ) : (
                  <FieldGroup>
                    <div className="flex items-center gap-4">
                      <Avatar className="size-16 rounded-lg">
                        {logoUrl ? <AvatarImage src={logoUrl} alt="" /> : null}
                        <AvatarFallback className="rounded-lg">
                          <BuildingIcon className="size-6" />
                        </AvatarFallback>
                      </Avatar>

                      <div className="space-y-1">
                        <input
                          ref={logoInput}
                          type="file"
                          accept={LOGO_ACCEPT}
                          hidden
                          onChange={(event) => void handleLogoChange(event)}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isUploadingLogo || !company}
                          onClick={() => logoInput.current?.click()}
                        >
                          {isUploadingLogo ? <Spinner /> : <UploadIcon />}
                          {logoUrl ? 'Changer le logo' : 'Ajouter un logo'}
                        </Button>
                        <p className="text-xs text-muted-foreground">
                          {company
                            ? 'JPG, PNG ou WebP — 2 Mo maximum.'
                            : "Enregistrez d'abord le profil pour pouvoir envoyer un logo."}
                        </p>
                      </div>
                    </div>

                    <Separator />

                    <FormField
                      label="Nom commercial"
                      required
                      error={companyErrors.company_name}
                    >
                      {(control) => (
                        <Input
                          {...control}
                          value={companyValues.company_name}
                          onChange={(event) =>
                            updateCompany('company_name')(event.target.value)
                          }
                          disabled={isSavingCompany}
                        />
                      )}
                    </FormField>

                    <div className="grid gap-5 sm:grid-cols-2">
                      <FormField
                        label="Téléphone principal"
                        required
                        error={companyErrors.contact_1}
                        description="Le numéro que le client débloque en payant."
                      >
                        {(control) => (
                          <Input
                            {...control}
                            type="tel"
                            value={companyValues.contact_1}
                            onChange={(event) =>
                              updateCompany('contact_1')(event.target.value)
                            }
                            disabled={isSavingCompany}
                          />
                        )}
                      </FormField>

                      <FormField
                        label="Téléphone secondaire"
                        error={companyErrors.contact_2}
                      >
                        {(control) => (
                          <Input
                            {...control}
                            type="tel"
                            value={companyValues.contact_2}
                            onChange={(event) =>
                              updateCompany('contact_2')(event.target.value)
                            }
                            disabled={isSavingCompany}
                          />
                        )}
                      </FormField>
                    </div>

                    <div className="grid gap-5 sm:grid-cols-2">
                      <FormField
                        label="WhatsApp"
                        error={companyErrors.whatsapp_contact}
                      >
                        {(control) => (
                          <Input
                            {...control}
                            type="tel"
                            value={companyValues.whatsapp_contact}
                            onChange={(event) =>
                              updateCompany('whatsapp_contact')(event.target.value)
                            }
                            disabled={isSavingCompany}
                          />
                        )}
                      </FormField>

                      <FormField label="E-mail" error={companyErrors.email}>
                        {(control) => (
                          <Input
                            {...control}
                            type="email"
                            value={companyValues.email}
                            onChange={(event) =>
                              updateCompany('email')(event.target.value)
                            }
                            disabled={isSavingCompany}
                          />
                        )}
                      </FormField>
                    </div>

                    <div className="grid gap-5 sm:grid-cols-2">
                      <FormField label="Ville" error={companyErrors.city}>
                        {(control) => (
                          <SearchableSelect<string>
                            id={control.id}
                            options={CITY_OPTIONS}
                            value={companyValues.city || null}
                            onValueChange={(next) => updateCompany('city')(next ?? '')}
                            placeholder="Choisir une ville"
                            emptyMessage="Aucune ville."
                            disabled={isSavingCompany}
                            clearable
                          />
                        )}
                      </FormField>

                      <FormField label="Adresse" error={companyErrors.address}>
                        {(control) => (
                          <Input
                            {...control}
                            value={companyValues.address}
                            onChange={(event) =>
                              updateCompany('address')(event.target.value)
                            }
                            disabled={isSavingCompany}
                          />
                        )}
                      </FormField>
                    </div>

                    <FormField label="Description" error={companyErrors.description}>
                      {(control) => (
                        <Textarea
                          {...control}
                          value={companyValues.description}
                          onChange={(event) =>
                            updateCompany('description')(event.target.value)
                          }
                          rows={3}
                          disabled={isSavingCompany}
                        />
                      )}
                    </FormField>
                  </FieldGroup>
                )}
              </CardContent>

              <CardFooter className="justify-end">
                <Button
                  type="submit"
                  disabled={
                    isSavingCompany ||
                    companyRequest.isLoading ||
                    companyValues.company_name.trim() === '' ||
                    companyValues.contact_1.trim() === ''
                  }
                >
                  {isSavingCompany ? <Spinner /> : <SaveIcon />}
                  {company ? 'Enregistrer' : 'Créer le profil'}
                </Button>
              </CardFooter>
            </Card>
          </form>
        </div>

        {/* ---------------------------------------------------------------- */}
        {/* Colonne latérale                                                */}
        {/* ---------------------------------------------------------------- */}
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Le compte</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-3">
                <Avatar className="size-12">
                  {user.avatar ? (
                    <AvatarImage src={storageUrl(user.avatar) ?? undefined} alt="" />
                  ) : null}
                  <AvatarFallback>{initials(user)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <span className="block truncate font-medium">{fullName(user)}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    Compte #{user.id}
                  </span>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="justify-start"
                  render={<a href={telHref(user.phone) ?? '#'} />}
                  nativeButton={false}
                >
                  <PhoneIcon />
                  {user.phone}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="justify-start"
                  render={<a href={mailtoHref(user.email) ?? '#'} />}
                  nativeButton={false}
                >
                  <MailIcon />
                  <span className="truncate">{user.email}</span>
                </Button>
              </div>

              <Separator />

              <dl className="space-y-2 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Accès à vie</dt>
                  <dd>
                    {user.has_lifetime_access ? (
                      <Badge className="bg-success text-success-foreground">
                        <BadgeCheckIcon className="size-3" />
                        Payé
                      </Badge>
                    ) : (
                      <Badge variant="outline">Non</Badge>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Identité vérifiée</dt>
                  <dd>
                    {user.is_identity_verified ? (
                      <Badge className="bg-success text-success-foreground">Oui</Badge>
                    ) : (
                      <Badge variant="outline">Non</Badge>
                    )}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">E-mail vérifié</dt>
                  <dd className="text-right">
                    {user.email_verified_at
                      ? formatDate(user.email_verified_at)
                      : 'Non'}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-muted-foreground">Paiements</dt>
                  <dd className="tabular-nums">{user.payments_count ?? 0}</dd>
                </div>
              </dl>

              <Button
                variant="outline"
                size="sm"
                className="w-full"
                render={<Link to={`${paths.adminPayments}?user_id=${user.id}`} />}
                nativeButton={false}
              >
                Voir ses paiements
              </Button>
            </CardContent>
          </Card>

          {/* -------------------------------------------------------------- */}
          {/* Rôles                                                         */}
          {/* -------------------------------------------------------------- */}
          <Card>
            <CardHeader>
              <CardTitle>Rôles</CardTitle>
              <CardDescription>
                Attribuer un rôle ouvre l'espace correspondant à ce compte.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {labels.length === 0 ? (
                  <span className="text-sm text-muted-foreground">
                    Aucun rôle attribué.
                  </span>
                ) : (
                  labels.map((label) => (
                    <Badge key={label} variant="secondary">
                      {label}
                    </Badge>
                  ))
                )}
              </div>

              <Separator />

              <SearchableSelect<number>
                options={roleOptions}
                value={roleToAssign}
                onValueChange={setRoleToAssign}
                placeholder="Choisir un rôle"
                emptyMessage="Aucun rôle."
                disabled={rolesRequest.isLoading || isAssigning}
                clearable
                aria-label="Rôle à attribuer"
              />

              <Button
                size="sm"
                className="w-full"
                disabled={roleToAssign === null || isAssigning}
                onClick={() => void handleAssignRole()}
              >
                {isAssigning ? <Spinner /> : null}
                Attribuer ce rôle
              </Button>
            </CardContent>
          </Card>

          {/* -------------------------------------------------------------- */}
          {/* Pièce d'identité                                              */}
          {/* -------------------------------------------------------------- */}
          <Card>
            <CardHeader>
              <CardTitle>Pièce d'identité</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {document_ ? (
                <>
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 text-sm">
                      <IdCardIcon className="size-4 text-muted-foreground" />
                      {IDENTITY_DOCUMENT_TYPE_LABEL[document_.document_type] ??
                        document_.document_type}
                    </span>
                    <StatusBadge kind="identity" status={document_.status} />
                  </div>

                  <dl className="space-y-2 text-sm">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Numéro</dt>
                      <dd className="font-medium">
                        {document_.document_number ?? '—'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-muted-foreground">Déposée le</dt>
                      <dd>{formatDateTime(document_.created_at)}</dd>
                    </div>
                    {document_.verified_at ? (
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted-foreground">Traitée le</dt>
                        <dd>{formatDateTime(document_.verified_at)}</dd>
                      </div>
                    ) : null}
                  </dl>

                  {document_.rejection_reason ? (
                    <p className="rounded-lg bg-destructive/10 p-2.5 text-xs text-destructive">
                      {document_.rejection_reason}
                    </p>
                  ) : null}

                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    render={<Link to={paths.adminKyc} />}
                    nativeButton={false}
                  >
                    Ouvrir la file de vérification
                  </Button>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Aucune pièce déposée par ce compte.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={isDeleteOpen}
        onOpenChange={setIsDeleteOpen}
        title="Supprimer ce compte ?"
        description={`Le compte de ${fullName(user)} (${user.email}) sera supprimé. Préférez la désactivation pour conserver l'historique des paiements et des annonces.`}
        confirmLabel="Supprimer définitivement"
        destructive
        icon={Trash2Icon}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export default UserDetailPage;
