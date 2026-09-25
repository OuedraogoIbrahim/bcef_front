/**
 * Chauffeurs.
 *
 * BCEF place des chauffeurs auprès des clients : le vivier est tenu ici, les
 * missions le sont sur la page Affectations. Le téléphone et les notes ne sont
 * jamais exposés au public — le rapprochement passe toujours par
 * l'administration.
 *
 * ⚠️ Le statut se change par une route dédiée (`PATCH .../status`) et non par la
 * mise à jour de la fiche.
 * ⚠️ `license_types` est un tableau : le backend attend `license_types[]`.
 * ⚠️ La suppression est un soft-delete ; le chauffeur peut être réactivé.
 */

import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  IdCardIcon,
  PencilIcon,
  PhoneIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  Trash2Icon,
  UserXIcon,
  UsersIcon,
  XIcon,
} from 'lucide-react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
import { DataPagination } from '@/components/shared/data-pagination';
import { EmptyState } from '@/components/shared/empty-state';
import { FormField } from '@/components/shared/form-field';
import { PageHeader } from '@/components/shared/page-header';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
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
import { useAsync } from '@/hooks/use-async';
import { getValidationErrors } from '@/lib/api-client';
import {
  DEFAULT_PER_PAGE,
  DRIVER_STATUS_META,
  LICENSE_TYPE_OPTIONS,
} from '@/lib/constants';
import { formatNumber, formatPhone, fullName, telHref } from '@/lib/format';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import type { Driver, DriverStatus } from '@/types/models';
import type { SelectOption } from '@/types/ui';

const STATUS_OPTIONS: SelectOption<DriverStatus>[] = (
  Object.keys(DRIVER_STATUS_META) as DriverStatus[]
).map((value) => ({ value, label: DRIVER_STATUS_META[value].label }));

const LICENSE_FILTER_OPTIONS: SelectOption<string>[] = LICENSE_TYPE_OPTIONS.map(
  (option) => ({ value: option.value, label: option.label }),
);

interface FormState {
  first_name: string;
  last_name: string;
  phone: string;
  license_types: string[];
  experience_years: string;
  internal_notes: string;
}

const EMPTY_FORM: FormState = {
  first_name: '',
  last_name: '',
  phone: '',
  license_types: [],
  experience_years: '',
  internal_notes: '',
};

function TableSkeleton() {
  return (
    <div className="space-y-2 rounded-xl border bg-card p-4">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 py-2">
          <Skeleton className="h-4 w-44" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-5 w-24 rounded-full" />
          <Skeleton className="ml-auto h-8 w-32" />
        </div>
      ))}
    </div>
  );
}

