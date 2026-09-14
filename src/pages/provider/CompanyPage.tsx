/**
 * Profil entreprise du fournisseur.
 *
 * C'est la fiche que voit un client ayant réglé son accès à vie : nom
 * commercial, contacts, ville. Elle est donc au cœur de la promesse de mise en
 * relation — un contact manquant, et la mise en relation échoue.
 *
 * ⚠️ Le backend distingue création et mise à jour :
 *   — `POST /v1/provider/company` la première fois ;
 *   — `PUT /v1/provider/company` ensuite.
 * `GET /v1/provider/company` renvoie `null` tant qu'aucune entreprise n'existe,
 * ce qui sert de discriminant.
 *
 * Le logo suit la convention n° 1 : route dédiée en `multipart/form-data`
 * (`POST /v1/provider/company/logo`), donc envoyé séparément du formulaire.
 */

import { useEffect, useRef, useState } from 'react';
import {
  BuildingIcon,
  ImageIcon,
  InfoIcon,
  MessageCircleIcon,
  PhoneIcon,
  SaveIcon,
  UploadIcon,
} from 'lucide-react';

import { FormField } from '@/components/shared/form-field';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useAsync } from '@/hooks/use-async';
import { getValidationErrors, storageUrl } from '@/lib/api-client';
import { CITY_OPTIONS } from '@/lib/constants';
import { formatPhone, whatsappHref } from '@/lib/format';
import { notify } from '@/lib/notify';
import { providerService } from '@/services/provider.service';
import type { CompanyPayload } from '@/services/provider.service';

/** Logo : 2 Mo suffisent pour une image affichée en vignette. */
const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const LOGO_ACCEPT = 'image/jpeg,image/png,image/webp';

interface FormState {
  company_name: string;
  email: string;
  contact_1: string;
  contact_2: string;
  whatsapp_contact: string;
  address: string;
  city: string;
  description: string;
}

const EMPTY_FORM: FormState = {
  company_name: '',
  email: '',
  contact_1: '',
  contact_2: '',
  whatsapp_contact: '',
  address: '',
  city: '',
  description: '',
};

