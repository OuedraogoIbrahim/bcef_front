/**
 * Toutes les annonces, tous statuts confondus.
 *
 * Vue de contrôle plutôt que file de travail : la modération a sa propre page
 * (`/admin/moderation`). Ici l'agent retrouve une annonce précise — par statut,
 * par catégorie, ou pour un compte donné via `?user_id=` — et agit sur son cycle
 * de vie : archivage (retrait de la diffusion, réversible côté données) ou
 * suppression définitive.
 *
 * ⚠️ `GET /v1/admin/listings` n'expose **pas** de recherche plein texte : les
 * filtres disponibles sont `status`, `category_id`, `user_id` et `with_deleted`.
 * Un champ de recherche serait donc décoratif et n'est pas affiché.
 */

import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArchiveIcon,
  EyeIcon,
  ImageOffIcon,
  PackageSearchIcon,
  PencilIcon,
  PlusIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataPagination } from '@/components/shared/data-pagination';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { storageUrl } from '@/lib/api-client';
import {
  CATEGORY_TYPE_LABEL,
  LISTING_STATUS_META,
  LISTING_STATUS_ORDER,
} from '@/lib/constants';
import {
  formatDate,
  formatPriceWithPeriod,
  fullName,
  truncate,
} from '@/lib/format';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import { paths } from '@/routes/paths';
import type { Listing, ListingStatus } from '@/types/models';
import type { SelectOption } from '@/types/ui';

const PER_PAGE = 15;

const STATUS_OPTIONS: SelectOption<ListingStatus>[] = LISTING_STATUS_ORDER.map(
  (status) => ({
    value: status,
    label: LISTING_STATUS_META[status].label,
    description: LISTING_STATUS_META[status].description,
  }),
);

function Thumbnail({ listing }: { listing: Listing }) {
  const primary =
    listing.images?.find((image) => image.is_primary) ?? listing.images?.[0];
  const source = storageUrl(primary?.image_path);

  if (!source) {
    return (
      <div className="flex size-11 shrink-0 items-center justify-center rounded-md border border-dashed bg-muted/40 text-muted-foreground">
        <ImageOffIcon className="size-3.5" />
      </div>
    );
  }

  return (
    <img
      src={source}
      alt=""
      loading="lazy"
      className="size-11 shrink-0 rounded-md border object-cover"
    />
  );
}

function TableSkeleton() {
  return (
    <div className="space-y-2 rounded-xl border bg-card p-4">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 py-2">
          <Skeleton className="size-11 rounded-md" />
          <div className="flex-1 space-y-1.5">
            <Skeleton className="h-4 w-64" />
            <Skeleton className="h-3 w-40" />
          </div>
          <Skeleton className="h-5 w-24 rounded-full" />
          <Skeleton className="h-4 w-24" />
        </div>
      ))}
    </div>
  );
}

