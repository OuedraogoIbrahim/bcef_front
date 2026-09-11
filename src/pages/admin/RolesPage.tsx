/**
 * Rôles et permissions.
 *
 * Le rôle décide de tout : l'espace de connexion, ce qu'un compte peut publier
 * et le tarif de publication qui lui est appliqué. Les permissions sont la
 * granularité fine derrière ce rôle.
 *
 * ⚠️ `slug` est **obligatoire** à la création d'un rôle comme d'une permission,
 * et unique en base — c'est lui que le code interroge, jamais le libellé.
 * ⚠️ `POST /v1/admin/roles/{id}/permissions` **remplace** la totalité des
 * permissions du rôle : la matrice envoie donc toujours la sélection complète.
 * ⚠️ Le rôle `admin` est protégé côté backend : sa suppression revient en 422.
 * ⚠️ Une permission n'a pas de description côté API (le backend ne valide que
 * `name` et `slug`) : le champ n'est pas proposé.
 */

import { useState } from 'react';
import {
  KeyRoundIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
  ShieldIcon,
  Trash2Icon,
  UsersIcon,
} from 'lucide-react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { FormField } from '@/components/shared/form-field';
import { PageHeader } from '@/components/shared/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useAsync } from '@/hooks/use-async';
import { getValidationErrors } from '@/lib/api-client';
import { ROLE_LABEL } from '@/lib/constants';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import type { Permission, Role, RoleSlug } from '@/types/models';

/** Rôle que le backend refuse de supprimer. */
const PROTECTED_ROLE_SLUG = 'admin';

/**
 * Regroupement des permissions par verbe d'action, pour rendre la matrice
 * lisible. Le backend ne porte aucune notion de groupe.
 */
const GROUP_LABEL: Record<string, string> = {
  manage: 'Administration',
  validate: 'Modération',
  verify: 'Modération',
  publish: 'Publication',
  send: 'Opérations',
  assign: 'Opérations',
  view: 'Consultation',
  submit: 'Compte',
  respond: 'Compte',
  contact: 'Compte',
};

function groupOf(permission: Permission): string {
  const verb = permission.slug.split('_')[0];
  return GROUP_LABEL[verb] ?? 'Autres';
}

/** Slug technique dérivé d'un libellé, proposé tant que l'admin n'y touche pas. */
function slugify(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

interface RoleForm {
  name: string;
  slug: string;
  description: string;
}

const EMPTY_ROLE_FORM: RoleForm = { name: '', slug: '', description: '' };

interface PermissionForm {
  name: string;
  slug: string;
}

const EMPTY_PERMISSION_FORM: PermissionForm = { name: '', slug: '' };

function ListSkeleton() {
  return (
    <div className="space-y-2 rounded-xl border bg-card p-4">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 py-2">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-5 w-32 rounded-full" />
          <Skeleton className="ml-auto h-4 w-20" />
          <Skeleton className="h-8 w-24" />
        </div>
      ))}
    </div>
  );
}

