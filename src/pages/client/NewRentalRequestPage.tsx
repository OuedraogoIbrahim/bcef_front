/**
 * Dépôt d'une demande de location.
 *
 * ⚠️ `POST /v1/client/rentals/requests` n'existe pas encore. Le formulaire est
 * construit en amont et complet : à la soumission, `clientService` tente
 * réellement l'appel et traduit le 404 en `EndpointNotImplementedError`. Dans
 * ce cas la page ne laisse pas le client sans solution — elle prépare un
 * message WhatsApp ou e-mail reprenant exactement les informations saisies,
 * qui aboutit auprès de l'équipe. Le jour où la route est livrée, seul le
 * bloc de repli devient inutile ; le reste fonctionne tel quel.
 *
 * Les véhicules proposés viennent du catalogue (`type: 'rental'`), les offres
 * de location étant créées exclusivement par l'administration BCEF.
 */

import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CalendarIcon,
  CheckIcon,
  InfoIcon,
  MailIcon,
  MessageCircleIcon,
  SendIcon,
  UserCheckIcon,
} from 'lucide-react';

import { FormField } from '@/components/shared/form-field';
import { PageHeader } from '@/components/shared/page-header';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { Textarea } from '@/components/ui/textarea';
import { useAsync } from '@/hooks/use-async';
import { useAuth } from '@/hooks/use-auth';
import { useSettings } from '@/context/settings-context';
import { getValidationErrors } from '@/lib/api-client';
import {
  formatDate,
  formatPriceWithPeriod,
  mailtoHref,
  toDateInputValue,
  whatsappHref,
} from '@/lib/format';
import { notify } from '@/lib/notify';
import { catalogService } from '@/services/catalog.service';
import {
  clientService,
  EndpointNotImplementedError,
} from '@/services/client.service';
import { paths } from '@/routes/paths';
import type { SelectOption } from '@/types/ui';

/** Aujourd'hui au format attendu par `<input type="date">`. */
const TODAY = toDateInputValue(new Date());

