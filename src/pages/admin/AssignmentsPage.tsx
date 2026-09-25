/**
 * Affectations de conducteurs.
 *
 * Une affectation relie un conducteur du vivier à un client, soit pour une
 * mission de location, soit pour une mise à disposition en entreprise. Comme
 * tout le reste de la plateforme, la rémunération et le contrat se règlent hors
 * ligne : la fiche ne sert qu'au suivi interne.
 *
 * ⚠️ Le statut se change par `PATCH .../status`, séparément de la fiche.
 * ⚠️ Les listes de conducteurs et de clients sont chargées en un seul lot large
 * (100 entrées) : aucune route de recherche combinée n'existe côté backend.
 */

import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CalendarIcon,
  ClipboardListIcon,
  PencilIcon,
  PlusIcon,
  XIcon,
} from 'lucide-react';

import { DataPagination } from '@/components/shared/data-pagination';
import { EmptyState } from '@/components/shared/empty-state';
import { FormField } from '@/components/shared/form-field';
import { PageHeader } from '@/components/shared/page-header';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  ASSIGNMENT_TYPE_LABEL,
  DEFAULT_PER_PAGE,
  DRIVER_ASSIGNMENT_STATUS_META,
} from '@/lib/constants';
import { formatDate, formatNumber, fullName, toDateInputValue } from '@/lib/format';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import type { Paginated } from '@/types/api';
import type {
  AssignmentType,
  DriverAssignment,
  DriverAssignmentStatus,
} from '@/types/models';
import type { SelectOption } from '@/types/ui';

/** Lot chargé pour alimenter les sélecteurs du formulaire. */
const PICKER_SIZE = 100;

const STATUS_OPTIONS: SelectOption<DriverAssignmentStatus>[] = (
  Object.keys(DRIVER_ASSIGNMENT_STATUS_META) as DriverAssignmentStatus[]
).map((value) => ({
  value,
  label: DRIVER_ASSIGNMENT_STATUS_META[value].label,
}));

const TYPE_OPTIONS: SelectOption<AssignmentType>[] = (
  Object.keys(ASSIGNMENT_TYPE_LABEL) as AssignmentType[]
).map((value) => ({ value, label: ASSIGNMENT_TYPE_LABEL[value] }));

interface FormState {
  driver_id: number | null;
  client_id: number | null;
  assignment_type: AssignmentType;
  start_date: string;
  end_date: string;
  internal_notes: string;
}

const EMPTY_FORM: FormState = {
  driver_id: null,
  client_id: null,
  assignment_type: 'rental_mission',
  start_date: '',
  end_date: '',
  internal_notes: '',
};

function TableSkeleton() {
  return (
    <div className="space-y-2 rounded-xl border bg-card p-4">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 py-2">
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-40" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="ml-auto h-8 w-40" />
        </div>
      ))}
    </div>
  );
}

