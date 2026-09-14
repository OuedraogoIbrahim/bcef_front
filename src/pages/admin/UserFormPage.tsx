/**
 * Création d'un compte par l'administration.
 *
 * Sert surtout à enrôler un fournisseur rencontré hors ligne : le compte est
 * créé avec un mot de passe provisoire, puis complété (entreprise, pièces
 * d'identité) depuis sa fiche.
 *
 * ⚠️ `POST /v1/admin/users` exige un `role_id` — l'identifiant du rôle, pas son
 * slug ; la liste vient de `GET /v1/admin/roles`.
 * ⚠️ Cette page ne fait que la création. La modification, l'attribution d'un
 * autre rôle et la fiche entreprise se font sur la page de détail.
 */

import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeftIcon, InfoIcon, TriangleAlertIcon, UserPlusIcon } from 'lucide-react';

import { FormField } from '@/components/shared/form-field';
import { PageHeader } from '@/components/shared/page-header';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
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
import { Spinner } from '@/components/ui/spinner';
import { useAsync, useAsyncAction } from '@/hooks/use-async';
import { ROLE_LABEL } from '@/lib/constants';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import { paths } from '@/routes/paths';
import type { RoleSlug } from '@/types/models';
import type { SelectOption } from '@/types/ui';

const MIN_PASSWORD_LENGTH = 8;

interface FormState {
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  password: string;
  role_id: number | null;
}

const EMPTY_FORM: FormState = {
  first_name: '',
  last_name: '',
  email: '',
  phone: '',
  password: '',
  role_id: null,
};

export function UserFormPage() {
  const navigate = useNavigate();

  const rolesRequest = useAsync(() => adminService.roles(), []);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);

  const create = useAsyncAction(
    (payload: {
      first_name: string;
      last_name: string;
      email: string;
      phone: string;
      password: string;
      role_id: number;
    }) => adminService.createUser(payload),
  );

  const update =
    <K extends keyof FormState>(key: K) =>
    (value: FormState[K]) =>
      setForm((previous) => ({ ...previous, [key]: value }));

  const roleOptions: SelectOption<number>[] = (rolesRequest.data ?? []).map(
    (role) => ({
      value: role.id,
      label: ROLE_LABEL[role.slug as RoleSlug] ?? role.name,
      description: role.slug,
    }),
  );

  const isValid =
    form.first_name.trim() !== '' &&
    form.last_name.trim() !== '' &&
    form.email.trim() !== '' &&
    form.phone.trim() !== '' &&
    form.password.length >= MIN_PASSWORD_LENGTH &&
    form.role_id !== null;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isValid || create.isPending) return;

    const created = await create.run({
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      password: form.password,
      role_id: form.role_id as number,
    });

    if (!created) return;

    notify.success('Compte créé.', {
      description:
        'Communiquez le mot de passe provisoire à son titulaire ; il pourra le changer depuis son espace.',
    });

    void navigate(paths.adminUser(created.id));
  };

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
        title="Nouveau compte"
        description="Créez un compte client, fournisseur ou administrateur."
      />

      <Alert>
        <InfoIcon />
        <AlertTitle>Mot de passe provisoire</AlertTitle>
        <AlertDescription>
          Le mot de passe saisi ici est communiqué au titulaire du compte, qui
          pourra le modifier depuis son espace. Le rôle choisi détermine l'espace
          de connexion et, pour un fournisseur, le tarif de publication appliqué.
        </AlertDescription>
      </Alert>

      <form noValidate onSubmit={(event) => void handleSubmit(event)}>
        <Card>
          <CardHeader>
            <CardTitle>Identité et accès</CardTitle>
            <CardDescription>
              Tous les champs sont obligatoires.
            </CardDescription>
          </CardHeader>

          <CardContent>
            <FieldGroup>
              {create.error ? (
                <Alert variant="destructive">
                  <TriangleAlertIcon />
                  <AlertTitle>Création impossible</AlertTitle>
                  <AlertDescription>{create.error}</AlertDescription>
                </Alert>
              ) : null}

              <div className="grid gap-5 sm:grid-cols-2">
                <FormField
                  label="Prénom"
                  required
                  error={create.fieldErrors.first_name}
                >
                  {(control) => (
                    <Input
                      {...control}
                      value={form.first_name}
                      onChange={(event) => update('first_name')(event.target.value)}
                      autoComplete="given-name"
                      disabled={create.isPending}
                    />
                  )}
                </FormField>

                <FormField
                  label="Nom"
                  required
                  error={create.fieldErrors.last_name}
                >
                  {(control) => (
                    <Input
                      {...control}
                      value={form.last_name}
                      onChange={(event) => update('last_name')(event.target.value)}
                      autoComplete="family-name"
                      disabled={create.isPending}
                    />
                  )}
                </FormField>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="E-mail" required error={create.fieldErrors.email}>
                  {(control) => (
                    <Input
                      {...control}
                      type="email"
                      value={form.email}
                      onChange={(event) => update('email')(event.target.value)}
                      autoComplete="email"
                      disabled={create.isPending}
                    />
                  )}
                </FormField>

                <FormField label="Téléphone" required error={create.fieldErrors.phone}>
                  {(control) => (
                    <Input
                      {...control}
                      type="tel"
                      value={form.phone}
                      onChange={(event) => update('phone')(event.target.value)}
                      placeholder="+226 70 00 00 00"
                      autoComplete="tel"
                      disabled={create.isPending}
                    />
                  )}
                </FormField>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <FormField
                  label="Mot de passe provisoire"
                  required
                  error={create.fieldErrors.password}
                  description={`Au moins ${MIN_PASSWORD_LENGTH} caractères.`}
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="password"
                      value={form.password}
                      onChange={(event) => update('password')(event.target.value)}
                      autoComplete="new-password"
                      disabled={create.isPending}
                    />
                  )}
                </FormField>

                <FormField
                  label="Rôle"
                  required
                  error={create.fieldErrors.role_id}
                  description="Détermine l'espace de connexion."
                >
                  {(control) => (
                    <SearchableSelect<number>
                      id={control.id}
                      options={roleOptions}
                      value={form.role_id}
                      onValueChange={(next) => update('role_id')(next)}
                      placeholder="Choisir un rôle"
                      emptyMessage="Aucun rôle."
                      disabled={create.isPending || rolesRequest.isLoading}
                      required
                    />
                  )}
                </FormField>
              </div>
            </FieldGroup>
          </CardContent>

          <CardFooter className="justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              render={<Link to={paths.adminUsers} />}
              nativeButton={false}
            >
              Annuler
            </Button>
            <Button type="submit" disabled={!isValid || create.isPending}>
              <span style={{ display: 'contents' }}>
                {create.isPending ? <Spinner /> : <UserPlusIcon />}
              </span>
              <span>Créer le compte</span>
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  );
}

export default UserFormPage;