export function RolesPage() {
  const rolesRequest = useAsync(() => adminService.roles(), []);
  const permissionsRequest = useAsync(() => adminService.permissions(), []);

  /* --- Rôles -------------------------------------------------------------- */
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [isRoleFormOpen, setIsRoleFormOpen] = useState(false);
  const [roleForm, setRoleForm] = useState<RoleForm>(EMPTY_ROLE_FORM);
  const [roleErrors, setRoleErrors] = useState<Record<string, string[]>>({});
  const [isSavingRole, setIsSavingRole] = useState(false);
  const [roleToDelete, setRoleToDelete] = useState<Role | null>(null);

  /* --- Matrice de permissions --------------------------------------------- */
  const [matrixRole, setMatrixRole] = useState<Role | null>(null);
  const [checkedPermissions, setCheckedPermissions] = useState<number[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);

  /* --- Permissions --------------------------------------------------------- */
  const [editingPermission, setEditingPermission] = useState<Permission | null>(null);
  const [isPermissionFormOpen, setIsPermissionFormOpen] = useState(false);
  const [permissionForm, setPermissionForm] =
    useState<PermissionForm>(EMPTY_PERMISSION_FORM);
  const [permissionErrors, setPermissionErrors] = useState<Record<string, string[]>>({});
  const [isSavingPermission, setIsSavingPermission] = useState(false);
  const [permissionToDelete, setPermissionToDelete] = useState<Permission | null>(null);

  const roles = rolesRequest.data ?? [];
  const permissions = permissionsRequest.data ?? [];

  const groups = permissions.reduce<Record<string, Permission[]>>((accumulator, permission) => {
    const group = groupOf(permission);
    accumulator[group] = [...(accumulator[group] ?? []), permission];
    return accumulator;
  }, {});

  /* --- Rôles : formulaire -------------------------------------------------- */
  const openRoleCreate = () => {
    setEditingRole(null);
    setRoleForm(EMPTY_ROLE_FORM);
    setRoleErrors({});
    setIsRoleFormOpen(true);
  };

  const openRoleEdit = (role: Role) => {
    setEditingRole(role);
    setRoleForm({
      name: role.name,
      slug: role.slug,
      description: role.description ?? '',
    });
    setRoleErrors({});
    setIsRoleFormOpen(true);
  };

  const handleRoleNameChange = (value: string) =>
    setRoleForm((previous) => ({
      ...previous,
      name: value,
      // Le slug suit le libellé tant qu'il n'a pas été retouché à la main.
      slug:
        editingRole || previous.slug !== slugify(previous.name)
          ? previous.slug
          : slugify(value),
    }));

  const handleSubmitRole = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSavingRole) return;

    setRoleErrors({});
    setIsSavingRole(true);

    const payload = {
      name: roleForm.name.trim(),
      slug: roleForm.slug.trim(),
      description: roleForm.description.trim() || null,
    };

    try {
      if (editingRole) {
        await adminService.updateRole(editingRole.id, payload);
        notify.success('Rôle mis à jour.');
      } else {
        await adminService.createRole(payload);
        notify.success('Rôle créé.', {
          description: 'Attribuez-lui maintenant ses permissions.',
        });
      }

      setIsRoleFormOpen(false);
      await rolesRequest.reload();
    } catch (cause) {
      setRoleErrors(getValidationErrors(cause));
      notify.apiError(cause, "Le rôle n'a pas pu être enregistré.");
    } finally {
      setIsSavingRole(false);
    }
  };

  const handleDeleteRole = async () => {
    if (!roleToDelete) return;

    await adminService.deleteRole(roleToDelete.id);
    notify.success('Rôle supprimé.');

    setRoleToDelete(null);
    await rolesRequest.reload();
  };

  /* --- Matrice ------------------------------------------------------------- */
  const openMatrix = (role: Role) => {
    setCheckedPermissions((role.permissions ?? []).map((permission) => permission.id));
    setMatrixRole(role);
  };

  const togglePermission = (permissionId: number) =>
    setCheckedPermissions((previous) =>
      previous.includes(permissionId)
        ? previous.filter((current) => current !== permissionId)
        : [...previous, permissionId],
    );

  const toggleGroup = (group: string) => {
    const ids = (groups[group] ?? []).map((permission) => permission.id);
    const allChecked = ids.every((id) => checkedPermissions.includes(id));

    setCheckedPermissions((previous) =>
      allChecked
        ? previous.filter((id) => !ids.includes(id))
        : [...new Set([...previous, ...ids])],
    );
  };

  const handleSync = async () => {
    if (!matrixRole || isSyncing) return;

    setIsSyncing(true);

    try {
      await adminService.syncRolePermissions(matrixRole.id, checkedPermissions);
      setMatrixRole(null);
      await rolesRequest.reload();
      notify.success('Permissions enregistrées.');
    } catch (cause) {
      notify.apiError(cause, "Les permissions n'ont pas pu être enregistrées.");
    } finally {
      setIsSyncing(false);
    }
  };

  /* --- Permissions : formulaire -------------------------------------------- */
  const openPermissionCreate = () => {
    setEditingPermission(null);
    setPermissionForm(EMPTY_PERMISSION_FORM);
    setPermissionErrors({});
    setIsPermissionFormOpen(true);
  };

  const openPermissionEdit = (permission: Permission) => {
    setEditingPermission(permission);
    setPermissionForm({ name: permission.name, slug: permission.slug });
    setPermissionErrors({});
    setIsPermissionFormOpen(true);
  };

  const handlePermissionNameChange = (value: string) =>
    setPermissionForm((previous) => ({
      ...previous,
      name: value,
      slug:
        editingPermission || previous.slug !== slugify(previous.name)
          ? previous.slug
          : slugify(value),
    }));

  const handleSubmitPermission = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSavingPermission) return;

    setPermissionErrors({});
    setIsSavingPermission(true);

    const payload = {
      name: permissionForm.name.trim(),
      slug: permissionForm.slug.trim(),
    };

    try {
      if (editingPermission) {
        await adminService.updatePermission(editingPermission.id, payload);
        notify.success('Permission mise à jour.');
      } else {
        await adminService.createPermission(payload);
        notify.success('Permission créée.');
      }

      setIsPermissionFormOpen(false);
      await permissionsRequest.reload();
      await rolesRequest.reload();
    } catch (cause) {
      setPermissionErrors(getValidationErrors(cause));
      notify.apiError(cause, "La permission n'a pas pu être enregistrée.");
    } finally {
      setIsSavingPermission(false);
    }
  };

  const handleDeletePermission = async () => {
    if (!permissionToDelete) return;

    await adminService.deletePermission(permissionToDelete.id);
    notify.success('Permission supprimée.');

    setPermissionToDelete(null);
    await permissionsRequest.reload();
    await rolesRequest.reload();
  };

  const isRoleFormValid =
    roleForm.name.trim() !== '' && roleForm.slug.trim() !== '';
  const isPermissionFormValid =
    permissionForm.name.trim() !== '' && permissionForm.slug.trim() !== '';

  return (
    <div className="space-y-6">
      <PageHeader
        title="Rôles et permissions"
        description="Ce qu'un compte peut faire sur la plateforme, et l'espace auquel il accède."
      />

      <Alert>
        <LockIcon />
        <AlertTitle>Les slugs sont le contrat</AlertTitle>
        <AlertDescription>
          Le code du site s'appuie sur les slugs (`admin`, `vehicle_seller`,
          `manage_payments`…), jamais sur les libellés. Renommer un rôle est sans
          risque ; changer son slug coupe l'accès des comptes concernés.
        </AlertDescription>
      </Alert>

      <Tabs defaultValue="roles">
        <TabsList>
          <TabsTrigger value="roles">Rôles ({roles.length})</TabsTrigger>
          <TabsTrigger value="permissions">
            Permissions ({permissions.length})
          </TabsTrigger>
        </TabsList>

        {/* ---------------------------------------------------------------- */}
        {/* Rôles                                                           */}
        {/* ---------------------------------------------------------------- */}
        <TabsContent value="roles" className="space-y-4 pt-4">
          <div className="flex justify-end">
            <Button onClick={openRoleCreate}>
              <PlusIcon />
              Nouveau rôle
            </Button>
          </div>

          {rolesRequest.isLoading ? (
            <ListSkeleton />
          ) : rolesRequest.error ? (
            <EmptyState
              title="Chargement impossible"
              description={rolesRequest.error}
              icon={ShieldIcon}
              action={
                <Button variant="outline" onClick={() => void rolesRequest.reload()}>
                  Réessayer
                </Button>
              }
            />
          ) : roles.length === 0 ? (
            <EmptyState
              title="Aucun rôle"
              description="Créez au moins un rôle pour pouvoir enrôler des comptes."
              icon={ShieldIcon}
              action={
                <Button onClick={openRoleCreate}>
                  <PlusIcon />
                  Nouveau rôle
                </Button>
              }
            />
          ) : (
            <div className="rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rôle</TableHead>
                    <TableHead>Slug</TableHead>
                    <TableHead>Comptes</TableHead>
                    <TableHead>Permissions</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {roles.map((role) => {
                    const isProtected = role.slug === PROTECTED_ROLE_SLUG;

                    return (
                      <TableRow key={role.id}>
                        <TableCell>
                          <div className="min-w-0">
                            <span className="block truncate font-medium">
                              {ROLE_LABEL[role.slug as RoleSlug] ?? role.name}
                            </span>
                            {role.description ? (
                              <span className="block max-w-md truncate text-xs text-muted-foreground">
                                {role.description}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                            {role.slug}
                          </code>
                        </TableCell>
                        <TableCell>
                          <span className="flex items-center gap-1.5 text-sm tabular-nums">
                            <UsersIcon className="size-3.5 text-muted-foreground" />
                            {role.users_count ?? 0}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {(role.permissions ?? []).length}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => openMatrix(role)}
                            >
                              <KeyRoundIcon />
                              Permissions
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Modifier"
                              onClick={() => openRoleEdit(role)}
                            >
                              <PencilIcon />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={
                                isProtected
                                  ? 'Le rôle administrateur ne peut pas être supprimé'
                                  : 'Supprimer'
                              }
                              disabled={isProtected}
                              onClick={() => setRoleToDelete(role)}
                            >
                              {isProtected ? <LockIcon /> : <Trash2Icon />}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </TabsContent>

        {/* ---------------------------------------------------------------- */}
        {/* Permissions                                                     */}
        {/* ---------------------------------------------------------------- */}
        <TabsContent value="permissions" className="space-y-4 pt-4">
          <div className="flex justify-end">
            <Button onClick={openPermissionCreate}>
              <PlusIcon />
              Nouvelle permission
            </Button>
          </div>

          {permissionsRequest.isLoading ? (
            <ListSkeleton />
          ) : permissionsRequest.error ? (
            <EmptyState
              title="Chargement impossible"
              description={permissionsRequest.error}
              icon={KeyRoundIcon}
              action={
                <Button
                  variant="outline"
                  onClick={() => void permissionsRequest.reload()}
                >
                  Réessayer
                </Button>
              }
            />
          ) : permissions.length === 0 ? (
            <EmptyState
              title="Aucune permission"
              description="Créez les permissions avant de composer vos rôles."
              icon={KeyRoundIcon}
              action={
                <Button onClick={openPermissionCreate}>
                  <PlusIcon />
                  Nouvelle permission
                </Button>
              }
            />
          ) : (
            <div className="space-y-6">
              {Object.entries(groups).map(([group, items]) => (
                <section key={group} className="space-y-2">
                  <h2 className="text-sm font-medium text-muted-foreground">
                    {group}
                  </h2>
                  <div className="rounded-xl border bg-card">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Permission</TableHead>
                          <TableHead>Slug</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {items.map((permission) => (
                          <TableRow key={permission.id}>
                            <TableCell className="font-medium">
                              {permission.name}
                            </TableCell>
                            <TableCell>
                              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                                {permission.slug}
                              </code>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label="Modifier"
                                  onClick={() => openPermissionEdit(permission)}
                                >
                                  <PencilIcon />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label="Supprimer"
                                  onClick={() => setPermissionToDelete(permission)}
                                >
                                  <Trash2Icon />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </section>
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* ------------------------------------------------------------------ */}
      {/* Formulaire rôle                                                   */}
      {/* ------------------------------------------------------------------ */}
      <Dialog open={isRoleFormOpen} onOpenChange={setIsRoleFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <form noValidate onSubmit={(event) => void handleSubmitRole(event)}>
            <DialogHeader>
              <DialogTitle>
                {editingRole ? 'Modifier le rôle' : 'Nouveau rôle'}
              </DialogTitle>
              <DialogDescription>
                Le slug identifie le rôle dans le code : évitez de le changer une
                fois des comptes rattachés.
              </DialogDescription>
            </DialogHeader>

            <div className="py-4">
              <FieldGroup>
                <FormField label="Libellé" required error={roleErrors.name}>
                  {(control) => (
                    <Input
                      {...control}
                      value={roleForm.name}
                      onChange={(event) => handleRoleNameChange(event.target.value)}
                      placeholder="Vendeur de véhicules"
                      disabled={isSavingRole}
                    />
                  )}
                </FormField>

                <FormField
                  label="Slug"
                  required
                  error={roleErrors.slug}
                  description="Minuscules, chiffres et tirets bas uniquement."
                >
                  {(control) => (
                    <Input
                      {...control}
                      value={roleForm.slug}
                      onChange={(event) =>
                        setRoleForm((previous) => ({
                          ...previous,
                          slug: event.target.value,
                        }))
                      }
                      placeholder="vehicle_seller"
                      className="font-mono"
                      disabled={isSavingRole}
                    />
                  )}
                </FormField>

                <FormField label="Description" error={roleErrors.description}>
                  {(control) => (
                    <Textarea
                      {...control}
                      value={roleForm.description}
                      onChange={(event) =>
                        setRoleForm((previous) => ({
                          ...previous,
                          description: event.target.value,
                        }))
                      }
                      rows={3}
                      disabled={isSavingRole}
                    />
                  )}
                </FormField>
              </FieldGroup>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" render={<DialogClose />}>
                Annuler
              </Button>
              <Button type="submit" disabled={!isRoleFormValid || isSavingRole}>
                {isSavingRole ? <Spinner /> : null}
                {editingRole ? 'Enregistrer' : 'Créer'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------------ */}
      {/* Matrice de permissions                                            */}
      {/* ------------------------------------------------------------------ */}
      <Dialog
        open={matrixRole !== null}
        onOpenChange={(open) => {
          if (!open) setMatrixRole(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Permissions du rôle</DialogTitle>
            <DialogDescription>
              {matrixRole
                ? `${ROLE_LABEL[matrixRole.slug as RoleSlug] ?? matrixRole.name} — ${checkedPermissions.length} permission(s) sélectionnée(s).`
                : null}
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-[60vh] space-y-5 overflow-y-auto py-4">
            {permissionsRequest.isLoading ? (
              <Skeleton className="h-64" />
            ) : (
              Object.entries(groups).map(([group, items], index) => (
                <section key={group} className="space-y-2">
                  {index > 0 ? <Separator className="mb-4" /> : null}

                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-medium">{group}</h3>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={isSyncing}
                      onClick={() => toggleGroup(group)}
                    >
                      Tout cocher / décocher
                    </Button>
                  </div>

                  <div className="grid gap-1 sm:grid-cols-2">
                    {items.map((permission) => (
                      <label
                        key={permission.id}
                        htmlFor={`permission-${permission.id}`}
                        className="flex cursor-pointer items-start gap-3 rounded-md p-2 hover:bg-muted/60"
                      >
                        <Checkbox
                          id={`permission-${permission.id}`}
                          checked={checkedPermissions.includes(permission.id)}
                          onCheckedChange={() => togglePermission(permission.id)}
                          disabled={isSyncing}
                          className="mt-0.5"
                        />
                        <span className="min-w-0">
                          <span className="block text-sm">{permission.name}</span>
                          <span className="block truncate font-mono text-xs text-muted-foreground">
                            {permission.slug}
                          </span>
                        </span>
                      </label>
                    ))}
                  </div>
                </section>
              ))
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" render={<DialogClose />}>
              Annuler
            </Button>
            <Button disabled={isSyncing} onClick={() => void handleSync()}>
              {isSyncing ? <Spinner /> : null}
              Enregistrer les permissions
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------------ */}
      {/* Formulaire permission                                             */}
      {/* ------------------------------------------------------------------ */}
      <Dialog open={isPermissionFormOpen} onOpenChange={setIsPermissionFormOpen}>
        <DialogContent className="sm:max-w-md">
          <form noValidate onSubmit={(event) => void handleSubmitPermission(event)}>
            <DialogHeader>
              <DialogTitle>
                {editingPermission ? 'Modifier la permission' : 'Nouvelle permission'}
              </DialogTitle>
              <DialogDescription>
                Le premier mot du slug détermine son regroupement à l'écran
                (`manage_`, `publish_`, `view_`…).
              </DialogDescription>
            </DialogHeader>

            <div className="py-4">
              <FieldGroup>
                <FormField label="Libellé" required error={permissionErrors.name}>
                  {(control) => (
                    <Input
                      {...control}
                      value={permissionForm.name}
                      onChange={(event) =>
                        handlePermissionNameChange(event.target.value)
                      }
                      placeholder="Gérer les paiements"
                      disabled={isSavingPermission}
                    />
                  )}
                </FormField>

                <FormField label="Slug" required error={permissionErrors.slug}>
                  {(control) => (
                    <Input
                      {...control}
                      value={permissionForm.slug}
                      onChange={(event) =>
                        setPermissionForm((previous) => ({
                          ...previous,
                          slug: event.target.value,
                        }))
                      }
                      placeholder="manage_payments"
                      className="font-mono"
                      disabled={isSavingPermission}
                    />
                  )}
                </FormField>
              </FieldGroup>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" render={<DialogClose />}>
                Annuler
              </Button>
              <Button
                type="submit"
                disabled={!isPermissionFormValid || isSavingPermission}
              >
                {isSavingPermission ? <Spinner /> : null}
                {editingPermission ? 'Enregistrer' : 'Créer'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------------ */}
      {/* Suppressions                                                      */}
      {/* ------------------------------------------------------------------ */}
      <ConfirmDialog
        open={roleToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setRoleToDelete(null);
        }}
        title="Supprimer ce rôle ?"
        description={
          roleToDelete
            ? `« ${roleToDelete.name} » sera supprimé. Les ${roleToDelete.users_count ?? 0} compte(s) qui le portent perdront l'accès à leur espace.`
            : undefined
        }
        confirmLabel="Supprimer"
        destructive
        icon={Trash2Icon}
        onConfirm={handleDeleteRole}
      />

      <ConfirmDialog
        open={permissionToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPermissionToDelete(null);
        }}
        title="Supprimer cette permission ?"
        description={
          permissionToDelete
            ? `« ${permissionToDelete.name} » sera retirée de tous les rôles qui la portent.`
            : undefined
        }
        confirmLabel="Supprimer"
        destructive
        icon={Trash2Icon}
        onConfirm={handleDeletePermission}
      />
    </div>
  );
}

export default RolesPage;
