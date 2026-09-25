/**
 * Création et modification d'une annonce par l'administration.
 *
 * C'est par ici que passent les offres de la flotte BCEF et des partenaires de
 * location : le backend n'expose pas de route dédiée aux locations
 * (`POST /v1/admin/listings` avec une catégorie de type `rental`), et une annonce
 * créée par un administrateur est **publiée immédiatement**, sans validation ni
 * frais de publication.
 *
 * ⚠️ `PUT /v1/admin/listings/{id}` n'accepte pas `category_id` : la catégorie
 * est donc figée après création et affichée en lecture seule en modification.
 * ⚠️ Les photos partent en second appel (`POST .../images`, multipart). Si la
 * création réussit mais l'envoi des photos échoue, l'annonce existe : la page
 * bascule alors sur un écran de reprise plutôt que de perdre la saisie.
 * ⚠️ Le champ libre `attributes` (JSON) n'est pas éditable ici, comme côté
 * fournisseur : il n'existe pas de schéma d'attributs par catégorie côté API.
 */

import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ImagePlusIcon,
  SaveIcon,
  SendIcon,
  StarIcon,
  Trash2Icon,
} from 'lucide-react';

import { FormField } from '@/components/shared/form-field';
import { ImageUploader } from '@/components/shared/image-uploader';
import { PageHeader } from '@/components/shared/page-header';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { QuillEditor } from '@/components/shared/quill-editor';
import { useAsync } from '@/hooks/use-async';
import { getValidationErrors, storageUrl } from '@/lib/api-client';
import {
  CATEGORY_TYPE_LABEL,
  CITY_OPTIONS,
  LISTING_IMAGE_RULES,
  OWNER_TYPE_LABEL,
  PRICE_PERIOD_LABEL,
} from '@/lib/constants';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import { paths } from '@/routes/paths';
import type { ListingImage, OwnerType, PricePeriod } from '@/types/models';
import type { SelectOption } from '@/types/ui';

const PERIOD_OPTIONS: SelectOption<PricePeriod>[] = (
  Object.keys(PRICE_PERIOD_LABEL) as PricePeriod[]
).map((value) => ({ value, label: PRICE_PERIOD_LABEL[value] }));

const OWNER_TYPE_OPTIONS: SelectOption<OwnerType>[] = (
  Object.keys(OWNER_TYPE_LABEL) as OwnerType[]
).map((value) => ({ value, label: OWNER_TYPE_LABEL[value] }));

interface FormState {
  category_id: number | null;
  title: string;
  description: string;
  price: string;
  price_period: PricePeriod;
  owner_type: OwnerType | null;
  rental_partner_id: number | null;
  origin: string;
  destination: string;
  cargo_type: string;
}

const EMPTY_FORM: FormState = {
  category_id: null,
  title: '',
  description: '',
  price: '',
  price_period: 'fixed',
  owner_type: 'bcef',
  rental_partner_id: null,
  origin: '',
  destination: '',
  cargo_type: '',
};

