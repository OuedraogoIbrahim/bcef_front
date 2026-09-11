/**
 * Journal d'activité.
 *
 * Trace en lecture seule de toutes les actions sensibles : qui a validé quelle
 * annonce, confirmé quel paiement, modifié quel tarif, et depuis quelle adresse
 * IP. C'est la pièce justificative quand un fournisseur conteste un rejet ou un
 * client une facturation.
 *
 * ⚠️ Le filtre `action` est un `LIKE` côté backend : « payment » remonte tout
 * `payment.*`. La saisie est donc libre, les boutons ne sont qu'un raccourci.
 * ⚠️ Le backend accepte aussi `auditable_type`, non exposé ici : le service
 * front ne le transmet pas.
 * ⚠️ `old_values` / `new_values` ne sont renseignés que par les actions qui les
 * enregistrent explicitement (paramètres, statuts). Ailleurs, seule la phrase
 * de description est disponible.
 */

import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ClipboardListIcon,
  EyeIcon,
  GlobeIcon,
  SearchIcon,
  XIcon,
} from 'lucide-react';

import { DataPagination } from '@/components/shared/data-pagination';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { SearchableSelect } from '@/components/shared/searchable-select';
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
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAsync } from '@/hooks/use-async';
import { DEFAULT_PER_PAGE } from '@/lib/constants';
import { formatDateTime, fullName } from '@/lib/format';
import { adminService } from '@/services/admin.service';
import type { AuditLog } from '@/types/models';
import type { SelectOption } from '@/types/ui';

/** Taille du lot de comptes proposés au filtre. */
const PICKER_SIZE = 100;

/** Raccourcis de recherche : le backend filtre `action` en `LIKE`. */
const ACTION_SHORTCUTS: { value: string; label: string }[] = [
  { value: 'listing', label: 'Annonces' },
  { value: 'payment', label: 'Paiements' },
  { value: 'kyc', label: 'Identités' },
  { value: 'user', label: 'Comptes' },
  { value: 'driver', label: 'Chauffeurs' },
  { value: 'role', label: 'Rôles' },
  { value: 'setting', label: 'Paramètres' },
];

/** `App\Models\Listing` → `Listing`. */
function modelName(type?: string | null): string | null {
  if (!type) return null;
  const parts = type.split('\\');
  return parts[parts.length - 1] ?? type;
}

/** Ton du badge d'action, déduit du verbe qui suit le point. */
function actionTone(action: string): 'destructive' | 'secondary' | 'outline' {
  const verb = action.split('.')[1] ?? '';
  if (/(deleted|rejected|archived|cancelled)/.test(verb)) return 'destructive';
  if (/(created|approved|confirmed|synced|updated)/.test(verb)) return 'secondary';
  return 'outline';
}

function formatValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value, null, 2);
}