export function DriversPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);

  const statusParam = searchParams.get('status');
  const status = STATUS_OPTIONS.some((option) => option.value === statusParam)
    ? (statusParam as DriverStatus)
    : null;

  const licenseParam = searchParams.get('license_type');
  const licenseType = LICENSE_FILTER_OPTIONS.some(
    (option) => option.value === licenseParam,
  )
    ? licenseParam
    : null;

  const search = searchParams.get('search') ?? '';
  const [searchDraft, setSearchDraft] = useState(search);

  // Filtre "désactivés seulement"
  const onlyDeleted = searchParams.get('only_deleted') === '1';

  const request = useAsync(
    () =>
      adminService.drivers({
        page,
        per_page: DEFAULT_PER_PAGE,
        ...(status && !onlyDeleted ? { status } : {}),
        ...(licenseType ? { license_type: licenseType } : {}),
        ...(search ? { search } : {}),
        ...(onlyDeleted ? { only_deleted: true } : {}),
      }),
    [page, status, licenseType, search, onlyDeleted],
  );

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<Driver | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSaving, setIsSaving] = useState(false);

  const [toDelete, setToDelete] = useState<Driver | null>(null);
  const [restoringId, setRestoringId] = useState<number | null>(null);
  const [statusUpdatingId, setStatusUpdatingId] = useState<number | null>(null);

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

  const update =
    <K extends keyof FormState>(key: K) =>
    (value: FormState[K]) =>
      setForm((previous) => ({ ...previous, [key]: value }));

  const toggleLicense = (value: string) =>
    setForm((previous) => ({
      ...previous,
      license_types: previous.license_types.includes(value)
        ? previous.license_types.filter((current) => current !== value)
        : [...previous.license_types, value],
    }));

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setIsFormOpen(true);
  };

  const openEdit = (driver: Driver) => {
    setEditing(driver);
    setForm({
      first_name: driver.first_name,
      last_name: driver.last_name,
      phone: driver.phone,
      license_types: [...driver.license_types],
      experience_years:
        driver.experience_years === null || driver.experience_years === undefined
          ? ''
          : String(driver.experience_years),
      internal_notes: driver.internal_notes ?? '',
    });
    setFieldErrors({});
    setIsFormOpen(true);
  };

  const isFormValid =
    form.first_name.trim() !== '' &&
    form.last_name.trim() !== '' &&
    form.phone.trim() !== '' &&
    form.license_types.length > 0;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isFormValid || isSaving) return;

    setFieldErrors({});
    setIsSaving(true);

    const payload = {
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      phone: form.phone.trim(),
      license_types: form.license_types,
      experience_years:
        form.experience_years.trim() === ''
          ? null
          : Number(form.experience_years),
      internal_notes: form.internal_notes.trim() || null,
    };

    try {
      if (editing) {
        await adminService.updateDriver(editing.id, payload);
        notify.success('Fiche conducteur mise à jour.');
      } else {
        await adminService.createDriver(payload);
        notify.success('Conducteur enregistré.');
      }

      setIsFormOpen(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      await request.reload();
    } catch (cause) {
      setFieldErrors(getValidationErrors(cause));
      notify.apiError(cause, "Le conducteur n'a pas pu être enregistré.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleStatusChange = async (driver: Driver, next: DriverStatus) => {
    if (next === driver.status) return;

    setStatusUpdatingId(driver.id);

    try {
      await adminService.updateDriverStatus(driver.id, next);
      notify.success(`Statut mis à jour : ${DRIVER_STATUS_META[next].label}.`);
      await request.reload();
    } catch (cause) {
      notify.apiError(cause, "Le statut n'a pas pu être modifié.");
    } finally {
      setStatusUpdatingId(null);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;

    await adminService.deleteDriver(toDelete.id);
    notify.success('Conducteur désactivé.');

    setToDelete(null);
    await request.reload();
  };

  const handleRestore = async (driver: Driver) => {
    setRestoringId(driver.id);

    try {
      await adminService.restoreDriver(driver.id);
      notify.success(`${fullName(driver)} a été réactivé.`);
      await request.reload();
    } catch (cause) {
      notify.apiError(cause, "Le conducteur n'a pas pu être réactivé.");
    } finally {
      setRestoringId(null);
    }
  };

  const drivers = request.data?.data ?? [];
  const hasFilters =
    status !== null || licenseType !== null || search !== '' || onlyDeleted;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          request.data ? (
            <Badge variant="secondary">
              {formatNumber(request.data.total)} conducteur(s)
            </Badge>
          ) : null
        }
        title="Conducteur"
        description="Le vivier de conducteurs placés auprès des clients. Coordonnées strictement internes."
        actions={
          <Button onClick={openCreate}>
            <PlusIcon />
            Nouveau conducteur
          </Button>
        }
      />

      {/* ------------------------------------------------------------------ */}
      {/* Filtres                                                           */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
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
            placeholder="Nom ou téléphone"
            aria-label="Rechercher un conducteur"
          />
          <Button type="submit" variant="outline" size="icon" aria-label="Rechercher">
            <SearchIcon />
          </Button>
        </form>

        {/* Filtre statut — masqué quand on affiche seulement les désactivés */}
        {!onlyDeleted && (
          <div className="w-44">
            <SearchableSelect<DriverStatus>
              options={STATUS_OPTIONS}
              value={status}
              onValueChange={(next) => updateParams({ status: next })}
              placeholder="Tous les statuts"
              emptyMessage="Aucun statut."
              clearable
              aria-label="Filtrer par statut"
            />
          </div>
        )}

        <div className="w-56">
          <SearchableSelect<string>
            options={LICENSE_FILTER_OPTIONS}
            value={licenseType}
            onValueChange={(next) => updateParams({ license_type: next })}
            placeholder="Tous les permis"
            emptyMessage="Aucune catégorie."
            clearable
            aria-label="Filtrer par catégorie de permis"
          />
        </div>

        {/* Toggle "Désactivés seulement" */}
        <button
          type="button"
          onClick={() =>
            updateParams({
              only_deleted: onlyDeleted ? null : '1',
              status: null,
            })
          }
          className={[
            'flex items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-colors',
            onlyDeleted
              ? 'border-destructive bg-destructive/10 text-destructive'
              : 'border-border text-muted-foreground hover:bg-accent/50',
          ].join(' ')}
          aria-pressed={onlyDeleted}
        >
          <UserXIcon className="size-4" />
          Désactivés
        </button>

        {hasFilters ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSearchDraft('');
              updateParams({
                status: null,
                license_type: null,
                search: null,
                only_deleted: null,
              });
            }}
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
          icon={UsersIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      ) : drivers.length === 0 ? (
        <EmptyState
          title={onlyDeleted ? 'Aucun conducteur désactivé' : 'Aucun conducteur'}
          description={
            hasFilters
              ? 'Aucun conducteur ne correspond à ces critères.'
              : 'Enregistrez un conducteur pour pouvoir le placer sur une mission.'
          }
          icon={onlyDeleted ? UserXIcon : UsersIcon}
          action={
            hasFilters ? (
              <Button
                variant="outline"
                onClick={() => {
                  setSearchDraft('');
                  updateParams({
                    status: null,
                    license_type: null,
                    search: null,
                    only_deleted: null,
                  });
                }}
              >
                Réinitialiser les filtres
              </Button>
            ) : (
              <Button onClick={openCreate}>
                <PlusIcon />
                Nouveau conducteur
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
                  <TableHead>Conducteur</TableHead>
                  <TableHead>Permis</TableHead>
                  <TableHead>Expérience</TableHead>
                  <TableHead>Missions</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {drivers.map((driver) => {
                  const isDeleted = !!driver.deleted_at;
                  const isRestoring = restoringId === driver.id;

                  return (
                    <TableRow
                      key={driver.id}
                      className={isDeleted ? 'opacity-60' : undefined}
                    >
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div>
                            <span className="font-medium">{fullName(driver)}</span>
                            {isDeleted && (
                              <Badge
                                variant="destructive"
                                className="ml-2 text-[0.65rem]"
                              >
                                <UserXIcon className="mr-1 size-2.5" />
                                Désactivé
                              </Badge>
                            )}
                            <a
                              href={telHref(driver.phone) ?? undefined}
                              className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground hover:underline"
                            >
                              <PhoneIcon className="size-3" />
                              {formatPhone(driver.phone)}
                            </a>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {driver.license_types.length === 0 ? (
                            <span className="text-xs text-muted-foreground">—</span>
                          ) : (
                            driver.license_types.map((license) => (
                              <Badge
                                key={license}
                                variant="outline"
                                className="text-[0.7rem]"
                              >
                                <IdCardIcon className="size-3" />
                                {license}
                              </Badge>
                            ))
                          )}
                        </div>
                      </TableCell>
                      <TableCell className="tabular-nums text-muted-foreground">
                        {driver.experience_years === null ||
                        driver.experience_years === undefined
                          ? '—'
                          : `${driver.experience_years} an(s)`}
                      </TableCell>
                      <TableCell className="tabular-nums text-muted-foreground">
                        {driver.assignments_count === undefined
                          ? '—'
                          : formatNumber(driver.assignments_count)}
                      </TableCell>
                      <TableCell>
                        {isDeleted ? (
                          <span className="text-sm text-muted-foreground">—</span>
                        ) : (
                          <div className="flex w-44 items-center gap-2">
                            <SearchableSelect<DriverStatus>
                              options={STATUS_OPTIONS}
                              value={driver.status}
                              onValueChange={(next) => {
                                if (next) void handleStatusChange(driver, next);
                              }}
                              placeholder="Statut"
                              emptyMessage="Aucun statut."
                              disabled={statusUpdatingId === driver.id}
                              aria-label={`Statut de ${fullName(driver)}`}
                            />
                            {statusUpdatingId === driver.id ? <Spinner /> : null}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          {isDeleted ? (
                            /* Bouton Réactiver */
                            <Button
                              variant="outline"
                              size="sm"
                              aria-label="Réactiver ce conducteur"
                              disabled={isRestoring}
                              onClick={() => void handleRestore(driver)}
                              className="gap-1.5"
                            >
                              {isRestoring ? (
                                <Spinner />
                              ) : (
                                <RotateCcwIcon className="size-3.5" />
                              )}
                              Réactiver
                            </Button>
                          ) : (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Modifier"
                                onClick={() => openEdit(driver)}
                              >
                                <PencilIcon />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Désactiver"
                                onClick={() => setToDelete(driver)}
                              >
                                <Trash2Icon />
                              </Button>
                            </>
                          )}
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
              itemLabel="conducteurs"
            />
          ) : null}
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Création / modification                                           */}
      {/* ------------------------------------------------------------------ */}
      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => {
          if (!open && !isSaving) {
            setIsFormOpen(false);
            setEditing(null);
          }
        }}
      >
        <DialogContent className="max-w-xl">
          <form noValidate onSubmit={(event) => void handleSubmit(event)}>
            <DialogHeader>
              <DialogTitle>
                {editing ? 'Modifier le conducteur' : 'Nouveau conducteur'}
              </DialogTitle>
              <DialogDescription>
                Le statut se change directement depuis la liste, pas depuis ce
                formulaire.
              </DialogDescription>
            </DialogHeader>

            <FieldGroup className="py-4">
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="Prénom" required error={fieldErrors.first_name}>
                  {(control) => (
                    <Input
                      {...control}
                      value={form.first_name}
                      onChange={(event) => update('first_name')(event.target.value)}
                      disabled={isSaving}
                    />
                  )}
                </FormField>

                <FormField label="Nom" required error={fieldErrors.last_name}>
                  {(control) => (
                    <Input
                      {...control}
                      value={form.last_name}
                      onChange={(event) => update('last_name')(event.target.value)}
                      disabled={isSaving}
                    />
                  )}
                </FormField>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="Téléphone" required error={fieldErrors.phone}>
                  {(control) => (
                    <Input
                      {...control}
                      type="tel"
                      value={form.phone}
                      onChange={(event) => update('phone')(event.target.value)}
                      placeholder="+226 70 00 00 00"
                      disabled={isSaving}
                    />
                  )}
                </FormField>

                <FormField
                  label="Années d'expérience"
                  error={fieldErrors.experience_years}
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="number"
                      min={0}
                      max={60}
                      value={form.experience_years}
                      onChange={(event) =>
                        update('experience_years')(event.target.value)
                      }
                      disabled={isSaving}
                    />
                  )}
                </FormField>
              </div>

              <FormField
                label="Catégories de permis"
                required
                error={
                  fieldErrors.license_types ??
                  fieldErrors['license_types.0'] ??
                  Object.entries(fieldErrors).find(([k]) => k.startsWith('license_types.'))?.[1]
                }
                description="Au moins une catégorie ; elle sert au filtrage lors d'une affectation."
              >
                <div className="grid gap-2 sm:grid-cols-2">
                  {LICENSE_TYPE_OPTIONS.map((option) => {
                    const checkboxId = `license-${option.value}`;
                    return (
                      <label
                        key={option.value}
                        htmlFor={checkboxId}
                        className="flex cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-sm hover:bg-accent/50"
                      >
                        <Checkbox
                          id={checkboxId}
                          checked={form.license_types.includes(option.value)}
                          onCheckedChange={() => toggleLicense(option.value)}
                          disabled={isSaving}
                        />
                        {option.label}
                      </label>
                    );
                  })}
                </div>
              </FormField>

              <FormField
                label="Notes internes"
                error={fieldErrors.internal_notes}
                description="Jamais visible du client."
              >
                {(control) => (
                  <Textarea
                    {...control}
                    value={form.internal_notes}
                    onChange={(event) =>
                      update('internal_notes')(event.target.value)
                    }
                    rows={3}
                    disabled={isSaving}
                  />
                )}
              </FormField>
            </FieldGroup>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => {
                  setIsFormOpen(false);
                  setEditing(null);
                }}
              >
                Annuler
              </Button>
              <Button type="submit" disabled={isSaving || !isFormValid}>
                {isSaving ? <Spinner /> : null}
                {editing ? 'Enregistrer' : 'Créer le conducteur'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => {
          if (!open) setToDelete(null);
        }}
        title="Désactiver ce conducteur ?"
        description={
          toDelete
            ? `${fullName(toDelete)} sera désactivé. Son historique de missions est conservé. Vous pourrez le réactiver à tout moment.`
            : undefined
        }
        confirmLabel="Désactiver"
        destructive
        icon={UserXIcon}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export default DriversPage;
