/**
 * Comptes utilisateurs.
 *
 * Trois familles cohabitent : les clients (qui paient une fois l'accès à vie aux
 * coordonnées), les fournisseurs (qui paient à la publication) et les
 * administrateurs. Le rôle décide de l'espace de connexion et du tarif appliqué.
 *
 * ⚠️ `GET /v1/admin/users` filtre `role` par **slug** (`client`,
 * `vehicle_seller`…), et non par identifiant.
 * ⚠️ Les rôles arrivent tantôt hydratés (`Role[]`), tantôt en simples slugs :
 * `roleLabels()` absorbe les deux formes.
 */

import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BadgeCheckIcon,
  EyeIcon,
  PlusIcon,
  SearchIcon,
  ShieldCheckIcon,
  Trash2Icon,
  UsersIcon,
  XIcon,
} from 'lucide-react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataPagination } from '@/components/shared/data-pagination';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAsync } from '@/hooks/use-async';
import { DEFAULT_PER_PAGE, ROLE_LABEL } from '@/lib/constants';
import { formatDate, formatNumber, fullName, initials } from '@/lib/format';
import { notify } from '@/lib/notify';
import { storageUrl } from '@/lib/api-client';
import { adminService } from '@/services/admin.service';
import { paths } from '@/routes/paths';
import type { AdminUser, RoleSlug } from '@/types/models';
import type { SelectOption } from '@/types/ui';

const ROLE_OPTIONS: SelectOption<string>[] = (
  Object.keys(ROLE_LABEL) as RoleSlug[]
).map((value) => ({ value, label: ROLE_LABEL[value] }));

const ACTIVE_OPTIONS: SelectOption<string>[] = [
  { value: '1', label: 'Comptes actifs' },
  { value: '0', label: 'Comptes désactivés' },
];

/**
 * Libellés des rôles d'un compte, que le backend les renvoie hydratés ou sous
 * forme de slugs.
 */
function roleLabels(user: AdminUser): string[] {
  const roles = user.roles ?? [];

  return roles.map((role) => {
    const slug = typeof role === 'string' ? role : role.slug;
    return ROLE_LABEL[slug as RoleSlug] ?? (typeof role === 'string' ? role : role.name);
  });
}

function TableSkeleton() {
  return (
    <div className="space-y-2 rounded-xl border bg-card p-4">
      {Array.from({ length: 8 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 py-2">
          <Skeleton className="size-9 rounded-full" />
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-5 w-28 rounded-full" />
          <Skeleton className="ml-auto h-4 w-24" />
          <Skeleton className="h-8 w-20" />
        </div>
      ))}
    </div>
  );
}

