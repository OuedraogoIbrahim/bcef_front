/**
 * Paiements.
 *
 * Deux flux se croisent ici : les frais de publication réglés par les
 * fournisseurs et l'accès à vie payé une seule fois par les clients. Tant que
 * la passerelle Orange Money est inactive, l'admin saisit lui-même les
 * versements reçus, joint la preuve, puis les confirme — c'est la confirmation
 * qui débloque l'annonce ou les coordonnées.
 *
 * ⚠️ Un paiement enregistré naît `pending` : rien n'est débloqué avant
 * `PATCH /v1/admin/payments/{id}/confirm`.
 * ⚠️ La preuve s'envoie sur une route séparée
 * (`POST /v1/admin/payments/{id}/proof`, champ `proof`, 5 Mo maximum).
 * ⚠️ `transaction_reference` est unique côté base : un doublon revient en 422.
 */

import { useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  BanknoteIcon,
  CheckIcon,
  DownloadIcon,
  ExternalLinkIcon,
  PaperclipIcon,
  PlusIcon,
  XIcon,
} from 'lucide-react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataPagination } from '@/components/shared/data-pagination';
import { EmptyState } from '@/components/shared/empty-state';
import { FormField } from '@/components/shared/form-field';
import { PageHeader } from '@/components/shared/page-header';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { StatCard } from '@/components/shared/stat-card';
import { StatusBadge } from '@/components/shared/status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useSettings } from '@/context/settings-context';
import { useAsync } from '@/hooks/use-async';
import { getValidationErrors, storageUrl } from '@/lib/api-client';
import {
  DEFAULT_PER_PAGE,
  LISTING_STATUS_META,
  PAYMENT_STATUS_META,
  PAYMENT_TYPE_LABEL,
} from '@/lib/constants';
import { formatDate, formatPrice, fullName } from '@/lib/format';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import { paths } from '@/routes/paths';
import { toRoleSlugs } from '@/types/auth';
import type { Payment, PaymentStatus, PaymentType } from '@/types/models';
import type { SelectOption } from '@/types/ui';

/** Taille du lot de comptes proposés au filtre et à la saisie. */
const PICKER_SIZE = 100;

const PROOF_ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';
const PROOF_MAX_BYTES = 5 * 1024 * 1024;

const TYPE_OPTIONS: SelectOption<string>[] = (
  Object.keys(PAYMENT_TYPE_LABEL) as PaymentType[]
).map((value) => ({ value, label: PAYMENT_TYPE_LABEL[value] }));

const STATUS_OPTIONS: SelectOption<string>[] = (
  Object.keys(PAYMENT_STATUS_META) as PaymentStatus[]
).map((value) => ({ value, label: PAYMENT_STATUS_META[value].label }));

/**
 * Moyens de paiement proposés. Le backend accepte n'importe quelle chaîne :
 * cette liste garde simplement l'historique cohérent avec ce qu'écrivent les
 * espaces client et fournisseur (`orange_money`, `manual_transfer`).
 */
const METHOD_OPTIONS: SelectOption<string>[] = [
  { value: 'orange_money', label: 'Orange Money' },
  { value: 'moov_money', label: 'Moov Money' },
  { value: 'manual_transfer', label: 'Virement ou dépôt' },
  { value: 'cash', label: 'Espèces' },
];

interface FormState {
  user_id: number | null;
  listing_id: number | null;
  type: PaymentType | null;
  amount: string;
  payment_method: string | null;
  transaction_reference: string;
  admin_notes: string;
}

const EMPTY_FORM: FormState = {
  user_id: null,
  listing_id: null,
  type: 'client_lifetime_access',
  amount: '',
  payment_method: 'orange_money',
  transaction_reference: '',
  admin_notes: '',
};

function methodLabel(value?: string | null): string {
  if (!value) return '—';
  const known = METHOD_OPTIONS.find((option) => option.value === value);
  return known ? known.label : value;
}

function TableSkeleton() {
  return (
    <div className="space-y-2 rounded-xl border bg-card p-4">
      {Array.from({ length: 8 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 py-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-5 w-36 rounded-full" />
          <Skeleton className="h-4 w-24" />
          <Skeleton className="ml-auto h-5 w-24 rounded-full" />
          <Skeleton className="h-8 w-28" />
        </div>
      ))}
    </div>
  );
}

