/**
 * Fiche d'une annonce côté administration.
 *
 * Vue de décision : tout ce dont un agent a besoin pour trancher (contenu,
 * photos, fournisseur, historique de statut) et l'ensemble des actions du cycle
 * de vie au même endroit — valider, rejeter, archiver, supprimer, corriger.
 *
 * ⚠️ La validation est un `PATCH .../approve` : elle bascule l'annonce en
 * `awaiting_payment` et renvoie le montant des frais dus, affiché aussitôt.
 * ⚠️ Le motif de rejet exige 10 caractères minimum.
 * ⚠️ Les photos se gèrent une par une côté suppression
 * (`DELETE .../images/{imageId}`) et par lot côté ajout (multipart).
 */

import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArchiveIcon,
  ArrowLeftIcon,
  BuildingIcon,
  CheckIcon,
  ImagePlusIcon,
  MailIcon,
  PackageSearchIcon,
  PencilIcon,
  PhoneIcon,
  Trash2Icon,
  UserIcon,
  XIcon,
} from 'lucide-react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { ImageUploader } from '@/components/shared/image-uploader';
import { ListingGallery } from '@/components/shared/listing-gallery';
import { PageHeader } from '@/components/shared/page-header';
import { PriceTag } from '@/components/shared/price-tag';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useAsync } from '@/hooks/use-async';
import { storageUrl } from '@/lib/api-client';
import {
  CATEGORY_TYPE_LABEL,
  OWNER_TYPE_LABEL,
  PRICE_PERIOD_LABEL,
} from '@/lib/constants';
import {
  formatDateTime,
  formatPhone,
  formatPrice,
  fullName,
  mailtoHref,
  telHref,
} from '@/lib/format';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import { paths } from '@/routes/paths';
import type { ListingImage } from '@/types/models';

const MIN_REASON_LENGTH = 10;

function DetailSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-9 w-72" />
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <Skeleton className="aspect-[4/3] w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-48 w-full rounded-xl" />
          <Skeleton className="h-32 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const request = useAsync(
    () => (id ? adminService.listing(id) : Promise.reject(new Error('Annonce inconnue'))),
    [id],
  );

  const listing = request.data;

  const [confirming, setConfirming] = useState<
    'approve' | 'reject' | 'archive' | 'delete' | null
  >(null);
  const [reason, setReason] = useState('');
  const [imageToDelete, setImageToDelete] = useState<ListingImage | null>(null);

  const [files, setFiles] = useState<File[]>([]);
  const [primaryIndex, setPrimaryIndex] = useState(0);
  const [isUploading, setIsUploading] = useState(false);

  const closeConfirm = () => {
    setConfirming(null);
    setReason('');
  };

  const handleApprove = async () => {
    if (!listing) return;

    const response = await adminService.approveListing(listing.id);
    const fee = response.data?.publication_fee;

    notify.success('Annonce validée.', {
      description: fee
        ? `Frais de publication dus : ${formatPrice(fee)}.`
        : 'Le fournisseur peut régler ses frais de publication.',
    });

    closeConfirm();
    await request.reload();
  };

  const handleReject = async () => {
    if (!listing) return;

    await adminService.rejectListing(listing.id, reason.trim());
    notify.success('Annonce rejetée.');

    closeConfirm();
    await request.reload();
  };

  const handleArchive = async () => {
    if (!listing) return;

    await adminService.archiveListing(listing.id);
    notify.success('Annonce archivée.');

    closeConfirm();
    await request.reload();
  };

  const handleDelete = async () => {
    if (!listing) return;

    await adminService.deleteListing(listing.id);
    notify.success('Annonce supprimée.');

    closeConfirm();
    void navigate(paths.adminListings);
  };

  const handleDeleteImage = async () => {
    if (!listing || !imageToDelete) return;

    await adminService.deleteListingImage(listing.id, imageToDelete.id);
    notify.success('Photo supprimée.');

    setImageToDelete(null);
    await request.reload();
  };

  const handleUpload = async () => {
    if (!listing || files.length === 0) return;

    setIsUploading(true);

    try {
      await adminService.uploadListingImages(listing.id, files, primaryIndex);
      setFiles([]);
      setPrimaryIndex(0);
      notify.success('Photos ajoutées.');
      await request.reload();
    } catch (cause) {
      notify.apiError(cause, "Les photos n'ont pas pu être envoyées.");
    } finally {
      setIsUploading(false);
    }
  };

  if (request.isLoading) return <DetailSkeleton />;

  if (request.error || !listing) {
    return (
      <div className="space-y-6">
        <PageHeader title="Annonce" />
        <EmptyState
          title="Annonce introuvable"
          description={request.error ?? "Cette annonce n'existe plus."}
          icon={PackageSearchIcon}
          action={
            <Button variant="outline" render={<Link to={paths.adminListings} />}>
              <ArrowLeftIcon />
              Retour aux annonces
            </Button>
          }
        />
      </div>
    );
  }

  const owner = listing.user;
  const company = owner?.company;
  const images = listing.images ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          <Button
            variant="ghost"
            size="sm"
            render={<Link to={paths.adminListings} />}
          >
            <ArrowLeftIcon />
            Annonces
          </Button>
        }
        title={listing.title}
        description={
          listing.category
            ? `${listing.category.name} · ${CATEGORY_TYPE_LABEL[listing.category.type]}`
            : undefined
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              render={<Link to={paths.adminListingEdit(listing.id)} />}
            >
              <PencilIcon />
              Modifier
            </Button>
            {listing.status === 'pending_validation' ? (
              <>
                <Button onClick={() => setConfirming('approve')}>
                  <CheckIcon />
                  Valider
                </Button>
                <Button variant="outline" onClick={() => setConfirming('reject')}>
                  <XIcon />
                  Rejeter
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      {listing.status === 'rejected' && listing.rejection_reason ? (
        <Alert variant="destructive">
          <XIcon />
          <AlertTitle>Annonce rejetée</AlertTitle>
          <AlertDescription>{listing.rejection_reason}</AlertDescription>
        </Alert>
      ) : null}

      {listing.status === 'awaiting_payment' ? (
        <Alert>
          <CheckIcon />
          <AlertTitle>Validée, en attente de règlement</AlertTitle>
          <AlertDescription>
            {listing.publication_fee
              ? `Le fournisseur doit régler ${formatPrice(listing.publication_fee)} pour être diffusé.`
              : 'Le fournisseur doit régler ses frais de publication pour être diffusé.'}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-6">
          <ListingGallery images={listing.images} alt={listing.title} />

          {/* -------------------------------------------------------------- */}
          {/* Description et détails                                        */}
          {/* -------------------------------------------------------------- */}
          <section className="space-y-4 rounded-xl border bg-card p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-heading text-base font-semibold">Description</h2>
              <PriceTag
                value={listing.price}
                period={listing.price_period}
                size="lg"
              />
            </div>

            <Separator />

            <div
              className="prose-listing text-sm leading-relaxed text-muted-foreground"
              dangerouslySetInnerHTML={{ __html: listing.description }}
            />

            {listing.origin || listing.destination || listing.cargo_type ? (
              <>
                <Separator />
                <dl className="grid gap-4 sm:grid-cols-3">
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Origine</dt>
                    <dd className="text-sm font-medium">{listing.origin ?? '—'}</dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Destination</dt>
                    <dd className="text-sm font-medium">
                      {listing.destination ?? '—'}
                    </dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Marchandise</dt>
                    <dd className="text-sm font-medium">
                      {listing.cargo_type ?? '—'}
                    </dd>
                  </div>
                </dl>
              </>
            ) : null}

            {listing.attributes && Object.keys(listing.attributes).length > 0 ? (
              <>
                <Separator />
                <dl className="grid gap-3 sm:grid-cols-2">
                  {Object.entries(listing.attributes).map(([key, value]) => (
                    <div key={key} className="space-y-0.5">
                      <dt className="text-xs text-muted-foreground">{key}</dt>
                      <dd className="text-sm font-medium">{String(value ?? '—')}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : null}
          </section>

          {/* -------------------------------------------------------------- */}
          {/* Gestion des photos                                            */}
          {/* -------------------------------------------------------------- */}
          <section className="space-y-5 rounded-xl border bg-card p-6">
            <div className="space-y-1">
              <h2 className="font-heading text-base font-semibold">
                Photos ({images.length})
              </h2>
              <p className="text-xs text-muted-foreground">
                La photo principale sert de vignette dans le catalogue.
              </p>
            </div>

            <Separator />

            {images.length > 0 ? (
              <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">
                {images.map((image) => (
                  <li key={image.id} className="group relative">
                    <img
                      src={storageUrl(image.image_path) ?? undefined}
                      alt=""
                      loading="lazy"
                      className="aspect-square w-full rounded-lg border object-cover"
                    />
                    {image.is_primary ? (
                      <Badge className="absolute top-1.5 left-1.5 text-[0.65rem]">
                        Principale
                      </Badge>
                    ) : null}
                    <Button
                      variant="outline"
                      size="icon"
                      aria-label="Supprimer la photo"
                      className="absolute right-1.5 bottom-1.5 size-7 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
                      onClick={() => setImageToDelete(image)}
                    >
                      <Trash2Icon />
                    </Button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed bg-muted/30 p-4 text-xs text-muted-foreground">
                Aucune photo. Une annonce sans visuel se vend mal : ajoutez-en
                avant diffusion.
              </p>
            )}

            <ImageUploader
              files={files}
              onFilesChange={setFiles}
              primaryIndex={primaryIndex}
              onPrimaryIndexChange={setPrimaryIndex}
              disabled={isUploading}
            />

            <Button
              disabled={files.length === 0 || isUploading}
              onClick={() => void handleUpload()}
            >
              {isUploading ? <Spinner /> : <ImagePlusIcon />}
              Ajouter {files.length > 0 ? `${files.length} photo(s)` : 'des photos'}
            </Button>
          </section>
        </div>

        {/* ---------------------------------------------------------------- */}
        {/* Colonne latérale                                                */}
        {/* ---------------------------------------------------------------- */}
        <aside className="space-y-4">
          <div className="space-y-3 rounded-xl border bg-card p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-heading text-sm font-semibold">Statut</h2>
              <StatusBadge kind="listing" status={listing.status} withDot />
            </div>

            <Separator />

            <dl className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Tarif</dt>
                <dd className="font-medium">
                  {PRICE_PERIOD_LABEL[listing.price_period]}
                </dd>
              </div>
              {listing.publication_fee ? (
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-xs text-muted-foreground">
                    Frais de publication
                  </dt>
                  <dd className="font-medium tabular-nums">
                    {formatPrice(listing.publication_fee)}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Déposée le</dt>
                <dd className="font-medium">{formatDateTime(listing.created_at)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Validée le</dt>
                <dd className="font-medium">
                  {listing.validated_at ? formatDateTime(listing.validated_at) : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Publiée le</dt>
                <dd className="font-medium">
                  {listing.published_at ? formatDateTime(listing.published_at) : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Expire le</dt>
                <dd className="font-medium">
                  {listing.expires_at ? formatDateTime(listing.expires_at) : '—'}
                </dd>
              </div>
            </dl>
          </div>

          {/* Propriétaire de l'offre -------------------------------------- */}
          {listing.owner_type || listing.rental_partner ? (
            <div className="space-y-3 rounded-xl border bg-card p-5">
              <h2 className="font-heading text-sm font-semibold">Flotte</h2>
              <Separator />
              <dl className="space-y-2.5 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <dt className="text-xs text-muted-foreground">Propriétaire</dt>
                  <dd className="font-medium">
                    {listing.owner_type
                      ? OWNER_TYPE_LABEL[listing.owner_type]
                      : '—'}
                  </dd>
                </div>
                {listing.rental_partner ? (
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-xs text-muted-foreground">Partenaire</dt>
                    <dd className="font-medium">
                      <Link
                        to={paths.adminRentalPartners}
                        className="hover:underline"
                      >
                        {listing.rental_partner.name}
                      </Link>
                    </dd>
                  </div>
                ) : null}
              </dl>
            </div>
          ) : null}

          {/* Fournisseur --------------------------------------------------- */}
          <div className="space-y-3 rounded-xl border bg-card p-5">
            <h2 className="font-heading text-sm font-semibold">Fournisseur</h2>
            <Separator />

            {owner ? (
              <div className="space-y-3">
                <div className="space-y-0.5">
                  <Link
                    to={paths.adminUser(owner.id)}
                    className="flex items-center gap-1.5 text-sm font-medium hover:underline"
                  >
                    <UserIcon className="size-3.5 text-muted-foreground" />
                    {fullName(owner)}
                  </Link>
                  {company ? (
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <BuildingIcon className="size-3.5" />
                      {company.company_name}
                    </p>
                  ) : null}
                </div>

                <div className="flex flex-wrap gap-2">
                  {telHref(company?.contact_1 ?? owner.phone) ? (
                    <Button
                      size="sm"
                      variant="outline"
                      nativeButton={false}
                      render={
                        <a
                          href={
                            telHref(company?.contact_1 ?? owner.phone) ?? undefined
                          }
                        />
                      }
                    >
                      <PhoneIcon />
                      {formatPhone(company?.contact_1 ?? owner.phone)}
                    </Button>
                  ) : null}
                  {mailtoHref(owner.email) ? (
                    <Button
                      size="sm"
                      variant="outline"
                      nativeButton={false}
                      render={<a href={mailtoHref(owner.email) ?? undefined} />}
                    >
                      <MailIcon />
                      E-mail
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Annonce créée par l'administration — aucun fournisseur rattaché.
              </p>
            )}
          </div>

          {/* Cycle de vie -------------------------------------------------- */}
          <div className="space-y-2 rounded-xl border bg-card p-5">
            <h2 className="font-heading text-sm font-semibold">Actions</h2>
            <Separator />

            {listing.status === 'archived' ? null : (
              <Button
                variant="outline"
                size="sm"
                className="w-full justify-start"
                onClick={() => setConfirming('archive')}
              >
                <ArchiveIcon />
                Archiver l'annonce
              </Button>
            )}
            <Button
              variant="ghost"
              size="sm"
              className="w-full justify-start text-destructive hover:text-destructive"
              onClick={() => setConfirming('delete')}
            >
              <Trash2Icon />
              Supprimer définitivement
            </Button>
          </div>
        </aside>
      </div>

      {/* -------------------------------------------------------------------- */}
      {/* Dialogues                                                           */}
      {/* -------------------------------------------------------------------- */}
      <ConfirmDialog
        open={confirming === 'approve'}
        onOpenChange={(open) => {
          if (!open) closeConfirm();
        }}
        title="Valider cette annonce ?"
        description="Elle passera en attente de paiement : le fournisseur sera invité à régler ses frais de publication."
        confirmLabel="Valider"
        icon={CheckIcon}
        onConfirm={handleApprove}
      />

      <ConfirmDialog
        open={confirming === 'reject'}
        onOpenChange={(open) => {
          if (!open) closeConfirm();
        }}
        title="Rejeter cette annonce ?"
        description="Le motif est transmis tel quel au fournisseur, qui pourra corriger et redéposer."
        confirmLabel="Rejeter"
        destructive
        icon={XIcon}
        confirmDisabled={reason.trim().length < MIN_REASON_LENGTH}
        onConfirm={handleReject}
      >
        <div className="space-y-1.5">
          <Textarea
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            rows={4}
            placeholder="Ex. : le prix annoncé ne correspond pas à la description du véhicule."
            aria-label="Motif du rejet"
          />
          <p className="text-xs text-muted-foreground">
            {reason.trim().length < MIN_REASON_LENGTH
              ? `Encore ${MIN_REASON_LENGTH - reason.trim().length} caractère(s).`
              : 'Motif transmis au fournisseur.'}
          </p>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirming === 'archive'}
        onOpenChange={(open) => {
          if (!open) closeConfirm();
        }}
        title="Archiver cette annonce ?"
        description="Elle disparaît du catalogue public mais reste consultable ici."
        confirmLabel="Archiver"
        icon={ArchiveIcon}
        onConfirm={handleArchive}
      />

      <ConfirmDialog
        open={confirming === 'delete'}
        onOpenChange={(open) => {
          if (!open) closeConfirm();
        }}
        title="Supprimer cette annonce ?"
        description="L'annonce et ses photos seront supprimées. Préférez l'archivage pour conserver l'historique."
        confirmLabel="Supprimer"
        destructive
        icon={Trash2Icon}
        onConfirm={handleDelete}
      />

      <ConfirmDialog
        open={imageToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setImageToDelete(null);
        }}
        title="Supprimer cette photo ?"
        description="La photo est retirée de l'annonce immédiatement."
        confirmLabel="Supprimer"
        destructive
        icon={Trash2Icon}
        onConfirm={handleDeleteImage}
      />
    </div>
  );
}

export default ListingDetailPage;