export function ListingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);

  const statusParam = searchParams.get('status');
  const status = STATUS_OPTIONS.some((option) => option.value === statusParam)
    ? (statusParam as ListingStatus)
    : null;

  const categoryParam = Number(searchParams.get('category_id'));
  const categoryId = Number.isFinite(categoryParam) && categoryParam > 0
    ? categoryParam
    : null;

  const rentalPartnerParam = Number(searchParams.get('rental_partner_id'));
  const rentalPartnerId =
    Number.isFinite(rentalPartnerParam) && rentalPartnerParam > 0
      ? rentalPartnerParam
      : null;

  const userParam = Number(searchParams.get('user_id'));
  const userId = Number.isFinite(userParam) && userParam > 0 ? userParam : null;

  const withDeleted = searchParams.get('with_deleted') === '1';

  const categoriesRequest = useAsync(() => adminService.categories(), []);
  const partnersRequest = useAsync(() => adminService.rentalPartners(), []);

  const request = useAsync(
    () =>
      adminService.listings({
        page,
        per_page: PER_PAGE,
        status: status ?? undefined,
        category_id: categoryId ?? undefined,
        rental_partner_id: rentalPartnerId ?? undefined,
        user_id: userId ?? undefined,
        with_deleted: withDeleted || undefined,
      }),
    [page, status, categoryId, rentalPartnerId, userId, withDeleted],
  );

  const [toArchive, setToArchive] = useState<Listing | null>(null);
  const [toDelete, setToDelete] = useState<Listing | null>(null);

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

  const categoryOptions: SelectOption<number>[] = (
    categoriesRequest.data ?? []
  ).map((category) => ({
    value: category.id,
    label: category.name,
  }));

  const partnerOptions: SelectOption<number>[] = (
    partnersRequest.data ?? []
  ).map((partner) => ({
    value: partner.id,
    label: partner.name,
  }));

  const handleArchive = async () => {
    if (!toArchive) return;

    await adminService.archiveListing(toArchive.id);
    notify.success('Annonce archivée.', {
      description: "Elle n'apparaît plus dans le catalogue public.",
    });

    setToArchive(null);
    await request.reload();
  };

  const handleDelete = async () => {
    if (!toDelete) return;

    await adminService.deleteListing(toDelete.id);
    notify.success('Annonce supprimée.');

    setToDelete(null);
    await request.reload();
  };

  const listings = request.data?.data ?? [];
  const hasFilters =
    status !== null ||
    categoryId !== null ||
    rentalPartnerId !== null ||
    userId !== null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Toutes les annonces"
        description="Le catalogue complet, y compris les brouillons et les annonces retirées."
        actions={
          <Button render={<Link to={paths.adminListingNew} />}>
            <PlusIcon />
            Nouvelle annonce
          </Button>
        }
      />

      {/* ------------------------------------------------------------------ */}
      {/* Filtres                                                           */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
        <div className="w-52">
          <SearchableSelect<ListingStatus>
            options={STATUS_OPTIONS}
            value={status}
            onValueChange={(next) => updateParams({ status: next })}
            placeholder="Tous les statuts"
            emptyMessage="Aucun statut."
            clearable
            aria-label="Filtrer par statut"
          />
        </div>

        <div className="w-56">
          <SearchableSelect<number>
            options={categoryOptions}
            value={categoryId}
            onValueChange={(next) =>
              updateParams({ category_id: next === null ? null : String(next) })
            }
            placeholder="Toutes les catégories"
            emptyMessage="Aucune catégorie."
            disabled={categoriesRequest.isLoading}
            clearable
            aria-label="Filtrer par catégorie"
          />
        </div>

        <div className="w-56">
          <SearchableSelect<number>
            options={partnerOptions}
            value={rentalPartnerId}
            onValueChange={(next) =>
              updateParams({
                rental_partner_id: next === null ? null : String(next),
              })
            }
            placeholder="Tous les partenaires"
            emptyMessage="Aucun partenaire."
            disabled={partnersRequest.isLoading}
            clearable
            aria-label="Filtrer par partenaire"
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Switch
            checked={withDeleted}
            onCheckedChange={(checked) =>
              updateParams({ with_deleted: checked ? '1' : null })
            }
          />
          Inclure les annonces supprimées
        </label>

        {userId !== null ? (
          <Badge variant="secondary" className="gap-1.5">
            Compte #{userId}
            <button
              type="button"
              onClick={() => updateParams({ user_id: null })}
              aria-label="Retirer le filtre de compte"
              className="text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3" />
            </button>
          </Badge>
        ) : null}

        {hasFilters ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              updateParams({
                status: null,
                category_id: null,
                rental_partner_id: null,
                user_id: null,
              })
            }
          >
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
          icon={PackageSearchIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      ) : listings.length === 0 ? (
        <EmptyState
          title="Aucune annonce"
          description={
            hasFilters
              ? 'Aucune annonce ne correspond à ces filtres.'
              : "Le catalogue est vide : créez une offre de location ou attendez les dépôts des fournisseurs."
          }
          icon={PackageSearchIcon}
          action={
            hasFilters ? (
              <Button
                variant="outline"
                onClick={() =>
                  updateParams({ status: null, category_id: null, user_id: null })
                }
              >
                Réinitialiser les filtres
              </Button>
            ) : (
              <Button render={<Link to={paths.adminListingNew} />}>
                <PlusIcon />
                Nouvelle annonce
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
                  <TableHead>Annonce</TableHead>
                  <TableHead>Catégorie</TableHead>
                  <TableHead>Fournisseur</TableHead>
                  <TableHead>Prix</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead>Créée le</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {listings.map((listing) => (
                  <TableRow key={listing.id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <Thumbnail listing={listing} />
                        <div className="min-w-0">
                          <Link
                            to={paths.adminListing(listing.id)}
                            className="font-medium hover:underline"
                          >
                            {truncate(listing.title, 60)}
                          </Link>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      {listing.category ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium">
                            {listing.category.name}
                          </span>
                          <span className="text-[0.7rem] text-muted-foreground">
                            {CATEGORY_TYPE_LABEL[listing.category.type]}
                          </span>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {listing.user ? (
                        <Link
                          to={paths.adminUser(listing.user.id)}
                          className="hover:underline"
                        >
                          {listing.user.company?.company_name ??
                            fullName(listing.user)}
                        </Link>
                      ) : listing.rental_partner ? (
                        <div className="flex flex-col gap-0.5">
                          <span className="font-medium text-foreground">
                            {listing.rental_partner.name}
                          </span>
                          <span className="text-[0.7rem] text-muted-foreground">
                            Partenaire locateur
                          </span>
                        </div>
                      ) : (
                        'BCEF'
                      )}
                    </TableCell>
                    <TableCell className="tabular-nums">
                      {formatPriceWithPeriod(listing.price, listing.price_period)}
                    </TableCell>
                    <TableCell>
                      <StatusBadge kind="listing" status={listing.status} withDot />
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDate(listing.created_at)}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Consulter"
                          render={<Link to={paths.adminListing(listing.id)} />}
                        >
                          <EyeIcon />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Modifier"
                          render={<Link to={paths.adminListingEdit(listing.id)} />}
                        >
                          <PencilIcon />
                        </Button>
                        {listing.status === 'archived' ? null : (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Archiver"
                            onClick={() => setToArchive(listing)}
                          >
                            <ArchiveIcon />
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Supprimer"
                          onClick={() => setToDelete(listing)}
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
              itemLabel="annonces"
            />
          ) : null}
        </div>
      )}

      <ConfirmDialog
        open={toArchive !== null}
        onOpenChange={(open) => {
          if (!open) setToArchive(null);
        }}
        title="Archiver cette annonce ?"
        description={
          toArchive
            ? `« ${toArchive.title} » sera retirée du catalogue public. Les frais déjà réglés ne sont pas remboursés automatiquement.`
            : undefined
        }
        confirmLabel="Archiver"
        icon={ArchiveIcon}
        onConfirm={handleArchive}
      />

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => {
          if (!open) setToDelete(null);
        }}
        title="Supprimer cette annonce ?"
        description={
          toDelete
            ? `« ${toDelete.title} » et ses photos seront supprimées. Préférez l'archivage pour conserver l'historique.`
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

export default ListingsPage;
