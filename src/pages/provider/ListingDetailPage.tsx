/**
 * Fiche d'une annonce côté fournisseur.
 *
 * C'est la page de suivi d'une annonce : où elle en est dans le cycle
 * `draft → pending_validation → awaiting_payment → published`, ce qui la
 * bloque, et les actions qui appartiennent au fournisseur.
 *
 * Deux choses ne se font que d'ici :
 *   — la gestion des photos après création (convention backend n° 1 : l'upload
 *     est une route à part, `POST /provider/listings/{id}/images`) ;
 *   — le règlement des frais quand l'annonce est validée, avec le double mode
 *     passerelle / manuel (convention backend n° 3).
 *
 * ⚠️ Le backend n'autorise la modification et la suppression qu'en `draft` ou
 * `rejected` : les boutons correspondants ne s'affichent que dans ces états.
 */

import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ClockIcon,
  ExternalLinkIcon,
  ImagePlusIcon,
  InfoIcon,
  PackageIcon,
  PencilIcon,
  StarIcon,
  Trash2Icon,
  WalletIcon,
} from 'lucide-react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { EmptyState } from '@/components/shared/empty-state';
import { ImageUploader } from '@/components/shared/image-uploader';
import { ListingGallery } from '@/components/shared/listing-gallery';
import { OrangeMoneyGatewayForm } from '@/components/shared/orange-money-gateway-form';
import { PageHeader } from '@/components/shared/page-header';
import { PaymentInstructions } from '@/components/shared/payment-instructions';
import { PriceTag } from '@/components/shared/price-tag';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { useAsync } from '@/hooks/use-async';
import { useAuth } from '@/hooks/use-auth';
import { storageUrl } from '@/lib/api-client';
import {
  CATEGORY_TYPE_LABEL,
  LISTING_IMAGE_RULES,
  LISTING_STATUS_META,
} from '@/lib/constants';
import { formatDate, formatDateTime, formatPrice } from '@/lib/format';
import { notify } from '@/lib/notify';
import { providerService } from '@/services/provider.service';
import { paths } from '@/routes/paths';
import type { ListingImage, PaymentInitiation } from '@/types/models';

function DetailSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-9 w-72" />
      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="space-y-4">
          <Skeleton className="aspect-4/3 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    </div>
  );
}