/** Table de comparaison avant / après, sur l'union des clés des deux objets. */
function ChangeTable({ log }: { log: AuditLog }) {
  const oldValues: Record<string, unknown> = log.old_values ?? {};
  const newValues: Record<string, unknown> = log.new_values ?? {};
  const keys = [...new Set([...Object.keys(oldValues), ...Object.keys(newValues)])];

  if (keys.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Cette action n'a pas enregistré de valeurs détaillées.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Champ</TableHead>
            <TableHead>Avant</TableHead>
            <TableHead>Après</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {keys.map((key) => (
            <TableRow key={key}>
              <TableCell className="font-mono text-xs">{key}</TableCell>
              <TableCell className="max-w-48 text-xs whitespace-pre-wrap text-muted-foreground">
                {formatValue(oldValues[key])}
              </TableCell>
              <TableCell className="max-w-48 text-xs whitespace-pre-wrap">
                {formatValue(newValues[key])}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function TableSkeleton() {
  return (
    <div className="space-y-2 rounded-xl border bg-card p-4">
      {Array.from({ length: 10 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 py-2">
          <Skeleton className="h-5 w-40 rounded-full" />
          <Skeleton className="h-4 w-72" />
          <Skeleton className="ml-auto h-4 w-32" />
          <Skeleton className="size-8" />
        </div>
      ))}
    </div>
  );
}

export function AuditLogsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const page = Math.max(1, Number(searchParams.get('page') ?? 1) || 1);

  const action = searchParams.get('action') ?? '';
  const [actionDraft, setActionDraft] = useState(action);

  const userIdParam = Number(searchParams.get('user_id'));
  const userId = Number.isFinite(userIdParam) && userIdParam > 0 ? userIdParam : null;

  const dateFrom = searchParams.get('date_from') ?? '';
  const dateTo = searchParams.get('date_to') ?? '';

  const request = useAsync(
    () =>
      adminService.auditLogs({
        page,
        per_page: DEFAULT_PER_PAGE,
        ...(action ? { action } : {}),
        ...(userId ? { user_id: userId } : {}),
        ...(dateFrom ? { date_from: dateFrom } : {}),
        ...(dateTo ? { date_to: dateTo } : {}),
      }),
    [page, action, userId, dateFrom, dateTo],
  );

  const usersRequest = useAsync(
    () => adminService.users({ per_page: PICKER_SIZE }),
    [],
  );

  const [selected, setSelected] = useState<AuditLog | null>(null);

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

  const resetFilters = () => {
    setActionDraft('');
    updateParams({ action: null, user_id: null, date_from: null, date_to: null });
  };

  const applyShortcut = (value: string) => {
    const next = action === value ? null : value;
    setActionDraft(next ?? '');
    updateParams({ action: next });
  };

  const userOptions: SelectOption<number>[] = (usersRequest.data?.data ?? []).map(
    (user) => ({
      value: user.id,
      label: fullName(user),
      description: user.email,
    }),
  );

  const logs = request.data?.data ?? [];
  const hasFilters =
    action !== '' || userId !== null || dateFrom !== '' || dateTo !== '';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          request.data ? (
            <Badge variant="secondary">{request.data.total} entrée(s)</Badge>
          ) : null
        }
        title="Journal d'activité"
        description="Trace en lecture seule des actions sensibles effectuées sur la plateforme."
      />

      {/* ------------------------------------------------------------------ */}
      {/* Filtres                                                           */}
      {/* ------------------------------------------------------------------ */}
      <div className="space-y-3 rounded-xl border bg-card p-4">
        <div className="flex flex-wrap items-center gap-3">
          <form
            className="flex flex-1 items-center gap-2 sm:max-w-xs"
            onSubmit={(event) => {
              event.preventDefault();
              updateParams({ action: actionDraft.trim() || null });
            }}
          >
            <Input
              value={actionDraft}
              onChange={(event) => setActionDraft(event.target.value)}
              placeholder="payment.confirmed, listing…"
              aria-label="Rechercher une action"
            />
            <Button type="submit" variant="outline" size="icon" aria-label="Rechercher">
              <SearchIcon />
            </Button>
          </form>

          <div className="w-60">
            <SearchableSelect<number>
              options={userOptions}
              value={userId}
              onValueChange={(next) =>
                updateParams({ user_id: next === null ? null : String(next) })
              }
              placeholder="Tous les auteurs"
              emptyMessage="Aucun compte."
              disabled={usersRequest.isLoading}
              clearable
              aria-label="Filtrer par auteur"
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

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">Raccourcis :</span>
          {ACTION_SHORTCUTS.map((shortcut) => (
            <Button
              key={shortcut.value}
              variant={action === shortcut.value ? 'default' : 'outline'}
              size="sm"
              onClick={() => applyShortcut(shortcut.value)}
            >
              {shortcut.label}
            </Button>
          ))}
        </div>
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
      ) : logs.length === 0 ? (
        <EmptyState
          title="Aucune entrée"
          description={
            hasFilters
              ? 'Aucune action ne correspond à ces critères.'
              : "Le journal est vide : aucune action sensible n'a encore été enregistrée."
          }
          icon={ClipboardListIcon}
          action={
            hasFilters ? (
              <Button variant="outline" onClick={resetFilters}>
                Réinitialiser les filtres
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Action</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Auteur</TableHead>
                  <TableHead>Cible</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Détail</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((log) => {
                  const target = modelName(log.auditable_type);

                  return (
                    <TableRow key={log.id}>
                      <TableCell>
                        <Badge
                          variant={actionTone(log.action)}
                          className="font-mono text-[0.7rem]"
                        >
                          {log.action}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className="block max-w-md truncate text-sm">
                          {log.description ?? '—'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="block truncate text-sm">
                          {log.user
                            ? fullName(log.user)
                            : log.user_id
                              ? `Compte #${log.user_id}`
                              : 'Système'}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {target
                          ? `${target}${log.auditable_id ? ` #${log.auditable_id}` : ''}`
                          : '—'}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDateTime(log.created_at)}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end">
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label="Voir le détail"
                            onClick={() => setSelected(log)}
                          >
                            <EyeIcon />
                          </Button>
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
              itemLabel="entrées"
            />
          ) : null}
        </div>
      )}

      {/* ------------------------------------------------------------------ */}
      {/* Détail                                                            */}
      {/* ------------------------------------------------------------------ */}
      <Dialog
        open={selected !== null}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-mono text-base">
              {selected?.action}
            </DialogTitle>
            <DialogDescription>
              {selected?.description ?? 'Aucune description enregistrée.'}
            </DialogDescription>
          </DialogHeader>

          {selected ? (
            <div className="max-h-[60vh] space-y-4 overflow-y-auto py-2">
              <dl className="grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-muted-foreground">Auteur</dt>
                  <dd>
                    {selected.user
                      ? `${fullName(selected.user)} (${selected.user.email})`
                      : selected.user_id
                        ? `Compte #${selected.user_id}`
                        : 'Système'}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Date</dt>
                  <dd>{formatDateTime(selected.created_at)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Cible</dt>
                  <dd>
                    {modelName(selected.auditable_type)
                      ? `${modelName(selected.auditable_type)}${
                          selected.auditable_id ? ` #${selected.auditable_id}` : ''
                        }`
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <GlobeIcon className="size-3" />
                    Adresse IP
                  </dt>
                  <dd className="font-mono text-xs">
                    {selected.ip_address ?? '—'}
                  </dd>
                </div>
              </dl>

              {selected.user_agent ? (
                <p className="rounded-md bg-muted/50 p-2 font-mono text-[0.7rem] break-all text-muted-foreground">
                  {selected.user_agent}
                </p>
              ) : null}

              <Separator />

              <div className="space-y-2">
                <h3 className="text-sm font-medium">Valeurs modifiées</h3>
                <ChangeTable log={selected} />
              </div>
            </div>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="outline" render={<DialogClose />}>
              Fermer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default AuditLogsPage;