export function ListingFormPage() {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id);
  const navigate = useNavigate();

  const categoriesRequest = useAsync(
    () => adminService.categories({ is_active: true }),
    [],
  );
  const partnersRequest = useAsync(() => adminService.rentalPartners(), []);
  const listingRequest = useAsync(
    () => (id ? adminService.listing(id) : Promise.resolve(null)),
    [id],
  );

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [files, setFiles] = useState<File[]>([]);
  const [primaryIndex, setPrimaryIndex] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isBusy, setIsBusy] = useState(false);

  /** Images déjà enregistrées côté serveur (mode édition). */
  const [existingImages, setExistingImages] = useState<ListingImage[]>([]);
  const [isDeletingImageId, setIsDeletingImageId] = useState<number | null>(null);

  /** Annonce créée dont les photos restent à envoyer (reprise après échec). */
  const [createdId, setCreatedId] = useState<number | null>(null);

  /* Pré-remplissage en modification -------------------------------------- */
  useEffect(() => {
    const listing = listingRequest.data;
    if (!listing) return;

    setForm({
      category_id: listing.category_id,
      title: listing.title,
      description: listing.description,
      price: String(listing.price ?? ''),
      price_period: listing.price_period,
      owner_type: listing.owner_type ?? null,
      rental_partner_id: listing.rental_partner_id ?? null,
      origin: listing.origin ?? '',
      destination: listing.destination ?? '',
      cargo_type: listing.cargo_type ?? '',
    });

    // Charger les images déjà en ligne
    const sorted = [...(listing.images ?? [])].sort((a, b) => {
      if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
      return (a.sort_order ?? 0) - (b.sort_order ?? 0);
    });
    setExistingImages(sorted);
  }, [listingRequest.data]);

  const update =
    <K extends keyof FormState>(key: K) =>
    (value: FormState[K]) =>
      setForm((previous) => ({ ...previous, [key]: value }));

  const categories = categoriesRequest.data ?? [];
  const selectedCategory =
    categories.find((category) => category.id === form.category_id) ??
    listingRequest.data?.category ??
    null;

  const isRental = selectedCategory?.type === 'rental';
  const isTransport = selectedCategory?.type === 'service';
  const needsPrice = form.price_period !== 'estimate';

  // L'admin ne peut créer des annonces que pour la location (rental) et
  // les catégories non-système (ajoutées manuellement). Les catégories
  // système product/service (Véhicules, Électroménager, Transport) sont
  // réservées aux fournisseurs et ne doivent pas apparaître ici.
  const allowedCategories = categories.filter(
    (category) => category.type === 'rental' || !category.is_system,
  );

  const categoryOptions: SelectOption<number>[] = allowedCategories.map((category) => ({
    value: category.id,
    label: category.name,
    description: CATEGORY_TYPE_LABEL[category.type],
  }));

  const partnerOptions: SelectOption<number>[] = (partnersRequest.data ?? [])
    .filter((partner) => partner.is_active)
    .map((partner) => ({
      value: partner.id,
      label: partner.name,
      description: partner.city ?? undefined,
    }));

  const complete =
    form.category_id !== null &&
    form.title.trim().length > 0 &&
    form.description.trim().length > 0 &&
    (!needsPrice || form.price.trim().length > 0) &&
    (!isRental || form.owner_type !== null) &&
    (!isRental || form.owner_type !== 'partner' || form.rental_partner_id !== null);

  /** Charge utile commune à la création et à la mise à jour. */
  const buildPayload = () => ({
    title: form.title.trim(),
    description: form.description.trim(),
    price: needsPrice ? Number(form.price) : 0,
    price_period: form.price_period,
    owner_type: isRental ? (form.owner_type ?? 'bcef') : undefined,
    rental_partner_id:
      isRental && form.owner_type === 'partner' ? form.rental_partner_id : null,
    origin: isTransport ? form.origin.trim() || null : null,
    destination: isTransport ? form.destination.trim() || null : null,
    cargo_type: isTransport ? form.cargo_type.trim() || null : null,
  });

  /** Supprime une image existante côté serveur. */
  const handleDeleteExistingImage = async (image: ListingImage) => {
    if (!id || isDeletingImageId !== null) return;

    setIsDeletingImageId(image.id);
    try {
      await adminService.deleteListingImage(Number(id), image.id);
      setExistingImages((previous) => previous.filter((img) => img.id !== image.id));
      // Si l'image supprimée était la principale, marquer la première restante
      if (image.is_primary) {
        setExistingImages((previous) =>
          previous.map((img, index) =>
            index === 0 ? { ...img, is_primary: true } : img,
          ),
        );
      }
      notify.success('Photo supprimée.');
    } catch (cause) {
      notify.apiError(cause, 'La photo n\'a pas pu être supprimée.');
    } finally {
      setIsDeletingImageId(null);
    }
  };

  /** Envoie les photos ajoutées ; renvoie `false` si l'envoi a échoué. */
  const uploadImages = async (listingId: number): Promise<boolean> => {
    console.log('[ListingFormPage] uploadImages called. listingId:', listingId, 'files count:', files.length, 'primaryIndex:', primaryIndex);
    if (files.length === 0) return true;

    try {
      console.log('[ListingFormPage] Calling adminService.uploadListingImages...');
      const uploaded = await adminService.uploadListingImages(listingId, files, primaryIndex);
      console.log('[ListingFormPage] uploadListingImages succeeded:', uploaded);
      setFiles([]);
      setPrimaryIndex(0);
      return true;
    } catch (cause) {
      console.error('[ListingFormPage] uploadListingImages failed:', cause);
      notify.apiError(cause, "Les photos n'ont pas pu être envoyées.");
      return false;
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    console.log('[ListingFormPage] Form submit initiated. isComplete:', complete, 'isBusy:', isBusy, 'files:', files.length);
    if (!complete || isBusy) return;

    setFieldErrors({});
    setIsBusy(true);

    try {
      if (isEditing && id) {
        console.log('[ListingFormPage] Updating listing ID:', id);
        await adminService.updateListing(id, buildPayload());
        const uploaded = await uploadImages(Number(id));

        notify.success('Annonce mise à jour.', {
          description: uploaded
            ? undefined
            : 'Les photos restent à renvoyer depuis la fiche.',
        });

        void navigate(paths.adminListing(id));
        return;
      }

      console.log('[ListingFormPage] Creating listing with payload:', buildPayload());
      const listing = await adminService.createListing({
        category_id: form.category_id as number,
        ...buildPayload(),
      });
      console.log('[ListingFormPage] Listing created successfully with ID:', listing.id);

      const uploaded = await uploadImages(listing.id);
      console.log('[ListingFormPage] Images upload status:', uploaded);

      if (!uploaded) {
        // L'annonce existe : on garde la main sur l'envoi des photos.
        setCreatedId(listing.id);
        return;
      }

      notify.success('Annonce créée et publiée.', {
        description:
          'Une annonce créée par l’administration est diffusée immédiatement.',
      });
      void navigate(paths.adminListing(listing.id));
    } catch (cause) {
      console.error('[ListingFormPage] Submit failed:', cause);
      setFieldErrors(getValidationErrors(cause));
      notify.apiError(
        cause,
        isEditing
          ? "L'annonce n'a pas pu être mise à jour."
          : "L'annonce n'a pas pu être créée.",
      );
    } finally {
      setIsBusy(false);
    }
  };

  /* Reprise de l'envoi des photos ---------------------------------------- */
  const handleRetryUpload = async () => {
    if (createdId === null) return;

    setIsBusy(true);
    const uploaded = await uploadImages(createdId);
    setIsBusy(false);

    if (!uploaded) return;

    notify.success('Photos envoyées.');
    void navigate(paths.adminListing(createdId));
  };

  /* États de chargement -------------------------------------------------- */
  if (isEditing && listingRequest.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-64" />
        <div className="space-y-4 rounded-xl border bg-card p-6">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      </div>
    );
  }

  if (isEditing && listingRequest.error) {
    return (
      <div className="space-y-6">
        <PageHeader title="Modifier l'annonce" />
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Annonce introuvable</AlertTitle>
          <AlertDescription className="flex flex-wrap items-center gap-3">
            <span>{listingRequest.error}</span>
            <Button
              size="sm"
              variant="outline"
              render={<Link to={paths.adminListings} />}
            >
              Retour aux annonces
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  /* Écran de reprise ----------------------------------------------------- */
  if (createdId !== null) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Annonce créée, photos à envoyer"
          description="L'annonce est enregistrée et publiée. Seul l'envoi des photos a échoué."
        />

        <Alert>
          <ImagePlusIcon />
          <AlertTitle>Ne recréez pas l'annonce</AlertTitle>
          <AlertDescription>
            Elle existe déjà côté serveur. Réessayez l'envoi des photos, ou
            passez outre et ajoutez-les plus tard depuis la fiche.
          </AlertDescription>
        </Alert>

        <div className="space-y-5 rounded-xl border bg-card p-6">
          <ImageUploader
            files={files}
            onFilesChange={setFiles}
            primaryIndex={primaryIndex}
            onPrimaryIndexChange={setPrimaryIndex}
            disabled={isBusy}
          />

          <Separator />

          <div className="flex flex-wrap gap-2">
            <Button
              disabled={isBusy || files.length === 0}
              onClick={() => void handleRetryUpload()}
            >
              {isBusy ? <Spinner /> : <ImagePlusIcon />}
              Réessayer l'envoi
            </Button>
            <Button
              variant="outline"
              render={<Link to={paths.adminListing(createdId)} />}
            >
              Voir l'annonce
            </Button>
          </div>
        </div>
      </div>
    );
  }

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
        title={isEditing ? "Modifier l'annonce" : 'Nouvelle annonce'}
        description={
          isEditing
            ? 'Les modifications sont immédiates : aucune revalidation n’est déclenchée.'
            : 'Une annonce créée ici est publiée immédiatement, sans validation ni frais de publication.'
        }
      />

      <form
        noValidate
        onSubmit={(event) => void handleSubmit(event)}
        className="grid gap-6 lg:grid-cols-[1.6fr_1fr]"
      >
        <div className="min-w-0 space-y-6">
          {/* -------------------------------------------------------------- */}
          {/* Contenu                                                       */}
          {/* -------------------------------------------------------------- */}
          <section className="space-y-5 rounded-xl border bg-card p-6">
            <div className="space-y-1">
              <h2 className="font-heading text-base font-semibold">
                Contenu de l'annonce
              </h2>
              <p className="text-xs text-muted-foreground">
                Le titre et la description sont ce que voit le public.
              </p>
            </div>

            <Separator />

            <FieldGroup>
              <FormField
                label="Catégorie"
                required
                error={fieldErrors.category_id}
                description={
                  isEditing
                    ? "La catégorie n'est pas modifiable après création."
                    : 'Une catégorie de type « Location » ouvre les champs de flotte.'
                }
              >
                {(control) =>
                  isEditing ? (
                    <div className="flex h-9 items-center gap-2 rounded-lg border border-dashed bg-muted/30 px-3 text-sm">
                      {selectedCategory?.name ?? '—'}
                      {selectedCategory ? (
                        <Badge variant="outline" className="text-[0.7rem]">
                          {CATEGORY_TYPE_LABEL[selectedCategory.type]}
                        </Badge>
                      ) : null}
                    </div>
                  ) : (
                    <SearchableSelect<number>
                      id={control.id}
                      options={categoryOptions}
                      value={form.category_id}
                      onValueChange={update('category_id')}
                      placeholder="Choisir une catégorie"
                      emptyMessage="Aucune catégorie active."
                      disabled={categoriesRequest.isLoading || isBusy}
                      invalid={Boolean(fieldErrors.category_id)}
                      required
                    />
                  )
                }
              </FormField>

              <FormField label="Titre" required error={fieldErrors.title}>
                {(control) => (
                  <Input
                    {...control}
                    value={form.title}
                    onChange={(event) => update('title')(event.target.value)}
                    placeholder="Ex. : Toyota Hilux 2019 — location avec chauffeur"
                    maxLength={255}
                    disabled={isBusy}
                  />
                )}
              </FormField>

              <FormField
                label="Description"
                required
                error={fieldErrors.description}
                description="État, équipements, conditions : tout ce qui évite un appel inutile."
              >
                {(control) => (
                  <QuillEditor
                    id={control.id}
                    value={form.description}
                    onChange={update('description')}
                    disabled={isBusy}
                    aria-invalid={control['aria-invalid']}
                    aria-describedby={control['aria-describedby']}
                    aria-required={control['aria-required']}
                  />
                )}
              </FormField>
            </FieldGroup>
          </section>

          {/* -------------------------------------------------------------- */}
          {/* Tarification                                                  */}
          {/* -------------------------------------------------------------- */}
          <section className="space-y-5 rounded-xl border bg-card p-6">
            <div className="space-y-1">
              <h2 className="font-heading text-base font-semibold">Tarification</h2>
              <p className="text-xs text-muted-foreground">
                Le prix reste indicatif : la négociation se fait hors plateforme.
              </p>
            </div>

            <Separator />

            <FieldGroup>
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField
                  label="Type de tarif"
                  required
                  error={fieldErrors.price_period}
                >
                  {(control) => (
                    <SearchableSelect<PricePeriod>
                      id={control.id}
                      options={PERIOD_OPTIONS}
                      value={form.price_period}
                      onValueChange={(next) =>
                        update('price_period')(next ?? 'fixed')
                      }
                      placeholder="Prix fixe"
                      emptyMessage="Aucun type."
                      disabled={isBusy}
                      required
                    />
                  )}
                </FormField>

                <FormField
                  label="Montant (XOF)"
                  required={needsPrice}
                  error={fieldErrors.price}
                  description={needsPrice ? undefined : 'Sur devis : aucun montant.'}
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="number"
                      min={0}
                      step={1000}
                      value={form.price}
                      onChange={(event) => update('price')(event.target.value)}
                      disabled={isBusy || !needsPrice}
                      placeholder="0"
                    />
                  )}
                </FormField>
              </div>
            </FieldGroup>
          </section>

          {/* -------------------------------------------------------------- */}
          {/* Flotte — catégories de type « Location » uniquement            */}
          {/* -------------------------------------------------------------- */}
          {isRental ? (
            <section className="space-y-5 rounded-xl border bg-card p-6">
              <div className="space-y-1">
                <h2 className="font-heading text-base font-semibold">
                  Propriété du véhicule
                </h2>
                <p className="text-xs text-muted-foreground">
                  Une offre confiée à un partenaire doit lui être rattachée pour le
                  suivi des commissions.
                </p>
              </div>

              <Separator />

              <FieldGroup>
                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField
                    label="Propriétaire"
                    required
                    error={fieldErrors.owner_type}
                  >
                    {(control) => (
                      <SearchableSelect<OwnerType>
                        id={control.id}
                        options={OWNER_TYPE_OPTIONS}
                        value={form.owner_type}
                        onValueChange={(next) => {
                          update('owner_type')(next);
                          if (next !== 'partner') update('rental_partner_id')(null);
                        }}
                        placeholder="Flotte BCEF"
                        emptyMessage="Aucun choix."
                        disabled={isBusy}
                        required
                      />
                    )}
                  </FormField>

                  <FormField
                    label="Partenaire"
                    required={form.owner_type === 'partner'}
                    error={fieldErrors.rental_partner_id}
                    description={
                      form.owner_type === 'partner'
                        ? undefined
                        : 'Réservé aux offres de partenaires.'
                    }
                  >
                    {(control) => (
                      <SearchableSelect<number>
                        id={control.id}
                        options={partnerOptions}
                        value={form.rental_partner_id}
                        onValueChange={update('rental_partner_id')}
                        placeholder="Choisir un partenaire"
                        emptyMessage="Aucun partenaire actif."
                        disabled={
                          isBusy ||
                          form.owner_type !== 'partner' ||
                          partnersRequest.isLoading
                        }
                        invalid={Boolean(fieldErrors.rental_partner_id)}
                        clearable
                      />
                    )}
                  </FormField>
                </div>
              </FieldGroup>
            </section>
          ) : null}

          {/* -------------------------------------------------------------- */}
          {/* Transport — catégories de type « Service »                     */}
          {/* -------------------------------------------------------------- */}
          {isTransport ? (
            <section className="space-y-5 rounded-xl border bg-card p-6">
              <div className="space-y-1">
                <h2 className="font-heading text-base font-semibold">
                  Trajet et marchandise
                </h2>
                <p className="text-xs text-muted-foreground">
                  Renseigné pour les offres de transport de marchandises.
                </p>
              </div>

              <Separator />

              <FieldGroup>
                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField label="Origine" error={fieldErrors.origin}>
                    {(control) => (
                      <SearchableSelect<string>
                        id={control.id}
                        options={CITY_OPTIONS}
                        value={form.origin || null}
                        onValueChange={(next) => update('origin')(next ?? '')}
                        placeholder="Ville de départ"
                        emptyMessage="Aucune ville."
                        disabled={isBusy}
                        clearable
                      />
                    )}
                  </FormField>

                  <FormField label="Destination" error={fieldErrors.destination}>
                    {(control) => (
                      <SearchableSelect<string>
                        id={control.id}
                        options={CITY_OPTIONS}
                        value={form.destination || null}
                        onValueChange={(next) => update('destination')(next ?? '')}
                        placeholder="Ville d'arrivée"
                        emptyMessage="Aucune ville."
                        disabled={isBusy}
                        clearable
                      />
                    )}
                  </FormField>
                </div>

                <FormField
                  label="Type de marchandise"
                  error={fieldErrors.cargo_type}
                >
                  {(control) => (
                    <Input
                      {...control}
                      value={form.cargo_type}
                      onChange={(event) => update('cargo_type')(event.target.value)}
                      placeholder="Ex. : ciment, denrées, matériel de chantier"
                      disabled={isBusy}
                    />
                  )}
                </FormField>
              </FieldGroup>
            </section>
          ) : null}

          {/* -------------------------------------------------------------- */}
          {/* Photos                                                        */}
          {/* -------------------------------------------------------------- */}
          <section className="space-y-5 rounded-xl border bg-card p-6">
            <div className="space-y-1">
              <h2 className="font-heading text-base font-semibold">
                Photos
                {isEditing && existingImages.length > 0 ? (
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    ({existingImages.length} en ligne)
                  </span>
                ) : null}
              </h2>
              <p className="text-xs text-muted-foreground">
                {isEditing
                  ? `Jusqu'à ${LISTING_IMAGE_RULES.maxFiles} photos au total. Gérez les photos existantes ci-dessous.`
                  : `Jusqu'à ${LISTING_IMAGE_RULES.maxFiles} photos, ${LISTING_IMAGE_RULES.maxSizeBytes / (1024 * 1024)} Mo maximum chacune.`}
              </p>
            </div>

            <Separator />

            {/* Photos existantes (mode édition) ----------------------------- */}
            {isEditing && existingImages.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Photos actuellement en ligne
                </p>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                  {existingImages.map((image) => (
                    <li key={image.id} className="group relative overflow-hidden rounded-lg border bg-muted">
                      <img
                        src={storageUrl(image.image_path) ?? undefined}
                        alt=""
                        loading="lazy"
                        className="aspect-4/3 w-full object-cover"
                      />
                      {image.is_primary ? (
                        <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-brand px-2 py-0.5 text-[0.65rem] font-medium text-brand-foreground">
                          <StarIcon className="size-2.5" />
                          Principale
                        </span>
                      ) : null}
                      <div className="absolute inset-x-0 bottom-0 flex justify-end bg-gradient-to-t from-black/70 to-transparent p-1.5">
                        <Button
                          type="button"
                          variant="destructive"
                          size="icon-sm"
                          className="size-7"
                          disabled={isBusy || isDeletingImageId !== null}
                          aria-label="Supprimer cette photo"
                          onClick={() => void handleDeleteExistingImage(image)}
                        >
                          {isDeletingImageId === image.id ? (
                            <span className="size-3 animate-spin rounded-full border-2 border-current border-t-transparent" />
                          ) : (
                            <Trash2Icon className="size-3" />
                          )}
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {isEditing && existingImages.length > 0 ? (
              <Separator />
            ) : null}

            <div className="space-y-1">
              {isEditing ? (
                <p className="text-xs font-medium text-muted-foreground">
                  Ajouter de nouvelles photos
                  {existingImages.length > 0
                    ? ` (${Math.max(0, LISTING_IMAGE_RULES.maxFiles - existingImages.length)} place${Math.max(0, LISTING_IMAGE_RULES.maxFiles - existingImages.length) > 1 ? 's' : ''} restante${Math.max(0, LISTING_IMAGE_RULES.maxFiles - existingImages.length) > 1 ? 's' : ''})`
                    : ''}
                </p>
              ) : null}
              <ImageUploader
                files={files}
                onFilesChange={setFiles}
                primaryIndex={primaryIndex}
                onPrimaryIndexChange={setPrimaryIndex}
                disabled={isBusy}
                maxFiles={Math.max(0, LISTING_IMAGE_RULES.maxFiles - existingImages.length)}
              />
            </div>
          </section>
        </div>

        {/* ---------------------------------------------------------------- */}
        {/* Récapitulatif                                                   */}
        {/* ---------------------------------------------------------------- */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="space-y-4 rounded-xl border bg-card p-5">
            <h2 className="font-heading text-sm font-semibold">
              {isEditing ? 'Modification' : 'Publication'}
            </h2>

            <dl className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Catégorie</dt>
                <dd className="truncate font-medium">
                  {selectedCategory?.name ?? '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Nature</dt>
                <dd className="font-medium">
                  {selectedCategory
                    ? CATEGORY_TYPE_LABEL[selectedCategory.type]
                    : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Photos</dt>
                <dd className="font-medium tabular-nums">
                  {isEditing
                    ? `${existingImages.length + files.length} / ${LISTING_IMAGE_RULES.maxFiles}`
                    : `${files.length} / ${LISTING_IMAGE_RULES.maxFiles}`}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Diffusion</dt>
                <dd className="font-medium">
                  {isEditing ? 'Inchangée' : 'Immédiate'}
                </dd>
              </div>
            </dl>

            <Separator />

            <Button type="submit" className="w-full" disabled={!complete || isBusy}>
              {isBusy ? <Spinner /> : isEditing ? <SaveIcon /> : <SendIcon />}
              {isBusy
                ? 'Enregistrement…'
                : isEditing
                  ? 'Enregistrer les modifications'
                  : 'Créer et publier'}
            </Button>

            <Button
              type="button"
              variant="ghost"
              className="w-full"
              disabled={isBusy}
              render={
                <Link
                  to={
                    isEditing && id ? paths.adminListing(id) : paths.adminListings
                  }
                />
              }
            >
              Annuler
            </Button>
          </div>

          {isEditing ? null : (
            <Alert>
              <AlertTriangleIcon />
              <AlertTitle>Pas de frais de publication</AlertTitle>
              <AlertDescription>
                Les annonces administrateur ne passent ni par la validation ni par
                le paiement : elles sont visibles dès l'enregistrement.
              </AlertDescription>
            </Alert>
          )}
        </aside>
      </form>
    </div>
  );
}

export default ListingFormPage;