export function CompanyPage() {
  const fileInput = useRef<HTMLInputElement>(null);

  const request = useAsync(() => providerService.company(), []);
  const company = request.data;

  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  // Hydratation depuis le backend : `null` signifie « pas encore créée ».
  useEffect(() => {
    if (!company) return;

    setForm({
      company_name: company.company_name ?? '',
      email: company.email ?? '',
      contact_1: company.contact_1 ?? '',
      contact_2: company.contact_2 ?? '',
      whatsapp_contact: company.whatsapp_contact ?? '',
      address: company.address ?? '',
      city: company.city ?? '',
      description: company.description ?? '',
    });
  }, [company]);

  const update =
    <K extends keyof FormState>(key: K) =>
    (value: FormState[K]) =>
      setForm((previous) => ({ ...previous, [key]: value }));

  const complete =
    form.company_name.trim().length > 0 && form.contact_1.trim().length > 0;

  /** `null` plutôt que chaîne vide : le backend attend des champs absents. */
  const buildPayload = (): CompanyPayload => ({
    company_name: form.company_name.trim(),
    email: form.email.trim() || null,
    contact_1: form.contact_1.trim(),
    contact_2: form.contact_2.trim() || null,
    whatsapp_contact: form.whatsapp_contact.trim() || null,
    address: form.address.trim() || null,
    city: form.city.trim() || null,
    description: form.description.trim() || null,
  });

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!complete) return;

    setFieldErrors({});
    setIsSaving(true);

    try {
      const saved = company
        ? await providerService.updateCompany(buildPayload())
        : await providerService.createCompany(buildPayload());

      request.setData(saved);
      notify.success(
        company ? 'Profil entreprise mis à jour.' : 'Profil entreprise créé.',
      );
    } catch (cause) {
      setFieldErrors(getValidationErrors(cause));
      notify.apiError(cause, "Le profil entreprise n'a pas pu être enregistré.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogoChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Réinitialisé tout de suite : rechoisir le même fichier après un échec
    // doit redéclencher l'événement.
    event.target.value = '';
    if (!file) return;

    if (file.size > LOGO_MAX_BYTES) {
      notify.error('Image trop volumineuse (2 Mo maximum).');
      return;
    }

    setIsUploading(true);

    try {
      const saved = await providerService.uploadCompanyLogo(file);
      request.setData(saved);
      notify.success('Logo mis à jour.');
    } catch (cause) {
      notify.apiError(cause, "Le logo n'a pas pu être envoyé.");
    } finally {
      setIsUploading(false);
    }
  };

  if (request.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-64" />
        <div className="space-y-5 rounded-xl border bg-card p-6">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  // Une erreur de chargement bloque la création : on ne sait pas si une
  // entreprise existe déjà, donc on ne sait pas quelle route appeler.
  if (request.error) {
    return (
      <EmptyState
        title="Chargement impossible"
        description={request.error}
        icon={BuildingIcon}
        action={
          <Button variant="outline" onClick={() => void request.reload()}>
            Réessayer
          </Button>
        }
      />
    );
  }

  const logoUrl = company?.logo ? storageUrl(company.logo) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Profil entreprise"
        description="Les coordonnées que les clients ayant réglé leur accès utilisent pour vous joindre."
      />

      {company ? null : (
        <Alert>
          <InfoIcon />
          <AlertTitle>Profil entreprise non renseigné</AlertTitle>
          <AlertDescription>
            Sans nom commercial ni contact, un client ne peut pas vous joindre
            même après avoir réglé son accès. Complétez cette fiche avant de
            déposer vos annonces.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <form
          noValidate
          onSubmit={(event) => void handleSubmit(event)}
          className="min-w-0 space-y-6"
        >
          {/* ---------------------------------------------------------------- */}
          {/* Identité commerciale                                            */}
          {/* ---------------------------------------------------------------- */}
          <section className="space-y-5 rounded-xl border bg-card p-6">
            <div className="space-y-1">
              <h2 className="font-heading text-base font-semibold">
                Identité commerciale
              </h2>
              <p className="text-xs text-muted-foreground">
                Le nom affiché sur vos annonces et dans les résultats de
                recherche.
              </p>
            </div>

            <Separator />

            <FieldGroup>
              <FormField
                label="Nom commercial"
                required
                error={fieldErrors.company_name}
              >
                {(control) => (
                  <Input
                    {...control}
                    value={form.company_name}
                    onChange={(event) =>
                      update('company_name')(event.target.value)
                    }
                    placeholder="Ex. Garage Kaboré & Fils"
                    disabled={isSaving}
                  />
                )}
              </FormField>

              <FormField
                label="Présentation"
                description="Votre activité en quelques lignes : ancienneté, spécialités, zone couverte."
                error={fieldErrors.description}
              >
                {(control) => (
                  <Textarea
                    {...control}
                    rows={5}
                    value={form.description}
                    onChange={(event) =>
                      update('description')(event.target.value)
                    }
                    placeholder="Concessionnaire de véhicules d'occasion depuis 2012, spécialisé en pick-up et 4x4…"
                    disabled={isSaving}
                  />
                )}
              </FormField>
            </FieldGroup>
          </section>

          {/* ---------------------------------------------------------------- */}
          {/* Contacts                                                        */}
          {/* ---------------------------------------------------------------- */}
          <section className="space-y-5 rounded-xl border bg-card p-6">
            <div className="space-y-1">
              <h2 className="font-heading text-base font-semibold">
                Coordonnées
              </h2>
              <p className="text-xs text-muted-foreground">
                Elles restent masquées pour les visiteurs et n'apparaissent
                qu'aux clients ayant réglé leur accès à vie.
              </p>
            </div>

            <Separator />

            <FieldGroup>
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField
                  label="Téléphone principal"
                  required
                  description="Le numéro que les clients appellent en premier."
                  error={fieldErrors.contact_1}
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="tel"
                      value={form.contact_1}
                      onChange={(event) =>
                        update('contact_1')(event.target.value)
                      }
                      placeholder="70 00 00 00"
                      autoComplete="tel"
                      disabled={isSaving}
                    />
                  )}
                </FormField>

                <FormField
                  label="Téléphone secondaire"
                  error={fieldErrors.contact_2}
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="tel"
                      value={form.contact_2}
                      onChange={(event) =>
                        update('contact_2')(event.target.value)
                      }
                      placeholder="Optionnel"
                      disabled={isSaving}
                    />
                  )}
                </FormField>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <FormField
                  label="WhatsApp"
                  description="Beaucoup de clients préfèrent écrire avant d'appeler."
                  error={fieldErrors.whatsapp_contact}
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="tel"
                      value={form.whatsapp_contact}
                      onChange={(event) =>
                        update('whatsapp_contact')(event.target.value)
                      }
                      placeholder="70 00 00 00"
                      disabled={isSaving}
                    />
                  )}
                </FormField>

                <FormField label="E-mail professionnel" error={fieldErrors.email}>
                  {(control) => (
                    <Input
                      {...control}
                      type="email"
                      value={form.email}
                      onChange={(event) => update('email')(event.target.value)}
                      placeholder="contact@monentreprise.bf"
                      autoComplete="email"
                      disabled={isSaving}
                    />
                  )}
                </FormField>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="Ville" error={fieldErrors.city}>
                  {(control) => (
                    <SearchableSelect<string>
                      id={control.id}
                      options={CITY_OPTIONS}
                      value={form.city || null}
                      onValueChange={(next) => update('city')(next ?? '')}
                      placeholder="Choisir une ville"
                      emptyMessage="Aucune ville trouvée."
                      clearable
                      disabled={isSaving}
                      invalid={Boolean(fieldErrors.city)}
                      aria-describedby={control['aria-describedby']}
                    />
                  )}
                </FormField>

                <FormField
                  label="Adresse"
                  description="Quartier, secteur ou point de repère."
                  error={fieldErrors.address}
                >
                  {(control) => (
                    <Input
                      {...control}
                      value={form.address}
                      onChange={(event) => update('address')(event.target.value)}
                      placeholder="Secteur 15, non loin du marché"
                      disabled={isSaving}
                    />
                  )}
                </FormField>
              </div>
            </FieldGroup>
          </section>

          <Button type="submit" size="lg" disabled={!complete || isSaving}>
            <span style={{ display: 'contents' }}>
              {isSaving ? <Spinner /> : <SaveIcon />}
            </span>
            <span>{company ? 'Enregistrer les modifications' : 'Créer mon profil'}</span>
          </Button>
        </form>

        {/* ------------------------------------------------------------------ */}
        {/* Logo et aperçu                                                    */}
        {/* ------------------------------------------------------------------ */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="space-y-4 rounded-xl border bg-card p-5 text-center">
            <div className="mx-auto grid size-24 place-items-center overflow-hidden rounded-xl border bg-muted">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt=""
                  className="size-full object-cover"
                />
              ) : (
                <ImageIcon className="size-7 text-muted-foreground" />
              )}
            </div>

            <div className="space-y-0.5">
              <p className="font-heading text-sm font-semibold">
                {form.company_name || 'Votre entreprise'}
              </p>
              <p className="text-xs text-muted-foreground">
                {form.city || 'Ville non renseignée'}
              </p>
            </div>

            <input
              ref={fileInput}
              type="file"
              accept={LOGO_ACCEPT}
              hidden
              onChange={(event) => void handleLogoChange(event)}
            />

            <Button
              variant="outline"
              size="sm"
              className="w-full"
              disabled={isUploading || !company}
              onClick={() => fileInput.current?.click()}
            >
              <span style={{ display: 'contents' }}>
                {isUploading ? <Spinner /> : <UploadIcon />}
              </span>
              <span>{logoUrl ? 'Changer le logo' : 'Ajouter un logo'}</span>
            </Button>

            <p className="text-xs text-muted-foreground">
              {company
                ? 'JPG, PNG ou WebP — 2 Mo maximum.'
                : 'Créez d\'abord votre profil pour pouvoir envoyer un logo.'}
            </p>
          </div>

          {/* Aperçu de ce que verra le client ------------------------------- */}
          <div className="space-y-3 rounded-xl border bg-card p-5">
            <h2 className="font-heading text-sm font-semibold">
              Vu par un client débloqué
            </h2>
            <ul className="space-y-2 text-sm">
              <li className="flex items-center gap-2">
                <PhoneIcon className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="font-medium">
                  {form.contact_1 ? formatPhone(form.contact_1) : '— à renseigner'}
                </span>
              </li>
              {form.contact_2 ? (
                <li className="flex items-center gap-2">
                  <PhoneIcon className="size-3.5 shrink-0 text-muted-foreground" />
                  <span>{formatPhone(form.contact_2)}</span>
                </li>
              ) : null}
              {form.whatsapp_contact ? (
                <li className="flex items-center gap-2">
                  <MessageCircleIcon className="size-3.5 shrink-0 text-muted-foreground" />
                  <a
                    href={whatsappHref(form.whatsapp_contact) ?? undefined}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:underline"
                  >
                    {formatPhone(form.whatsapp_contact)}
                  </a>
                </li>
              ) : null}
            </ul>
            <p className="text-xs leading-relaxed text-muted-foreground">
              BCEF ne prend aucune commission : la négociation et le paiement se
              font directement entre vous et le client.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default CompanyPage;
