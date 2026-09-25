/**
 * Création et modification d'une annonce fournisseur.
 *
 * Convention backend n° 1 — l'upload se fait en deux temps :
 *   1. `POST /v1/provider/listings` en JSON crée l'annonce et renvoie son id ;
 *   2. `POST /v1/provider/listings/{id}/images` envoie les photos en
 *      `multipart/form-data`.
 *
 * La page matérialise ces deux temps en deux étapes visibles. Conséquence
 * assumée : si l'étape 2 échoue, **l'annonce existe déjà**. On ne la supprime
 * pas dans le dos du fournisseur — on le lui dit et on lui propose de
 * réessayer l'envoi des photos, ou de continuer sans et de les ajouter depuis
 * la fiche. Perdre le texte saisi serait pire que finir sans photo.
 *
 * En modification, le backend n'autorise l'édition qu'en `draft` ou `rejected`.
 * La page vérifie le statut avant d'afficher le formulaire.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  CheckIcon,
  ImagePlusIcon,
  InfoIcon,
  PackageIcon,
  SaveIcon,
  SendIcon,
} from 'lucide-react';

import { FormField } from '@/components/shared/form-field';
import { EmptyState } from '@/components/shared/empty-state';
import { ImageUploader } from '@/components/shared/image-uploader';
import { PageHeader } from '@/components/shared/page-header';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { QuillEditor } from '@/components/shared/quill-editor';
import { useAsync } from '@/hooks/use-async';
import { getValidationErrors } from '@/lib/api-client';
import {
  LISTING_IMAGE_RULES,
  LISTING_STATUS_META,
  PRICE_PERIOD_LABEL,
} from '@/lib/constants';
import { formatPrice } from '@/lib/format';
import { notify } from '@/lib/notify';
import { providerService } from '@/services/provider.service';
import type { ListingPayload } from '@/services/provider.service';
import { paths } from '@/routes/paths';
import type { Category, PricePeriod } from '@/types/models';
import type { SelectOption } from '@/types/ui';

const PERIOD_OPTIONS: SelectOption<PricePeriod>[] = (
  Object.keys(PRICE_PERIOD_LABEL) as PricePeriod[]
).map((period) => ({ value: period, label: PRICE_PERIOD_LABEL[period] }));

/** Champs demandés en plus pour une annonce de transport. */
const TRANSPORT_FIELDS_HINT =
  'Le trajet et le type de marchandise apparaissent dans la recherche de transport.';

interface FormState {
  category_id: number | null;
  title: string;
  description: string;
  price: string;
  price_period: PricePeriod;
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
  origin: '',
  destination: '',
  cargo_type: '',
};