export function PaymentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);

  // `.some()` valide l'appartenance à la liste, mais ne rétrécit pas le type :
  // le cast reprend la garantie que le filtre vient bien de nos options.
  const typeParam = searchParams.get('type');
  const type = TYPE_OPTIONS.some((option) => option.value === typeParam)
    ? (typeParam as PaymentType)
    : null;

  const statusParam = searchParams.get('status');
  const status = STATUS_OPTIONS.some((option) => option.value === statusParam)
    ? (statusParam as PaymentStatus)
    : null;

  const userIdParam = Number(searchParams.get('user_id'));
  const userId = Number.isFinite(userIdParam) && userIdParam > 0 ? userIdParam : null;

  const dateFrom = searchParams.get('date_from') ?? '';
  const dateTo = searchParams.get('date_to') ?? '';

  const request = useAsync(
    () =>
      adminService.payments({
        page,
        per_page: DEFAULT_PER_PAGE,
        ...(type ? { type } : {}),
        ...(status ? { status } : {}),
        ...(userId ? { user_id: userId } : {}),
        ...(dateFrom ? { date_from: dateFrom } : {}),
        ...(dateTo ? { date_to: dateTo } : {}),
      }),
    [page, type, status, userId, dateFrom, dateTo],
  );

  const { clientLifetimeAccessFee } = useSettings();

  const usersRequest = useAsync(
    () => adminService.users({ per_page: PICKER_SIZE }),
    [],
  );

  const clientsRequest = useAsync(
    () => adminService.users({ role: 'client', per_page: PICKER_SIZE }),
    [],
  );

  const listingsRequest = useAsync(
    () => adminService.listings({ per_page: PICKER_SIZE }),
    [],
  );

  /* --- Saisie manuelle ---------------------------------------------------- */
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [formErrors, setFormErrors] = useState<Record<string, string[]>>({});
  const [isSaving, setIsSaving] = useState(false);

  /* --- Preuve ------------------------------------------------------------- */
  const proofInput = useRef<HTMLInputElement>(null);
  const [proofTarget, setProofTarget] = useState<Payment | null>(null);
  const [uploadingId, setUploadingId] = useState<number | null>(null);

  /* --- Confirmation ------------------------------------------------------- */
  const [toConfirm, setToConfirm] = useState<Payment | null>(null);

  /* --- Annulation --------------------------------------------------------- */
  const [toCancel, setToCancel] = useState<Payment | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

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

  const resetFilters = () =>
    updateParams({
      type: null,
      status: null,
      user_id: null,
      date_from: null,
      date_to: null,
    });

  const update =
    <K extends keyof FormState>(key: K) =>
    (value: FormState[K]) =>
      setForm((previous) => ({ ...previous, [key]: value }));

  const userOptions: SelectOption<number>[] = (usersRequest.data?.data ?? []).map(
    (user) => ({
      value: user.id,
      label: fullName(user),
      description: user.email,
    }),
  );

  // Seuls les clients qui n'ont PAS encore l'accès à vie
  const clientUsers = (
    clientsRequest.data?.data?.length
      ? clientsRequest.data.data
      : (usersRequest.data?.data ?? []).filter((u) => {
          const slugs = toRoleSlugs(u.roles);
          return slugs.includes('client') || slugs.length === 0;
        })
  ).filter((user) => !user.has_lifetime_access);

  const clientOptions: SelectOption<number>[] = clientUsers.map((user) => ({
    value: user.id,
    label: fullName(user),
    description: `${user.email}${user.phone ? ` • ${user.phone}` : ''}`,
  }));

  // Seules les annonces qui ne sont PAS publiées
  const listingOptions: SelectOption<number>[] = (listingsRequest.data?.data ?? [])
    .filter((listing) => listing.status !== 'published')
    .map((listing) => {
      const owner = listing.user ? fullName(listing.user) : `Vendeur #${listing.user_id}`;
      const statusMeta = LISTING_STATUS_META[listing.status];
      const feeText = listing.publication_fee
        ? ` • Frais: ${formatPrice(listing.publication_fee)}`
        : '';
      return {
        value: listing.id,
        label: `${listing.title} (#${listing.id})`,
        description: `${owner} • ${statusMeta?.label ?? listing.status}${feeText}`,
      };
    });

  const handleTypeChange = (nextType: PaymentType | null) => {
    setForm((prev) => {
      if (nextType === 'client_lifetime_access') {
        return {
          ...prev,
          type: nextType,
          listing_id: null,
          user_id: null,
          amount: clientLifetimeAccessFee ? String(clientLifetimeAccessFee) : prev.amount,
        };
      }
      if (nextType === 'provider_publication_fee') {
        return {
          ...prev,
          type: nextType,
          listing_id: null,
          user_id: null,
          amount: '',
        };
      }
      return { ...prev, type: nextType };
    });
  };

  const handleListingChange = (listingId: number | null) => {
    const selected = (listingsRequest.data?.data ?? []).find((l) => l.id === listingId);
    setForm((prev) => ({
      ...prev,
      listing_id: listingId,
      user_id: selected?.user_id ?? null,
      amount: selected?.publication_fee ? String(Number(selected.publication_fee)) : prev.amount,
    }));
  };

  const openCreate = () => {
    setForm({
      ...EMPTY_FORM,
      type: 'client_lifetime_access',
      amount: clientLifetimeAccessFee ? String(clientLifetimeAccessFee) : '',
    });
    setFormErrors({});
    setIsFormOpen(true);
  };

  const isFormValid =
    form.type !== null &&
    form.payment_method !== null &&
    Number(form.amount) > 0 &&
    (form.type === 'client_lifetime_access' ? form.user_id !== null : form.listing_id !== null);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isFormValid || isSaving) return;

    setFormErrors({});
    setIsSaving(true);

    try {
      const created = await adminService.recordPayment({
        user_id: form.user_id as number,
        listing_id: form.type === 'provider_publication_fee' ? form.listing_id : null,
        type: form.type as PaymentType,
        amount: Number(form.amount),
        payment_method: form.payment_method as string,
        ...(form.transaction_reference.trim()
          ? { transaction_reference: form.transaction_reference.trim() }
          : {}),
        ...(form.admin_notes.trim() ? { admin_notes: form.admin_notes.trim() } : {}),
      });

      setIsFormOpen(false);
      await Promise.all([
        request.reload(),
        clientsRequest.reload(),
        listingsRequest.reload(),
      ]);

      notify.success('Paiement enregistré.', {
        description:
          'Joignez la preuve puis confirmez-le pour débloquer l’accès ou l’annonce.',
      });

      // La preuve part sur une route séparée : on enchaîne directement.
      setProofTarget(created);
      window.setTimeout(() => proofInput.current?.click(), 0);
    } catch (cause) {
      setFormErrors(getValidationErrors(cause));
      notify.apiError(cause, "Le paiement n'a pas pu être enregistré.");
    } finally {
      setIsSaving(false);
    }
  };

  const pickProof = (payment: Payment) => {
    setProofTarget(payment);
    proofInput.current?.click();
  };

  const handleProofChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Réinitialisé tout de suite : rechoisir le même fichier après un échec
    // doit redéclencher l'événement.
    event.target.value = '';

    const target = proofTarget;
    setProofTarget(null);
    if (!file || !target) return;

    if (file.size > PROOF_MAX_BYTES) {
      notify.error('Fichier trop volumineux (5 Mo maximum).');
      return;
    }

    setUploadingId(target.id);

    try {
      await adminService.uploadPaymentProof(target.id, file);
      await request.reload();
      notify.success('Preuve enregistrée.');
    } catch (cause) {
      notify.apiError(cause, "La preuve n'a pas pu être envoyée.");
    } finally {
      setUploadingId(null);
    }
  };

  const handleConfirm = async () => {
    if (!toConfirm) return;

    try {
      await adminService.confirmPayment(toConfirm.id);
      notify.success('Paiement confirmé.');

      setToConfirm(null);
      await Promise.all([
        request.reload(),
        clientsRequest.reload(),
        listingsRequest.reload(),
      ]);
    } catch (cause) {
      notify.apiError(cause, 'Impossible de confirmer ce paiement.');
    }
  };

  const handleCancel = async () => {
    if (!toCancel) return;

    setIsCancelling(true);
    try {
      await adminService.cancelPayment(
        toCancel.id,
        cancelReason.trim() || undefined,
      );
      notify.success('Paiement annulé.');
      setToCancel(null);
      setCancelReason('');
      await request.reload();
    } catch (cause) {
      notify.apiError(cause, "L'annulation du paiement a échoué.");
    } finally {
      setIsCancelling(false);
    }
  };

  const payments = request.data?.data ?? [];
  const hasFilters =
    type !== null || status !== null || userId !== null || dateFrom !== '' || dateTo !== '';

  const pendingCount = payments.filter(
    (payment) => payment.status === 'pending',
  ).length;

  const confirmedTotal = payments
    .filter((payment) => payment.status === 'completed')
    .reduce((sum, payment) => sum + Number(payment.amount), 0);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          request.data ? (
            <Badge variant="secondary">{request.data.total} paiement(s)</Badge>
          ) : null
        }
        title="Paiements"
        description="Frais de publication des fournisseurs et accès à vie des clients."
        actions={
          <Button onClick={openCreate}>
            <PlusIcon />
            Enregistrer un paiement
          </Button>
        }
      />

      {/* Entrée fichier partagée par toutes les lignes. */}
      <input
        ref={proofInput}
        type="file"
        accept={PROOF_ACCEPT}
        hidden
        onChange={(event) => void handleProofChange(event)}
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Sur cette page"
          value={String(payments.length)}
          hint={request.data ? `${request.data.total} au total` : undefined}
          icon={BanknoteIcon}
        />
        <StatCard
          label="En attente de confirmation"
          value={String(pendingCount)}
          hint="Rien n'est débloqué tant qu'ils ne sont pas confirmés"
          icon={PaperclipIcon}
          tone={pendingCount > 0 ? 'warning' : 'neutral'}
        />
        <StatCard
          label="Confirmés sur cette page"
          value={formatPrice(confirmedTotal)}
          hint="Montant cumulé"
          icon={CheckIcon}
          tone="success"
        />
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Filtres                                                           */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
        <div className="w-52">
          <SearchableSelect<string>
            options={TYPE_OPTIONS}
            value={type}
            onValueChange={(next) => updateParams({ type: next })}
            placeholder="Tous les types"
            emptyMessage="Aucun type."
            clearable
            aria-label="Filtrer par type"
          />
        </div>

        <div className="w-48">
          <SearchableSelect<string>
            options={STATUS_OPTIONS}
            value={status}
            onValueChange={(next) => updateParams({ status: next })}
            placeholder="Tous les états"
            emptyMessage="Aucun état."
            clearable
            aria-label="Filtrer par état"
          />
        </div>

        <div className="w-60">
          <SearchableSelect<number>
            options={userOptions}
            value={userId}
            onValueChange={(next) =>
              updateParams({ user_id: next === null ? null : String(next) })
            }
            placeholder="Tous les comptes"
            emptyMessage="Aucun compte."
            disabled={usersRequest.isLoading}
            clearable
            aria-label="Filtrer par compte"
          />
        </div>

        <div className="flex items-center gap-2">
          <Input
            type="date"
            value={dateFrom}
            onChange={(event) => updateParams({ date_from: event.target.value })}
            className="w-40"
            aria-label="Date de début"
          />
          <span className="text-sm text-muted-foreground">au</span>
          <Input
            type="date"
            value={dateTo}
            min={dateFrom || undefined}
            onChange={(event) => updateParams({ date_to: event.target.value })}
            className="w-40"
            aria-label="Date de fin"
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
          icon={BanknoteIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      ) : payments.length === 0 ? (
        <EmptyState
          title="Aucun paiement"
          description={
            hasFilters
              ? 'Aucun paiement ne correspond à ces critères.'
              : 'Aucun versement enregistré pour le moment.'
          }
          icon={BanknoteIcon}
          action={
            hasFilters ? (
              <Button variant="outline" onClick={resetFilters}>
                Réinitialiser les filtres
              </Button>
            ) : (
              <Button onClick={openCreate}>
                <PlusIcon />
                Enregistrer un paiement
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
                  <TableHead>Motif</TableHead>
                  <TableHead>Montant</TableHead>
                  <TableHead>Moyen</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>État</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((payment) => {
                  const proofUrl = storageUrl(payment.proof_file_path);

                  return (
                    <TableRow key={payment.id}>
                      <TableCell>
                        <div className="min-w-0">
                          <span className="block truncate font-medium">
                            {payment.user
                              ? fullName(payment.user)
                              : `Compte #${payment.user_id}`}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {payment.user?.email ?? `Paiement #${payment.id}`}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="min-w-0">
                          <span className="block text-sm">
                            {PAYMENT_TYPE_LABEL[payment.type]}
                          </span>
                          {payment.listing ? (
                            <Link
                              to={paths.listing(payment.listing.id)}
                              className="flex items-center gap-1 truncate text-xs text-muted-foreground hover:text-foreground"
                            >
                              <ExternalLinkIcon className="size-3 shrink-0" />
                              <span className="truncate">{payment.listing.title}</span>
                            </Link>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="font-medium tabular-nums">
                        {formatPrice(payment.amount, payment.currency)}
                      </TableCell>
                      <TableCell>
                        <div className="min-w-0">
                          <span className="block text-sm">
                            {methodLabel(payment.payment_method)}
                          </span>
                          {payment.transaction_reference ? (
                            <span className="block truncate font-mono text-xs text-muted-foreground">
                              {payment.transaction_reference}
                            </span>
                          ) : null}
                          {payment.is_manual ? (
                            <Badge variant="outline" className="mt-1 text-[0.7rem]">
                              Saisi manuellement
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(payment.paid_at ?? payment.created_at)}
                      </TableCell>
                      <TableCell>
                        <StatusBadge kind="payment" status={payment.status} />
                        {payment.admin_notes ? (
                          <span
                            className="mt-1 block max-w-[200px] truncate text-[0.7rem] text-muted-foreground"
                            title={payment.admin_notes}
                          >
                            {payment.admin_notes}
                          </span>
                        ) : null}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          {proofUrl ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Voir la preuve"
                              render={
                                <a href={proofUrl} target="_blank" rel="noreferrer" />
                              }
                              nativeButton={false}
                            >
                              <DownloadIcon />
                            </Button>
                          ) : null}

                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Joindre une preuve"
                            disabled={uploadingId === payment.id}
                            onClick={() => pickProof(payment)}
                          >
                            {uploadingId === payment.id ? (
                              <Spinner />
                            ) : (
                              <PaperclipIcon />
                            )}
                          </Button>

                          {payment.status === 'pending' ? (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                                onClick={() => {
                                  setCancelReason('');
                                  setToCancel(payment);
                                }}
                              >
                                <XIcon />
                                Annuler
                              </Button>
                              <Button size="sm" onClick={() => setToConfirm(payment)}>
                                <CheckIcon />
                                Confirmer
                              </Button>
                            </>
                          ) : null}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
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
              itemLabel="paiements"
            />
          ) : null}
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Saisie manuelle                                                   */}
      {/* ------------------------------------------------------------------ */}
      <Dialog open={isFormOpen} onOpenChange={setIsFormOpen}>
        <DialogContent className="sm:max-w-lg">
          <form noValidate onSubmit={(event) => void handleSubmit(event)}>
            <DialogHeader>
              <DialogTitle>Enregistrer un paiement</DialogTitle>
              <DialogDescription>
                Le paiement est créé en attente : confirmez-le une fois la preuve
                vérifiée.
              </DialogDescription>
            </DialogHeader>

            <div className="max-h-[60vh] overflow-y-auto py-4">
              <FieldGroup>
                <FormField
                  label="Motif du paiement"
                  required
                  error={formErrors.type}
                  description="Frais de publication (fournisseur) ou accès à vie (client)."
                >
                  {(control) => (
                    <SearchableSelect<string>
                      id={control.id}
                      options={TYPE_OPTIONS}
                      value={form.type}
                      onValueChange={(next) =>
                        handleTypeChange((next as PaymentType | null) ?? null)
                      }
                      placeholder="Choisir un motif"
                      emptyMessage="Aucun motif."
                      disabled={isSaving}
                      required
                    />
                  )}
                </FormField>

                {form.type === 'client_lifetime_access' ? (
                  <FormField
                    label="Compte client"
                    required
                    error={formErrors.user_id}
                    description="Seuls les comptes clients n'ayant pas encore l'accès à vie sont affichés."
                  >
                    {(control) => (
                      <SearchableSelect<number>
                        id={control.id}
                        options={clientOptions}
                        value={form.user_id}
                        onValueChange={(next) => update('user_id')(next)}
                        placeholder="Choisir un compte client"
                        emptyMessage={
                          clientsRequest.isLoading
                            ? 'Chargement des clients…'
                            : 'Aucun compte client sans accès à vie disponible.'
                        }
                        disabled={isSaving || clientsRequest.isLoading}
                        required
                      />
                    )}
                  </FormField>
                ) : form.type === 'provider_publication_fee' ? (
                  <FormField
                    label="Publication / Annonce"
                    required
                    error={formErrors.listing_id}
                    description="Seules les annonces non encore publiées sont affichées."
                  >
                    {(control) => (
                      <SearchableSelect<number>
                        id={control.id}
                        options={listingOptions}
                        value={form.listing_id}
                        onValueChange={handleListingChange}
                        placeholder="Choisir une annonce"
                        emptyMessage={
                          listingsRequest.isLoading
                            ? 'Chargement des annonces…'
                            : 'Aucune annonce en attente de publication disponible.'
                        }
                        disabled={isSaving || listingsRequest.isLoading}
                        required
                      />
                    )}
                  </FormField>
                ) : null}

                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField label="Montant (FCFA)" required error={formErrors.amount}>
                    {(control) => (
                      <Input
                        {...control}
                        type="number"
                        min={1}
                        step={100}
                        value={form.amount}
                        onChange={(event) => update('amount')(event.target.value)}
                        placeholder="5000"
                        disabled={isSaving}
                      />
                    )}
                  </FormField>

                  <FormField
                    label="Moyen de paiement"
                    required
                    error={formErrors.payment_method}
                  >
                    {(control) => (
                      <SearchableSelect<string>
                        id={control.id}
                        options={METHOD_OPTIONS}
                        value={form.payment_method}
                        onValueChange={(next) => update('payment_method')(next)}
                        placeholder="Choisir un moyen"
                        emptyMessage="Aucun moyen."
                        disabled={isSaving}
                        required
                      />
                    )}
                  </FormField>
                </div>

                <FormField
                  label="Référence de transaction"
                  error={formErrors.transaction_reference}
                  description="Identifiant du SMS Orange Money ou du reçu. Doit être unique."
                >
                  {(control) => (
                    <Input
                      {...control}
                      value={form.transaction_reference}
                      onChange={(event) =>
                        update('transaction_reference')(event.target.value)
                      }
                      placeholder="OM-2026-000123"
                      disabled={isSaving}
                    />
                  )}
                </FormField>

                <FormField label="Note interne" error={formErrors.admin_notes}>
                  {(control) => (
                    <Textarea
                      {...control}
                      value={form.admin_notes}
                      onChange={(event) => update('admin_notes')(event.target.value)}
                      rows={3}
                      placeholder="Reçu en espèces au bureau, versement du 12/03…"
                      disabled={isSaving}
                    />
                  )}
                </FormField>
              </FieldGroup>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" render={<DialogClose />}>
                Annuler
              </Button>
              <Button type="submit" disabled={!isFormValid || isSaving}>
                <span style={{ display: 'contents' }}>
                  {isSaving ? <Spinner /> : null}
                </span>
                <span>Enregistrer</span>
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ------------------------------------------------------------------ */}
      {/* Confirmation                                                      */}
      {/* ------------------------------------------------------------------ */}
      <ConfirmDialog
        open={toConfirm !== null}
        onOpenChange={(open) => {
          if (!open) setToConfirm(null);
        }}
        title="Confirmer ce paiement ?"
        description={
          toConfirm
            ? `${formatPrice(toConfirm.amount, toConfirm.currency)} — ${PAYMENT_TYPE_LABEL[toConfirm.type]}. La confirmation débloque immédiatement l'accès ou la publication concernée.`
            : undefined
        }
        confirmLabel="Confirmer le paiement"
        icon={CheckIcon}
        onConfirm={handleConfirm}
      />

      {/* ------------------------------------------------------------------ */}
      {/* Annulation                                                        */}
      {/* ------------------------------------------------------------------ */}
      <Dialog
        open={toCancel !== null}
        onOpenChange={(open) => {
          if (!open) {
            setToCancel(null);
            setCancelReason('');
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Annuler ce paiement ?</DialogTitle>
            <DialogDescription>
              {toCancel
                ? `Paiement de ${formatPrice(toCancel.amount, toCancel.currency)} pour ${fullName(toCancel.user)} (${PAYMENT_TYPE_LABEL[toCancel.type]}). Le statut passera en "Annulé".`
                : ''}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <FormField label="Motif de l'annulation (optionnel)">
              {(control) => (
                <Textarea
                  {...control}
                  rows={3}
                  value={cancelReason}
                  onChange={(event) => setCancelReason(event.target.value)}
                  placeholder="Ex. Virement non reçu, doublon de transaction…"
                  disabled={isCancelling}
                />
              )}
            </FormField>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isCancelling}
              onClick={() => {
                setToCancel(null);
                setCancelReason('');
              }}
            >
              Fermer
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isCancelling}
              onClick={() => void handleCancel()}
            >
              <span style={{ display: 'contents' }}>
                {isCancelling ? <Spinner /> : <XIcon />}
              </span>
              <span>Annuler le paiement</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default PaymentsPage;