export function AssignmentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);

  const statusParam = searchParams.get('status');
  const status = STATUS_OPTIONS.some((option) => option.value === statusParam)
    ? (statusParam as DriverAssignmentStatus)
    : null;

  const driverParam = Number(searchParams.get('driver_id'));
  const driverFilter =
    Number.isFinite(driverParam) && driverParam > 0 ? driverParam : null;

  const request = useAsync(
    () =>
      adminService.driverAssignments({
        page,
        per_page: DEFAULT_PER_PAGE,
        ...(status ? { status } : {}),
        ...(driverFilter ? { driver_id: driverFilter } : {}),
      }),
    [page, status, driverFilter],
  );

  const driversRequest = useAsync(
    () => adminService.drivers({ per_page: PICKER_SIZE }),
    [],
  );

  const clientsRequest = useAsync(
    () => adminService.users({ role: 'client', per_page: PICKER_SIZE }),
    [],
  );

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<DriverAssignment | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSaving, setIsSaving] = useState(false);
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

  const driverOptions: SelectOption<number>[] = [
    ...(driversRequest.data?.data ?? []).map((driver) => ({
      value: driver.id,
      label: fullName(driver),
      description: `${Array.isArray(driver.license_types) ? driver.license_types.join(', ') : ''} · ${driver.phone}`,
    })),
    ...(editing?.driver &&
    !(driversRequest.data?.data ?? []).some((d) => d.id === editing.driver?.id)
      ? [
          {
            value: editing.driver.id,
            label: `${fullName(editing.driver)} (Supprimé)`,
            description: `${Array.isArray(editing.driver.license_types) ? editing.driver.license_types.join(', ') : ''} · ${editing.driver.phone}`,
          },
        ]
      : []),
  ];

  const clientOptions: SelectOption<number>[] = [
    ...(clientsRequest.data?.data ?? []).map((client) => ({
      value: client.id,
      label: fullName(client),
      description: client.phone,
    })),
    ...(editing?.client &&
    !(clientsRequest.data?.data ?? []).some((c) => c.id === editing.client?.id)
      ? [
          {
            value: editing.client.id,
            label: `${fullName(editing.client)} (Supprimé)`,
            description: editing.client.phone,
          },
        ]
      : []),
  ];

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, start_date: toDateInputValue(new Date()) });
    setFieldErrors({});
    setIsFormOpen(true);
  };

  const openEdit = (assignment: DriverAssignment) => {
    setEditing(assignment);
    setForm({
      driver_id: assignment.driver_id,
      client_id: assignment.client_id,
      assignment_type: assignment.assignment_type,
      start_date: toDateInputValue(assignment.start_date),
      end_date: toDateInputValue(assignment.end_date),
      internal_notes: assignment.internal_notes ?? '',
    });
    setFieldErrors({});
    setIsFormOpen(true);
  };

  const isFormValid =
    form.driver_id !== null && form.client_id !== null && form.start_date !== '';

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!isFormValid || isSaving) return;

    setFieldErrors({});
    setIsSaving(true);

    try {
      if (editing) {
        await adminService.updateDriverAssignment(editing.id, {
          driver_id: form.driver_id as number,
          client_id: form.client_id as number,
          assignment_type: form.assignment_type,
          start_date: form.start_date,
          end_date: form.end_date || null,
          internal_notes: form.internal_notes.trim() || null,
        });
        notify.success('Affectation mise à jour.');
      } else {
        await adminService.createDriverAssignment({
          driver_id: form.driver_id as number,
          client_id: form.client_id as number,
          assignment_type: form.assignment_type,
          start_date: form.start_date,
          end_date: form.end_date || null,
          internal_notes: form.internal_notes.trim() || null,
        });
        notify.success('Affectation enregistrée.');
      }

      setIsFormOpen(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      await request.reload();
    } catch (cause) {
      setFieldErrors(getValidationErrors(cause));
      notify.apiError(cause, "L'affectation n'a pas pu être enregistrée.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleStatusChange = async (
    assignment: DriverAssignment,
    next: DriverAssignmentStatus,
  ) => {
    if (next === assignment.status) return;

    setStatusUpdatingId(assignment.id);

    try {
      await adminService.updateDriverAssignmentStatus(assignment.id, next);
      notify.success(
        `Affectation ${DRIVER_ASSIGNMENT_STATUS_META[next].label.toLowerCase()}.`,
      );
      await request.reload();
    } catch (cause) {
      notify.apiError(cause, "Le statut n'a pas pu être modifié.");
    } finally {
      setStatusUpdatingId(null);
    }
  };

  // Tolérance pour les réponses paginées (directes ou enveloppées dans 'data')
  const rawData: unknown = request.data;
  const paginatedData: Paginated<DriverAssignment> | null =
    rawData && typeof rawData === 'object' && 'data' in rawData && rawData.data && typeof rawData.data === 'object' && !Array.isArray(rawData.data) && 'current_page' in rawData.data
      ? (rawData.data as Paginated<DriverAssignment>)
      : (rawData as Paginated<DriverAssignment> | null);

  const assignments: DriverAssignment[] = Array.isArray(paginatedData?.data)
    ? paginatedData.data
    : Array.isArray(rawData)
      ? (rawData as DriverAssignment[])
      : [];
  const hasFilters = status !== null || driverFilter !== null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          paginatedData?.total !== undefined ? (
            <Badge variant="secondary">
              {formatNumber(paginatedData.total)} affectation(s)
            </Badge>
          ) : null
        }
        title="Affectations"
        description="Le suivi des conducteurs placés auprès des clients : période, type de mission et avancement."
        actions={
          <Button
            onClick={openCreate}
            disabled={driversRequest.isLoading || clientsRequest.isLoading}
          >
            <PlusIcon />
            Nouvelle affectation
          </Button>
        }
      />

      {/* ------------------------------------------------------------------ */}
      {/* Filtres                                                           */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
        <div className="w-48">
          <SearchableSelect<DriverAssignmentStatus>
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
            options={driverOptions}
            value={driverFilter}
            onValueChange={(next) =>
              updateParams({ driver_id: next === null ? null : String(next) })
            }
            placeholder="Tous les conducteurs"
            emptyMessage="Aucun conducteur."
            disabled={driversRequest.isLoading}
            clearable
            aria-label="Filtrer par conducteur"
          />
        </div>

        {hasFilters ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => updateParams({ status: null, driver_id: null })}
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
          icon={ClipboardListIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      ) : assignments.length === 0 ? (
        <EmptyState
          title="Aucune affectation"
          description={
            hasFilters
              ? 'Aucune affectation ne correspond à ces critères.'
              : 'Créez une affectation pour placer un conducteur du vivier auprès d’un client.'
          }
          icon={ClipboardListIcon}
          action={
            hasFilters ? (
              <Button
                variant="outline"
                onClick={() => updateParams({ status: null, driver_id: null })}
              >
                Réinitialiser les filtres
              </Button>
            ) : (
              <Button
                onClick={openCreate}
                disabled={driversRequest.isLoading || clientsRequest.isLoading}
              >
                <PlusIcon />
                Nouvelle affectation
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
                  <TableHead>Client</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Période</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {assignments.map((assignment) => (
                  <TableRow key={assignment.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">
                          {assignment.driver ? fullName(assignment.driver) : 'Conducteur inconnu'}
                        </span>
                        {assignment.driver?.deleted_at ? (
                          <Badge variant="outline" className="text-[0.65rem] border-destructive/40 text-destructive">
                            Supprimé
                          </Badge>
                        ) : null}
                      </div>
                      {assignment.driver ? (
                        <span className="block text-xs text-muted-foreground">
                          {Array.isArray(assignment.driver.license_types)
                            ? assignment.driver.license_types.join(', ')
                            : ''}
                          {assignment.driver.phone ? ` · ${assignment.driver.phone}` : ''}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">
                          {assignment.client ? fullName(assignment.client) : 'Client inconnu'}
                        </span>
                        {assignment.client?.deleted_at ? (
                          <Badge variant="outline" className="text-[0.65rem] border-destructive/40 text-destructive">
                            Supprimé
                          </Badge>
                        ) : null}
                      </div>
                      {assignment.client?.phone ? (
                        <span className="block text-xs text-muted-foreground">
                          {assignment.client.phone}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {ASSIGNMENT_TYPE_LABEL[assignment.assignment_type]}
                      </Badge>
                      {assignment.listing ? (
                        <span className="mt-1 block max-w-40 truncate text-xs text-muted-foreground">
                          {assignment.listing.title}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell>
                      <span className="flex items-center gap-1.5 text-sm">
                        <CalendarIcon className="size-3.5 text-muted-foreground" />
                        {formatDate(assignment.start_date)}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {assignment.end_date
                          ? `jusqu'au ${formatDate(assignment.end_date)}`
                          : 'sans date de fin'}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex w-44 items-center gap-2">
                        <SearchableSelect<DriverAssignmentStatus>
                          options={STATUS_OPTIONS}
                          value={assignment.status}
                          onValueChange={(next) => {
                            if (next) void handleStatusChange(assignment, next);
                          }}
                          placeholder="Statut"
                          emptyMessage="Aucun statut."
                          disabled={statusUpdatingId === assignment.id}
                          aria-label="Changer le statut de l'affectation"
                        />
                        {statusUpdatingId === assignment.id ? <Spinner /> : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Modifier"
                          onClick={() => openEdit(assignment)}
                        >
                          <PencilIcon />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          {paginatedData ? (
            <DataPagination
              currentPage={paginatedData.current_page}
              lastPage={paginatedData.last_page}
              total={paginatedData.total}
              from={paginatedData.from}
              to={paginatedData.to}
              onPageChange={goToPage}
              disabled={request.isRefreshing}
              itemLabel="affectations"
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
                {editing ? "Modifier l'affectation" : 'Nouvelle affectation'}
              </DialogTitle>
              <DialogDescription>
                Le statut se change depuis la liste. Les notes restent internes.
              </DialogDescription>
            </DialogHeader>

            <FieldGroup className="py-4">
              <FormField label="Conducteur" required error={fieldErrors.driver_id}>
                {(control) => (
                  <SearchableSelect<number>
                    id={control.id}
                    options={driverOptions}
                    value={form.driver_id}
                    onValueChange={(next) => update('driver_id')(next)}
                    placeholder="Choisir un conducteur"
                    emptyMessage="Aucun conducteur enregistré."
                    disabled={isSaving || driversRequest.isLoading}
                    required
                  />
                )}
              </FormField>

              <FormField label="Client" required error={fieldErrors.client_id}>
                {(control) => (
                  <SearchableSelect<number>
                    id={control.id}
                    options={clientOptions}
                    value={form.client_id}
                    onValueChange={(next) => update('client_id')(next)}
                    placeholder="Choisir un client"
                    emptyMessage="Aucun client."
                    disabled={isSaving || clientsRequest.isLoading}
                    required
                  />
                )}
              </FormField>

              <FormField
                label="Type de mission"
                required
                error={fieldErrors.assignment_type}
              >
                {(control) => (
                  <SearchableSelect<AssignmentType>
                    id={control.id}
                    options={TYPE_OPTIONS}
                    value={form.assignment_type}
                    onValueChange={(next) =>
                      update('assignment_type')(next ?? 'rental_mission')
                    }
                    placeholder="Choisir un type"
                    emptyMessage="Aucun type."
                    disabled={isSaving}
                    required
                  />
                )}
              </FormField>

              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="Début" required error={fieldErrors.start_date}>
                  {(control) => (
                    <Input
                      {...control}
                      type="date"
                      value={form.start_date}
                      onChange={(event) => update('start_date')(event.target.value)}
                      disabled={isSaving}
                    />
                  )}
                </FormField>

                <FormField
                  label="Fin"
                  error={fieldErrors.end_date}
                  description="Facultative pour une mise à disposition ouverte."
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="date"
                      min={form.start_date || undefined}
                      value={form.end_date}
                      onChange={(event) => update('end_date')(event.target.value)}
                      disabled={isSaving}
                    />
                  )}
                </FormField>
              </div>

              <FormField label="Notes internes" error={fieldErrors.internal_notes}>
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
                {editing ? 'Enregistrer' : "Créer l'affectation"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default AssignmentsPage;