export function ListingFormPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const isEditing = Boolean(id);

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSaving, setIsSaving] = useState(false);

  /* Étape 2 : photos ------------------------------------------------------- */
  const [files, setFiles] = useState<File[]>([]);
  const [primaryIndex, setPrimaryIndex] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  /**
   * Id de l'annonce créée dont les photos n'ont pas pu être envoyées.
   * Tant qu'il est renseigné, la page reste sur l'étape 2 en mode reprise.
   */
  const [createdId, setCreatedId] = useState<number | null>(null);

  const categoriesRequest = useAsync(
    (signal) => providerService.categories(signal),
    [],
  );
  const listingRequest = useAsync(
    () => (id ? providerService.listing(id) : Promise.resolve(null)),
    [id],
  );

  const existing = listingRequest.data;

  // Le formulaire est hydraté une fois l'annonce chargée.
  useEffect(() => {
    if (!existing) return;

    setForm({
      category_id: existing.category_id,
      title: existing.title,
      description: existing.description,
      price: String(existing.price ?? ''),
      price_period: existing.price_period,
      origin: existing.origin ?? '',
      destination: existing.destination ?? '',
      cargo_type: existing.cargo_type ?? '',
    });
  }, [existing]);

  const categories = useMemo(
    () => (categoriesRequest.data ?? []).filter((category) => category.is_active),
    [categoriesRequest.data],
  );

  /**
   * Un fournisseur mono-activité n'a qu'une catégorie ouverte : la liste
   * déroulante n'offrirait alors aucun choix. On la pré-remplit, sans écraser
   * la valeur d'une annonce en cours de modification.
   */
  useEffect(() => {
    if (categories.length !== 1) return;

    setForm((previous) =>
      previous.category_id === null
        ? { ...previous, category_id: categories[0].id }
        : previous,
    );
  }, [categories]);

  const categoryOptions = useMemo<SelectOption<number>[]>(
    () =>
      categories.map((category) => ({
        value: category.id,
        label: category.name,
        description: category.description ?? undefined,
      })),
    [categories],
  );

  const selectedCategory: Category | undefined = categories.find(
    (category) => category.id === form.category_id,
  );

  /**
   * Le transport est un service : les champs de trajet ne concernent que lui.
   * On se fie au type de la catégorie, seule source d'information fiable.
   */
  const isTransport = selectedCategory?.type === 'service';

  /** Sur devis : le montant n'a pas à être saisi. */
  const needsPrice = form.price_period !== 'estimate';

  const update =
    <K extends keyof FormState>(key: K) =>
    (value: FormState[K]) =>
      setForm((previous) => ({ ...previous, [key]: value }));

  const complete =
    form.category_id !== null &&
    form.title.trim().length > 0 &&
    form.description.trim().length > 0 &&
    (!needsPrice || form.price.trim() !== '');

  /** Charge utile JSON de l'étape 1, champs de transport inclus si pertinent. */
  const buildPayload = (): ListingPayload => ({
    category_id: form.category_id as number,
    title: form.title.trim(),
    description: form.description.trim(),
    price: needsPrice ? Number(form.price) : 0,
    price_period: form.price_period,
    ...(isTransport
      ? {
          origin: form.origin.trim() || null,
          destination: form.destination.trim() || null,
          cargo_type: form.cargo_type.trim() || null,
        }
      : {}),
  });

  /** Étape 2, isolée pour être rejouable après un échec d'upload. */
  const uploadImages = async (listingId: number): Promise<boolean> => {
    if (files.length === 0) return true;

    setIsUploading(true);

    try {
      await providerService.uploadListingImages(listingId, files, primaryIndex);
      return true;
    } catch (cause) {
      notify.apiError(
        cause,
        "Les photos n'ont pas pu être envoyées. L'annonce est enregistrée.",
      );
      return false;
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!complete) return;

    setFieldErrors({});
    setIsSaving(true);

    try {
      /* Étape 1 : l'annonce elle-même. */
      const listing = isEditing && id
        ? await providerService.updateListing(id, buildPayload())
        : await providerService.createListing(buildPayload());

      /* Étape 2 : les photos, si le fournisseur en a choisi. */
      const uploaded = await uploadImages(listing.id);

      if (!uploaded) {
        // L'annonce existe : on garde son id pour permettre une reprise plutôt
        // que de renvoyer le fournisseur sur un formulaire vide.
        setCreatedId(listing.id);
        return;
      }

      notify.success(
        isEditing
          ? 'Annonce mise à jour et soumise à validation.'
          : 'Annonce déposée. Elle passe en validation.',
      );
      void navigate(paths.providerListing(listing.id));
    } catch (cause) {
      setFieldErrors(getValidationErrors(cause));
      notify.apiError(cause, "L'annonce n'a pas pu être enregistrée.");
    } finally {
      setIsSaving(false);
    }
  };

  /** Reprise après un échec de l'étape 2. */
  const handleRetryUpload = async () => {
    if (createdId === null) return;

    const uploaded = await uploadImages(createdId);
    if (!uploaded) return;

    notify.success('Photos envoyées.');
    void navigate(paths.providerListing(createdId));
  };

  /* ---------------------------------------------------------------------- */
  /* Chargement d'une annonce existante                                    */
  /* ---------------------------------------------------------------------- */
  if (isEditing && listingRequest.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-64" />
        <div className="space-y-5 rounded-xl border bg-card p-6">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      </div>
    );
  }

  if (isEditing && listingRequest.error) {
    return (
      <EmptyState
        title="Annonce introuvable"
        description={listingRequest.error}
        icon={PackageIcon}
        action={
          <Button variant="outline" render={<Link to={paths.providerListings} />}>
            Retour à mes annonces
          </Button>
        }
      />
    );
  }

  // Le backend refuse l'édition hors `draft` / `rejected` : autant l'annoncer
  // que laisser le fournisseur saisir pour rien.
  if (
    existing &&
    existing.status !== 'draft' &&
    existing.status !== 'rejected'
  ) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Modification impossible"
          description={existing.title}
        />
        <Alert>
          <InfoIcon />
          <AlertTitle>
            Statut « {LISTING_STATUS_META[existing.status].label} »
          </AlertTitle>
          <AlertDescription>
            Une annonce n'est modifiable qu'en brouillon ou après un rejet.
            {existing.status === 'pending_validation'
              ? " Attendez la réponse de l'administration."
              : ''}
            {existing.status === 'awaiting_payment'
              ? ' Réglez les frais de publication pour la diffuser.'
              : ''}
          </AlertDescription>
        </Alert>
        <div className="flex flex-wrap gap-2">
          <Button render={<Link to={paths.providerListing(existing.id)} />}>
            Voir la fiche
          </Button>
          <Button variant="outline" render={<Link to={paths.providerListings} />}>
            Mes annonces
          </Button>
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Reprise de l'étape 2                                                  */
  /* ---------------------------------------------------------------------- */
  if (createdId !== null) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Annonce enregistrée, photos à envoyer"
          description="Le texte de votre annonce est sauvegardé. Seul l'envoi des photos a échoué."
        />

        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Envoi des photos interrompu</AlertTitle>
          <AlertDescription>
            Votre annonce existe et suit son cours. Vous pouvez réessayer
            l'envoi maintenant, ou continuer sans photo et les ajouter plus tard
            depuis la fiche de l'annonce.
          </AlertDescription>
        </Alert>

        <div className="space-y-4 rounded-xl border bg-card p-6">
          <ImageUploader
            files={files}
            onFilesChange={setFiles}
            primaryIndex={primaryIndex}
            onPrimaryIndexChange={setPrimaryIndex}
            disabled={isUploading}
          />

          <Separator />

          <div className="flex flex-wrap gap-2">
            <Button
              disabled={isUploading || files.length === 0}
              onClick={() => void handleRetryUpload()}
            >
              {isUploading ? <Spinner /> : <ImagePlusIcon />}
              Réessayer l'envoi
            </Button>
            <Button
              variant="outline"
              render={<Link to={paths.providerListing(createdId)} />}
            >
              Continuer sans photo
            </Button>
          </div>
        </div>
      </div>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Formulaire                                                            */
  /* ---------------------------------------------------------------------- */
  const isBusy = isSaving || isUploading;

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEditing ? "Modifier l'annonce" : 'Nouvelle annonce'}
        description={
          isEditing
            ? 'Après enregistrement, l\'annonce repart en validation auprès de BCEF.'
            : 'Décrivez votre offre, ajoutez des photos : BCEF valide, vous réglez les frais, l\'annonce est diffusée.'
        }
        actions={
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link to={paths.providerListings} />}
          >
            <ArrowLeftIcon />
            Mes annonces
          </Button>
        }
      />

      {existing?.status === 'rejected' && existing.rejection_reason ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Motif du rejet</AlertTitle>
          <AlertDescription>{existing.rejection_reason}</AlertDescription>
        </Alert>
      ) : null}

      <form
        noValidate
        onSubmit={(event) => void handleSubmit(event)}
        className="grid gap-6 lg:grid-cols-[1.6fr_1fr]"
      >
        <div className="min-w-0 space-y-6">
          {/* -------------------------------------------------------------- */}
          {/* Étape 1 : l'annonce                                          */}
          {/* -------------------------------------------------------------- */}
          <section className="space-y-5 rounded-xl border bg-card p-6">
            <div className="space-y-1">
              <p className="text-xs font-medium text-brand-foreground">Étape 1</p>
              <h2 className="font-heading text-base font-semibold">
                Description de l'offre
              </h2>
              <p className="text-xs text-muted-foreground">
                Ces informations créent l'annonce. Les photos suivent à l'étape 2.
              </p>
            </div>

            <Separator />

            <FieldGroup>
              <FormField
                label="Catégorie"
                required
                description={
                  categories.length === 1
                    ? 'Votre activité donne accès à cette seule catégorie. Elle détermine les frais de publication.'
                    : 'Limitée aux catégories ouvertes à votre activité. Elle détermine les frais de publication.'
                }
                error={fieldErrors.category_id}
              >
                {(control) => (
                  <SearchableSelect<number>
                    id={control.id}
                    options={categoryOptions}
                    value={form.category_id}
                    onValueChange={update('category_id')}
                    placeholder={
                      categoriesRequest.isLoading
                        ? 'Chargement…'
                        : 'Choisir une catégorie'
                    }
                    emptyMessage="Aucune catégorie n'est ouverte à votre activité. Contactez BCEF."
                    disabled={categoriesRequest.isLoading || isBusy}
                    invalid={Boolean(fieldErrors.category_id)}
                    aria-describedby={control['aria-describedby']}
                  />
                )}
              </FormField>

              <FormField
                label="Titre"
                required
                description="Court et précis : marque, modèle, année ou trajet."
                error={fieldErrors.title}
              >
                {(control) => (
                  <Input
                    {...control}
                    value={form.title}
                    onChange={(event) => update('title')(event.target.value)}
                    placeholder="Ex. Toyota Hilux 2019 — double cabine"
                    disabled={isBusy}
                  />
                )}
              </FormField>

              <FormField
                label="Description"
                required
                description="État, équipements, conditions. Les acheteurs décident sur ce texte."
                error={fieldErrors.description}
              >
                {(control) => (
                  <QuillEditor
                    id={control.id}
                    value={form.description}
                    onChange={update('description')}
                    placeholder="Kilométrage, entretien, pièces changées, papiers à jour…"
                    disabled={isBusy}
                    aria-invalid={control['aria-invalid']}
                    aria-describedby={control['aria-describedby']}
                    aria-required={control['aria-required']}
                  />
                )}
              </FormField>

              <div className="grid gap-5 sm:grid-cols-2">
                <FormField
                  label="Modalité tarifaire"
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
                      placeholder="Choisir"
                      emptyMessage="Aucune modalité."
                      disabled={isBusy}
                      invalid={Boolean(fieldErrors.price_period)}
                      aria-describedby={control['aria-describedby']}
                    />
                  )}
                </FormField>

                <FormField
                  label="Prix (FCFA)"
                  required={needsPrice}
                  description={
                    needsPrice
                      ? 'Montant affiché publiquement dans le catalogue.'
                      : 'Sur devis : aucun montant à saisir.'
                  }
                  error={fieldErrors.price}
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="number"
                      min={0}
                      step={1000}
                      inputMode="numeric"
                      value={needsPrice ? form.price : ''}
                      onChange={(event) => update('price')(event.target.value)}
                      placeholder="7500000"
                      disabled={isBusy || !needsPrice}
                    />
                  )}
                </FormField>
              </div>

              {/* Transport uniquement ------------------------------------- */}
              {isTransport ? (
                <div className="space-y-5 rounded-lg border border-dashed bg-muted/30 p-4">
                  <p className="flex items-center gap-2 text-xs font-medium">
                    <InfoIcon className="size-3.5" />
                    {TRANSPORT_FIELDS_HINT}
                  </p>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <FormField label="Ville de départ" error={fieldErrors.origin}>
                      {(control) => (
                        <Input
                          {...control}
                          value={form.origin}
                          onChange={(event) => update('origin')(event.target.value)}
                          placeholder="Ouagadougou"
                          disabled={isBusy}
                        />
                      )}
                    </FormField>

                    <FormField
                      label="Ville d'arrivée"
                      error={fieldErrors.destination}
                    >
                      {(control) => (
                        <Input
                          {...control}
                          value={form.destination}
                          onChange={(event) =>
                            update('destination')(event.target.value)
                          }
                          placeholder="Bobo-Dioulasso"
                          disabled={isBusy}
                        />
                      )}
                    </FormField>
                  </div>

                  <FormField
                    label="Type de marchandise"
                    description="Ce que vous acceptez de transporter."
                    error={fieldErrors.cargo_type}
                  >
                    {(control) => (
                      <Input
                        {...control}
                        value={form.cargo_type}
                        onChange={(event) =>
                          update('cargo_type')(event.target.value)
                        }
                        placeholder="Marchandises générales, matériaux, denrées…"
                        disabled={isBusy}
                      />
                    )}
                  </FormField>
                </div>
              ) : null}
            </FieldGroup>
          </section>

          {/* -------------------------------------------------------------- */}
          {/* Étape 2 : les photos                                         */}
          {/* -------------------------------------------------------------- */}
          <section className="space-y-5 rounded-xl border bg-card p-6">
            <div className="space-y-1">
              <p className="text-xs font-medium text-brand-foreground">Étape 2</p>
              <h2 className="font-heading text-base font-semibold">Photos</h2>
              <p className="text-xs text-muted-foreground">
                Envoyées juste après l'enregistrement de l'annonce.{' '}
                {isEditing
                  ? 'Les photos existantes sont conservées : celles ajoutées ici les complètent.'
                  : 'Une annonce avec photos reçoit nettement plus de contacts.'}
              </p>
            </div>

            <Separator />

            <ImageUploader
              files={files}
              onFilesChange={setFiles}
              primaryIndex={primaryIndex}
              onPrimaryIndexChange={setPrimaryIndex}
              disabled={isBusy}
            />
          </section>

          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="lg" disabled={!complete || isBusy}>
              <span style={{ display: 'contents' }}>
                {isBusy ? <Spinner /> : isEditing ? <SaveIcon /> : <SendIcon />}
              </span>
              <span>
                {isUploading
                  ? 'Envoi des photos…'
                  : isEditing
                    ? 'Enregistrer et soumettre'
                    : 'Déposer mon annonce'}
              </span>
            </Button>
            <Button
              type="button"
              variant="ghost"
              disabled={isBusy}
              nativeButton={false}
              render={<Link to={paths.providerListings} />}
            >
              Annuler
            </Button>
          </div>
        </div>

        {/* ---------------------------------------------------------------- */}
        {/* Aide latérale                                                   */}
        {/* ---------------------------------------------------------------- */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="space-y-3 rounded-xl border bg-card p-5">
            <h2 className="font-heading text-sm font-semibold">
              Ce qui se passe ensuite
            </h2>
            <ol className="space-y-3 text-xs leading-relaxed text-muted-foreground">
              <li className="flex gap-2">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-brand-muted text-[0.65rem] font-medium text-brand-foreground">
                  1
                </span>
                <span>
                  <span className="block font-medium text-foreground">
                    Validation par BCEF
                  </span>
                  Un administrateur vérifie le contenu et fixe les frais de
                  publication selon votre activité.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-brand-muted text-[0.65rem] font-medium text-brand-foreground">
                  2
                </span>
                <span>
                  <span className="block font-medium text-foreground">
                    Règlement des frais
                  </span>
                  Vous payez par Orange Money depuis « Mes annonces ». Aucun
                  frais n'est dû si l'annonce est rejetée.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="grid size-5 shrink-0 place-items-center rounded-full bg-brand-muted text-[0.65rem] font-medium text-brand-foreground">
                  3
                </span>
                <span>
                  <span className="block font-medium text-foreground">
                    Diffusion
                  </span>
                  L'annonce apparaît dans le catalogue. Les clients ayant réglé
                  leur accès vous joignent directement.
                </span>
              </li>
            </ol>
          </div>

          <div className="space-y-2.5 rounded-xl border bg-card p-5">
            <h2 className="font-heading text-sm font-semibold">Récapitulatif</h2>
            <dl className="space-y-2 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Catégorie</dt>
                <dd className="max-w-40 truncate text-right font-medium">
                  {selectedCategory?.name ?? '—'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Prix</dt>
                <dd className="text-right font-medium">
                  {needsPrice
                    ? form.price
                      ? formatPrice(form.price)
                      : '—'
                    : 'Sur devis'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Photos</dt>
                <dd className="text-right font-medium tabular-nums">
                  {files.length} / {LISTING_IMAGE_RULES.maxFiles}
                </dd>
              </div>
            </dl>
          </div>

          <div className="space-y-2 rounded-xl border border-dashed bg-muted/40 p-4">
            <p className="flex items-center gap-2 text-xs font-medium">
              <CheckIcon className="size-3.5" />
              Bon à savoir
            </p>
            <ul className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
              <li>
                BCEF ne prélève aucune commission sur vos ventes : seuls les
                frais de publication sont dus.
              </li>
              <li>
                La transaction se conclut directement entre vous et l'acheteur.
              </li>
            </ul>
          </div>
        </aside>
      </form>
    </div>
  );
}

export default ListingFormPage;