export function UsersPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);

  const roleParam = searchParams.get('role');
  const role = ROLE_OPTIONS.some((option) => option.value === roleParam)
    ? roleParam
    : null;

  const activeParam = searchParams.get('is_active');
  const activeFilter = activeParam === '1' || activeParam === '0' ? activeParam : null;

  const search = searchParams.get('search') ?? '';
  const [searchDraft, setSearchDraft] = useState(search);

  const request = useAsync(
    () =>
      adminService.users({
        page,
        per_page: DEFAULT_PER_PAGE,
        ...(role ? { role } : {}),
        ...(activeFilter !== null ? { is_active: activeFilter === '1' } : {}),
        ...(search ? { search } : {}),
      }),
    [page, role, activeFilter, search],
  );

  const [toDelete, setToDelete] = useState<AdminUser | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const updateParams = (changes: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams);

    for (const [key, value] of Object.entries(changes)) {
      if (value === null || value === '') params.delete(key);
      else params.set(key, value);
    }

    if (!('page' in changes)) params.delete('page');
    setSearchParams(params, { replace: true });
  };

  const goToPage = (next: number) =>
    updateParams({ page: next <= 1 ? null : String(next) });

  const resetFilters = () => {
    setSearchDraft('');
    updateParams({ role: null, is_active: null, search: null });
  };

  const handleToggle = async (user: AdminUser) => {
    setTogglingId(user.id);

    try {
      await adminService.toggleUserActive(user.id);
      await request.reload();
    } catch (cause) {
      notify.apiError(cause, "L'état du compte n'a pas pu être modifié.");
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;

    await adminService.deleteUser(toDelete.id);
    notify.success('Compte supprimé.');

    setToDelete(null);
    await request.reload();
  };

  const users = request.data?.data ?? [];
  const hasFilters = role !== null || activeFilter !== null || search !== '';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          request.data ? (
            <Badge variant="secondary">
              {formatNumber(request.data.total)} compte(s)
            </Badge>
          ) : null
        }
        title="Utilisateurs"
        description="Clients, fournisseurs et administrateurs. Le rôle détermine l'espace de connexion et la facturation."
        actions={
          <Button render={<Link to={paths.adminUserNew} />}>
            <PlusIcon />
            Nouveau compte
          </Button>
        }
      />

      {/* ------------------------------------------------------------------ */}
      {/* Filtres                                                           */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
        <form
          className="flex flex-1 items-center gap-2 sm:max-w-xs"
          onSubmit={(event) => {
            event.preventDefault();
            updateParams({ search: searchDraft.trim() || null });
          }}
        >
          <Input
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder="Nom, e-mail ou téléphone"
            aria-label="Rechercher un compte"
          />
          <Button type="submit" variant="outline" size="icon" aria-label="Rechercher">
            <SearchIcon />
          </Button>
        </form>

        <div className="w-52">
          <SearchableSelect<string>
            options={ROLE_OPTIONS}
            value={role}
            onValueChange={(next) => updateParams({ role: next })}
            placeholder="Tous les rôles"
            emptyMessage="Aucun rôle."
            clearable
            aria-label="Filtrer par rôle"
          />
        </div>

        <div className="w-48">
          <SearchableSelect<string>
            options={ACTIVE_OPTIONS}
            value={activeFilter}
            onValueChange={(next) => updateParams({ is_active: next })}
            placeholder="Tous les états"
            emptyMessage="Aucun état."
            clearable
            aria-label="Filtrer par état du compte"
          />
        </div>

        {hasFilters ? (
          <Button variant="ghost" size="sm" onClick={resetFilters}>
            <XIcon />
            Réinitialiser
          </Button>
        ) : null}
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Liste                                                             */}
      {/* ------------------------------------------------------------------ */}
      {request.isLoading ? (
        <TableSkeleton />
      ) : request.error ? (
        <EmptyState
          title="Chargement impossible"
          description={request.error}
          icon={UsersIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      ) : users.length === 0 ? (
        <EmptyState
          title="Aucun compte"
          description={
            hasFilters
              ? 'Aucun compte ne correspond à ces critères.'
              : 'Aucun compte enregistré pour le moment.'
          }
          icon={UsersIcon}
          action={
            hasFilters ? (
              <Button variant="outline" onClick={resetFilters}>
                Réinitialiser les filtres
              </Button>
            ) : (
              <Button render={<Link to={paths.adminUserNew} />}>
                <PlusIcon />
                Nouveau compte
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Compte</TableHead>
                  <TableHead>Rôles</TableHead>
                  <TableHead>Accès &amp; identité</TableHead>
                  <TableHead>Inscription</TableHead>
                  <TableHead>Actif</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((user) => (
                  <TableRow key={user.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Avatar className="size-9">
                          {user.avatar ? (
                            <AvatarImage
                              src={storageUrl(user.avatar) ?? undefined}
                              alt=""
                            />
                          ) : null}
                          <AvatarFallback>{initials(user)}</AvatarFallback>
                        </Avatar>
                        <div className="min-w-0">
                          <span className="block truncate font-medium">
                            {fullName(user)}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {user.email}
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {roleLabels(user).length === 0 ? (
                          <span className="text-xs text-muted-foreground">
                            Aucun rôle
                          </span>
                        ) : (
                          roleLabels(user).map((label) => (
                            <Badge
                              key={label}
                              variant="outline"
                              className="text-[0.7rem]"
                            >
                              {label}
                            </Badge>
                          ))
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        {user.has_lifetime_access ? (
                          <span className="flex items-center gap-1.5 text-xs text-success">
                            <BadgeCheckIcon className="size-3.5" />
                            Accès à vie
                          </span>
                        ) : null}
                        {user.is_identity_verified ? (
                          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <ShieldCheckIcon className="size-3.5" />
                            Identité vérifiée
                          </span>
                        ) : null}
                        {!user.has_lifetime_access && !user.is_identity_verified ? (
                          <span className="text-xs text-muted-foreground">—</span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {formatDate(user.created_at)}
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={user.is_active !== false}
                        onCheckedChange={() => void handleToggle(user)}
                        disabled={togglingId === user.id}
                        aria-label={
                          user.is_active === false
                            ? 'Activer le compte'
                            : 'Désactiver le compte'
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Voir la fiche"
                          render={<Link to={paths.adminUser(user.id)} />}
                          nativeButton={false}
                        >
                          <EyeIcon />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Supprimer"
                          onClick={() => setToDelete(user)}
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

          {request.data ? (
            <DataPagination
              currentPage={request.data.current_page}
              lastPage={request.data.last_page}
              total={request.data.total}
              from={request.data.from}
              to={request.data.to}
              onPageChange={goToPage}
              disabled={request.isRefreshing}
              itemLabel="comptes"
            />
          ) : null}
        </div>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => {
          if (!open) setToDelete(null);
        }}
        title="Supprimer ce compte ?"
        description={
          toDelete
            ? `Le compte de ${fullName(toDelete)} (${toDelete.email}) sera supprimé. Préférez la désactivation pour conserver l'historique des paiements.`
            : undefined
        }
        confirmLabel="Supprimer"
        destructive
        icon={Trash2Icon}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export default UsersPage;