export function NewRentalRequestPage() {
  const { user } = useAuth();
  const { platformName, supportWhatsapp, supportPhone, supportEmail } = useSettings();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  // Un client arrivant depuis une annonce de location la trouve présélectionnée.
  const preselected = searchParams.get('listing');

  const [listingId, setListingId] = useState<number | null>(
    preselected ? Number(preselected) || null : null,
  );
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [needDriver, setNeedDriver] = useState(true);
  const [notes, setNotes] = useState('');
  /** Passe à vrai quand le backend n'a pas encore la route : on propose le repli. */
  const [fallback, setFallback] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const rentals = useAsync(
    (signal) => catalogService.listings({ type: 'rental', per_page: 100 }, signal),
    [],
  );

  const options = useMemo<SelectOption<number>[]>(
    () =>
      (rentals.data?.data ?? []).map((listing) => ({
        value: listing.id,
        label: listing.title,
        description: formatPriceWithPeriod(
          listing.price,
          listing.price_period,
          'XOF',
        ),
      })),
    [rentals.data],
  );

  const selected = useMemo(
    () => (rentals.data?.data ?? []).find((listing) => listing.id === listingId) ?? null,
    [rentals.data, listingId],
  );

  /** Dates cohérentes : début à partir d'aujourd'hui, fin au moins égale au début. */
  const datesValid =
    startDate !== '' && endDate !== '' && endDate >= startDate && startDate >= TODAY;

  const complete = listingId !== null && datesValid;

  /** Message de repli, reprenant la demande telle qu'elle a été saisie. */
  const fallbackBody = [
    'Bonjour, je souhaite réserver un véhicule de location.',
    selected ? `Véhicule : ${selected.title}` : null,
    startDate ? `Du ${formatDate(startDate)} au ${formatDate(endDate)}` : null,
    `Chauffeur : ${needDriver ? 'oui' : 'non'}`,
    notes.trim() ? `Précisions : ${notes.trim()}` : null,
    user ? `Contact : ${user.first_name} ${user.last_name} — ${user.phone}` : null,
  ]
    .filter((line) => line !== null)
    .join('\n');

  const fallbackWhatsapp = whatsappHref(supportWhatsapp || supportPhone, fallbackBody);
  const fallbackMail = mailtoHref(
    supportEmail,
    `[${platformName}] Demande de location`,
  );

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!complete || listingId === null) return;

    setFallback(false);
    setFieldErrors({});
    setIsPending(true);

    try {
      await clientService.createRentalRequest({
        rental_listing_id: listingId,
        start_date: startDate,
        end_date: endDate,
        need_driver: needDriver,
        notes: notes.trim() || undefined,
      });

      notify.success('Votre demande a été transmise.');
      void navigate(paths.clientRentalRequests);
    } catch (cause) {
      if (cause instanceof EndpointNotImplementedError) {
        setFallback(true);
        notify.info('Transmettez votre demande à notre équipe en un clic.');
        return;
      }

      setFieldErrors(getValidationErrors(cause));
      notify.apiError(cause, "La demande n'a pas pu être envoyée.");
    } finally {
      setIsPending(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nouvelle demande de location"
        description="Indiquez le véhicule souhaité et vos dates : notre équipe vous confirme la disponibilité."
      />

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <form noValidate onSubmit={(event) => void handleSubmit(event)} className="min-w-0">
          <FieldGroup>
            <FormField
              label="Véhicule souhaité"
              required
              description="Les véhicules de location sont proposés par BCEF et ses partenaires."
              error={fieldErrors.rental_listing_id}
            >
              {(control) => (
                <SearchableSelect<number>
                  id={control.id}
                  options={options}
                  value={listingId}
                  onValueChange={setListingId}
                  placeholder={
                    rentals.isLoading ? 'Chargement…' : 'Choisir un véhicule'
                  }
                  emptyMessage="Aucun véhicule de location disponible."
                  disabled={rentals.isLoading}
                  invalid={Boolean(fieldErrors.rental_listing_id)}
                  aria-describedby={control['aria-describedby']}
                />
              )}
            </FormField>

            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                label="Date de début"
                required
                error={fieldErrors.start_date}
              >
                {(control) => (
                  <Input
                    {...control}
                    type="date"
                    min={TODAY}
                    value={startDate}
                    onChange={(event) => {
                      const value = event.target.value;
                      setStartDate(value);
                      // Une fin devenue antérieure au début n'a plus de sens.
                      if (endDate && endDate < value) setEndDate(value);
                    }}
                  />
                )}
              </FormField>

              <FormField
                label="Date de fin"
                required
                error={fieldErrors.end_date}
              >
                {(control) => (
                  <Input
                    {...control}
                    type="date"
                    min={startDate || TODAY}
                    value={endDate}
                    onChange={(event) => setEndDate(event.target.value)}
                  />
                )}
              </FormField>
            </div>

            <div className="flex items-start gap-3 rounded-xl border bg-card p-4">
              <Checkbox
                id="need-driver"
                checked={needDriver}
                onCheckedChange={(checked) => setNeedDriver(checked)}
              />
              <div className="space-y-0.5">
                <Label htmlFor="need-driver" className="text-sm font-medium">
                  Avec chauffeur
                </Label>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Un chauffeur professionnel vérifié conduit le véhicule pendant
                  toute la durée de la mission.
                </p>
              </div>
            </div>

            <FormField
              label="Précisions"
              description="Trajet prévu, horaires, ville de prise en charge, besoins particuliers."
              error={fieldErrors.notes}
            >
              {(control) => (
                <Textarea
                  {...control}
                  rows={5}
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="Ex. prise en charge à l'aéroport de Ouagadougou à 8h…"
                />
              )}
            </FormField>

            <Button type="submit" size="lg" disabled={!complete || isPending}>
              <span style={{ display: 'contents' }}>
                {isPending ? <Spinner /> : <SendIcon />}
              </span>
              <span>Envoyer ma demande</span>
            </Button>
          </FieldGroup>
        </form>

        {/* ---------------------------------------------------------------- */}
        {/* Récapitulatif et repli                                          */}
        {/* ---------------------------------------------------------------- */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          {fallback ? (
            <div className="space-y-3 rounded-xl border border-brand/25 bg-brand-muted/50 p-5">
              <h2 className="flex items-center gap-2 font-heading text-sm font-semibold">
                <InfoIcon className="size-4" />
                Transmettez votre demande
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                L'enregistrement en ligne des demandes arrive prochainement. En
                attendant, ce bouton prépare un message contenant exactement les
                informations saisies — notre équipe vous répond dans la journée
                ouvrée.
              </p>
              <div className="flex flex-col gap-2">
                {fallbackWhatsapp ? (
                  <Button
                    size="sm"
                    nativeButton={false}
                    render={
                      <a href={fallbackWhatsapp} target="_blank" rel="noreferrer" />
                    }
                  >
                    <MessageCircleIcon />
                    Envoyer par WhatsApp
                  </Button>
                ) : null}
                {fallbackMail ? (
                  <Button
                    variant="outline"
                    size="sm"
                    nativeButton={false}
                    render={<a href={fallbackMail} />}
                  >
                    <MailIcon />
                    Envoyer par e-mail
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="space-y-4 rounded-xl border bg-card p-5">
            <h2 className="font-heading text-sm font-semibold">
              Récapitulatif
            </h2>

            <dl className="space-y-2.5 text-sm">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Véhicule</dt>
                <dd className="max-w-40 truncate text-right font-medium">
                  {selected?.title ?? '—'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Tarif indicatif</dt>
                <dd className="text-right font-medium">
                  {selected
                    ? formatPriceWithPeriod(selected.price, selected.price_period)
                    : '—'}
                </dd>
              </div>
              <Separator />
              <div className="flex items-start justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Période</dt>
                <dd className="text-right font-medium">
                  {startDate && endDate
                    ? `${formatDate(startDate)} → ${formatDate(endDate)}`
                    : '—'}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-xs text-muted-foreground">Chauffeur</dt>
                <dd className="text-right font-medium">
                  {needDriver ? 'Oui' : 'Non'}
                </dd>
              </div>
            </dl>

            {selected ? (
              <Button
                variant="ghost"
                size="sm"
                className="w-full"
                render={<Link to={paths.listing(selected.id)} />}
              >
                Voir la fiche du véhicule
              </Button>
            ) : null}
          </div>

          <Alert>
            <UserCheckIcon />
            <AlertTitle>Confirmation par notre équipe</AlertTitle>
            <AlertDescription>
              Le tarif affiché est indicatif. Le prix définitif, le chauffeur
              affecté et les modalités de prise en charge sont confirmés avant
              tout engagement.
            </AlertDescription>
          </Alert>

          <div className="space-y-2 rounded-xl border border-dashed bg-muted/40 p-4">
            <p className="flex items-center gap-2 text-xs font-medium">
              <CalendarIcon className="size-3.5" />
              Bon à savoir
            </p>
            <ul className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
              <li className="flex gap-1.5">
                <CheckIcon className="mt-0.5 size-3 shrink-0" />
                Aucun paiement n'est demandé sur la plateforme pour une location.
              </li>
              <li className="flex gap-1.5">
                <CheckIcon className="mt-0.5 size-3 shrink-0" />
                Les réservations se règlent directement avec BCEF ou le
                partenaire.
              </li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default NewRentalRequestPage;