export function ListingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const request = useAsync(
    () => (id ? providerService.listing(id) : Promise.reject(new Error('Annonce inconnue'))),
    [id],
  );

  const listing = request.data;

  const { user } = useAuth();

  /* Photos ---------------------------------------------------------------- */
  const [files, setFiles] = useState<File[]>([]);
  const [primaryIndex, setPrimaryIndex] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [imageToDelete, setImageToDelete] = useState<ListingImage | null>(null);

  /* Paiement des frais ---------------------------------------------------- */
  const [isPaying, setIsPaying] = useState(false);
  const [initiation, setInitiation] = useState<PaymentInitiation | null>(null);
  const [isGatewaySubmitting, setIsGatewaySubmitting] = useState(false);

  /* Suppression ----------------------------------------------------------- */
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isEditable =
    listing?.status === 'draft' || listing?.status === 'rejected';
  const remainingSlots = LISTING_IMAGE_RULES.maxFiles - (listing?.images?.length ?? 0);

  const handleUpload = async () => {
    if (!listing || files.length === 0) return;

    setIsUploading(true);

    try {
      await providerService.uploadListingImages(listing.id, files, primaryIndex);
      notify.success('Photos ajoutées.');
      setFiles([]);
      setPrimaryIndex(0);
      await request.reload();
    } catch (cause) {
      notify.apiError(cause, "Les photos n'ont pas pu être envoyées.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteImage = async () => {
    if (!listing || !imageToDelete) return;

    await providerService.deleteListingImage(listing.id, imageToDelete.id);
    notify.success('Photo retirée.');
    setImageToDelete(null);
    await request.reload();
  };

  /**
   * Règle les frais de publication d'une annonce validée (Orange Money direct ou manuel).
   */
  const handlePay = async () => {
    if (!listing) return;

    setIsPaying(true);

    try {
      const result = await providerService.payPublicationFee(listing.id);
      setInitiation(result);
    } catch (cause) {
      notify.apiError(cause, "Le paiement n'a pas pu être initié.");
    } finally {
      setIsPaying(false);
    }
  };

  const handleDeleteListing = async () => {
    if (!listing) return;

    await providerService.deleteListing(listing.id);
    notify.success('Annonce supprimée.');
    void navigate(paths.providerListings);
  };

  if (request.isLoading) return <DetailSkeleton />;

  if (request.error || !listing) {
    return (
      <EmptyState
        title="Annonce introuvable"
        description={request.error ?? "Cette annonce n'existe plus ou ne vous appartient pas."}
        icon={PackageIcon}
        action={
          <Button variant="outline" render={<Link to={paths.providerListings} />}>
            <ArrowLeftIcon />
            Retour à mes annonces
          </Button>
        }
      />
    );
  }

  const statusMeta = LISTING_STATUS_META[listing.status];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={<StatusBadge kind="listing" status={listing.status} withDot />}
        title={listing.title}
        description={statusMeta.description}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" nativeButton={false} render={<Link to={paths.providerListings} />}>
              <ArrowLeftIcon />
              Mes annonces
            </Button>
            {isEditable ? (
              <Button nativeButton={false} render={<Link to={paths.providerListingEdit(listing.id)} />}>
                <PencilIcon />
                Modifier
              </Button>
            ) : null}
            {listing.status === 'published' ? (
              <Button
                variant="outline"
                nativeButton={false}
                render={
                  <a
                    href={paths.listing(listing.id)}
                    target="_blank"
                    rel="noreferrer"
                  />
                }
              >
                <ExternalLinkIcon />
                Voir en ligne
              </Button>
            ) : null}
          </div>
        }
      />

      {/* ------------------------------------------------------------------ */}
      {/* Ce qui bloque, ou ce qui reste à faire                            */}
      {/* ------------------------------------------------------------------ */}
      {listing.status === 'rejected' ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Annonce rejetée</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>
              {listing.rejection_reason ??
                'Aucun motif détaillé n\'a été transmis. Contactez le support si besoin.'}
            </p>
            <Button
              size="sm"
              variant="outline"
              render={<Link to={paths.providerListingEdit(listing.id)} />}
            >
              Corriger et resoumettre
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {listing.status === 'pending_validation' ? (
        <Alert>
          <ClockIcon />
          <AlertTitle>En cours de validation</AlertTitle>
          <AlertDescription>
            Un administrateur BCEF vérifie le contenu de l'annonce et fixe les
            frais de publication. Aucune action de votre part n'est nécessaire
            pour l'instant.
          </AlertDescription>
        </Alert>
      ) : null}

      {listing.status === 'awaiting_payment' ? (
        <Alert>
          <WalletIcon />
          <AlertTitle>Annonce validée — frais à régler</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>
              {listing.publication_fee
                ? `Frais de publication : ${formatPrice(listing.publication_fee)}.`
                : 'Les frais de publication vous seront communiqués au règlement.'}{' '}
              La diffusion démarre dès confirmation du versement.
            </span>
            <Button size="sm" disabled={isPaying} onClick={() => void handlePay()}>
              <span style={{ display: 'contents' }}>
                {isPaying ? <Spinner /> : <WalletIcon />}
              </span>
              <span>Régler les frais</span>
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {listing.status === 'draft' ? (
        <Alert>
          <InfoIcon />
          <AlertTitle>Brouillon</AlertTitle>
          <AlertDescription>
            Cette annonce n'est pas encore soumise. Ouvrez-la en modification et
            enregistrez-la pour la faire partir en validation.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-6">
          <ListingGallery images={listing.images} alt={listing.title} />

          {/* ---------------------------------------------------------------- */}
          {/* Description                                                     */}
          {/* ---------------------------------------------------------------- */}
          <section className="space-y-4 rounded-xl border bg-card p-6">
            <h2 className="font-heading text-base font-semibold">Description</h2>
            <Separator />
            <div
              className="prose-listing text-sm leading-relaxed text-muted-foreground"
              dangerouslySetInnerHTML={{ __html: listing.description }}
            />

            {listing.origin || listing.destination || listing.cargo_type ? (
              <>
                <Separator />
                <dl className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Départ</dt>
                    <dd className="text-sm font-medium">{listing.origin ?? '—'}</dd>
                  </div>
                  <div className="space-y-0.5">
                    <dt className="text-xs text-muted-foreground">Arrivée</dt>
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
                      <dd className="text-sm font-medium">
                        {value === null || value === '' ? '—' : String(value)}
                      </dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : null}
          </section>

          {/* ---------------------------------------------------------------- */}
          {/* Photos : ajout et retrait                                       */}
          {/* ---------------------------------------------------------------- */}
          <section className="space-y-5 rounded-xl border bg-card p-6">
            <div className="space-y-1">
              <h2 className="font-heading text-base font-semibold">
                Photos de l'annonce
              </h2>
              <p className="text-xs text-muted-foreground">
                {listing.images?.length ?? 0} sur {LISTING_IMAGE_RULES.maxFiles}{' '}
                photos. La photo principale est celle qui s'affiche dans le
                catalogue.
              </p>
            </div>

            <Separator />

            {listing.images && listing.images.length > 0 ? (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {listing.images.map((image) => {
                  const url = storageUrl(image.image_path);

                  return (
                    <li
                      key={image.id}
                      className="group relative overflow-hidden rounded-lg border bg-muted"
                    >
                      {url ? (
                        <img
                          src={url}
                          alt=""
                          loading="lazy"
                          className="aspect-4/3 w-full object-cover"
                        />
                      ) : (
                        <span className="grid aspect-4/3 w-full place-items-center text-muted-foreground">
                          <PackageIcon className="size-5" />
                        </span>
                      )}

                      {image.is_primary ? (
                        <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[0.65rem] font-medium text-brand-foreground">
                          <StarIcon className="size-2.5" />
                          Principale
                        </span>
                      ) : null}

                      <Button
                        variant="destructive"
                        size="icon-sm"
                        className="absolute right-1.5 bottom-1.5 size-7"
                        aria-label="Retirer cette photo"
                        onClick={() => setImageToDelete(image)}
                      >
                        <Trash2Icon className="size-3" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed bg-muted/30 p-4 text-xs text-muted-foreground">
                Aucune photo pour le moment. Une annonce illustrée reçoit
                nettement plus de contacts.
              </p>
            )}

            {remainingSlots > 0 ? (
              <div className="space-y-4">
                <ImageUploader
                  files={files}
                  onFilesChange={setFiles}
                  primaryIndex={primaryIndex}
                  onPrimaryIndexChange={setPrimaryIndex}
                  maxFiles={remainingSlots}
                  disabled={isUploading}
                />

                {files.length > 0 ? (
                  <Button
                    disabled={isUploading}
                    onClick={() => void handleUpload()}
                  >
                    <span style={{ display: 'contents' }}>
                      {isUploading ? <Spinner /> : <ImagePlusIcon />}
                    </span>
                    <span>Envoyer {files.length} photo{files.length > 1 ? 's' : ''}</span>
                  </Button>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Limite de {LISTING_IMAGE_RULES.maxFiles} photos atteinte. Retirez
                une photo pour en ajouter une autre.
              </p>
            )}
          </section>
        </div>

        {/* ------------------------------------------------------------------ */}
        {/* Récapitulatif                                                     */}
        {/* ------------------------------------------------------------------ */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="space-y-3 rounded-xl border bg-card p-5">
            <PriceTag
              value={listing.price}
              period={listing.price_period}
              size="lg"
            />

            <Separator />

            <dl className="space-y-2.5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Catégorie</dt>
                <dd className="max-w-40 truncate text-right font-medium">
                  {listing.category?.name ?? '—'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Type</dt>
                <dd className="text-right font-medium">
                  {listing.category
                    ? CATEGORY_TYPE_LABEL[listing.category.type]
                    : '—'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Déposée le</dt>
                <dd className="text-right font-medium">
                  {formatDate(listing.created_at)}
                </dd>
              </div>
              {listing.validated_at ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-xs text-muted-foreground">Validée le</dt>
                  <dd className="text-right font-medium">
                    {formatDateTime(listing.validated_at)}
                  </dd>
                </div>
              ) : null}
              {listing.published_at ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-xs text-muted-foreground">Publiée le</dt>
                  <dd className="text-right font-medium">
                    {formatDateTime(listing.published_at)}
                  </dd>
                </div>
              ) : null}
              {listing.publication_fee ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-xs text-muted-foreground">
                    Frais de publication
                  </dt>
                  <dd className="text-right font-medium tabular-nums">
                    {formatPrice(listing.publication_fee)}
                  </dd>
                </div>
              ) : null}
              {listing.expires_at ? (
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-xs text-muted-foreground">Expire le</dt>
                  <dd className="text-right font-medium">
                    {formatDate(listing.expires_at)}
                  </dd>
                </div>
              ) : null}
            </dl>
          </div>

          <div className="space-y-2 rounded-xl border bg-card p-5">

            {listing.status === 'awaiting_payment' ? (
              <Button
                className="w-full"
                disabled={isPaying}
                onClick={() => void handlePay()}
              >
                <span style={{ display: 'contents' }}>
                  {isPaying ? <Spinner /> : <WalletIcon />}
                </span>
                <span>Régler les frais</span>
              </Button>
            ) : null}

            <Button
              variant="outline"
              className="w-full"
              nativeButton={false}
              render={<Link to={paths.providerPayments} />}
            >
              Mes Règlements
            </Button>

            {isEditable ? (
              <Button
                variant="ghost"
                className="w-full text-destructive hover:text-destructive"
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2Icon />
                Supprimer l'annonce
              </Button>
            ) : (
              <p className="pt-1 text-xs leading-relaxed text-muted-foreground">
                La suppression n'est possible qu'en brouillon ou après un rejet.
                Pour retirer une annonce diffusée, contactez le support.
              </p>
            )}
          </div>
        </aside>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Paiement — Dialog toujours dans l'arbre, contrôlée par open         */}
      {/* ------------------------------------------------------------------ */}
      <Dialog
        open={initiation !== null}
        onOpenChange={(open) => {
          if (!open && !isGatewaySubmitting) {
            setInitiation(null);
            void request.reload();
          }
        }}
      >
        <DialogContent className="sm:max-w-2xl" translate="no">
          {initiation && listing ? (
            <>
              <DialogHeader>
                <DialogTitle>Régler les frais de publication</DialogTitle>
                <DialogDescription>
                  {initiation.mode === 'gateway'
                    ? 'Paiement direct et sécurisé par Orange Money.'
                    : 'Effectuez le transfert manuel puis contactez notre équipe.'}
                </DialogDescription>
              </DialogHeader>

              {initiation.mode === 'gateway' ? (
                <OrangeMoneyGatewayForm
                  amount={initiation.amount ?? listing.publication_fee ?? 0}
                  currency={initiation.currency ?? 'XOF'}
                  label={listing.title}
                  defaultPhone={initiation.user_phone || user?.phone || ''}
                  isSubmitting={isGatewaySubmitting}
                  onSubmit={async ({ phone, otp }) => {
                    setIsGatewaySubmitting(true);
                    try {
                      const res = await providerService.gatewayPayPublicationFee({
                        listing_id: listing.id,
                        phone,
                        otp,
                      });
                      notify.success(res.message);
                      await request.reload();
                      setInitiation(null);
                    } catch (cause) {
                      notify.apiError(cause, 'Échec du paiement Orange Money.');
                      throw cause;
                    } finally {
                      setIsGatewaySubmitting(false);
                    }
                  }}
                  onCancel={() => {
                    setInitiation(null);
                  }}
                />
              ) : initiation.mode === 'manual' ? (
                <>
                  <PaymentInstructions
                    instructions={initiation.instructions}
                    label={listing.title}
                  />

                  <DialogFooter>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setInitiation(null);
                        void request.reload();
                      }}
                    >
                      Fermer
                    </Button>
                  </DialogFooter>
                </>
              ) : null}
            </>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------------ */}
      {/* Confirmations                                                     */}
      {/* ------------------------------------------------------------------ */}
      <ConfirmDialog
        open={imageToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setImageToDelete(null);
        }}
        title="Retirer cette photo ?"
        description="La photo est supprimée définitivement du serveur."
        confirmLabel="Retirer"
        destructive
        icon={Trash2Icon}
        onConfirm={handleDeleteImage}
      />

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Supprimer cette annonce ?"
        description={`« ${listing.title} » sera définitivement retirée, photos incluses. Cette action est irréversible.`}
        confirmLabel="Supprimer"
        destructive
        icon={Trash2Icon}
        onConfirm={handleDeleteListing}
      />
    </div>
  );
}

export default ListingDetailPage;
