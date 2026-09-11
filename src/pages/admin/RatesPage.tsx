/**
 * Tarifs de publication.
 *
 * Le premier levier de revenus de la plateforme : chaque annonce validée
 * déclenche des frais de publication à régler par le fournisseur, dont le
 * montant dépend de son rôle (vendeur de véhicules, d'appareils, transporteur…).
 * Le tarif est lu au moment de la validation de l'annonce.
 *
 * ⚠️ `GET /v1/admin/publication-rates` renvoie un tableau : pas de pagination.
 * ⚠️ La grille tarifaire est fixe par rôle : seul le prix est modifiable.
 */

import { useState } from 'react';
import {
  AlertTriangleIcon,
  BanknoteIcon,
  PencilIcon,
} from 'lucide-react';

import { EmptyState } from '@/components/shared/empty-state';
import { FormField } from '@/components/shared/form-field';
import { PageHeader } from '@/components/shared/page-header';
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
import { useAsync } from '@/hooks/use-async';
import { getValidationErrors } from '@/lib/api-client';
import { PROVIDER_ROLE_OPTIONS, ROLE_LABEL } from '@/lib/constants';
import { formatPrice } from '@/lib/format';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import type { PublicationRate, Role, RoleSlug } from '@/types/models';

interface FormState {
  amount: string;
}

const EMPTY_FORM: FormState = { amount: '' };

/** Libellé métier du rôle quand son slug est connu, sinon son nom brut. */
function roleLabel(role: Role | undefined, fallbackId: number) {
  if (!role) return `Rôle #${fallbackId}`;

  const known = ROLE_LABEL[role.slug as RoleSlug];
  return known ?? role.name;
}

function TableSkeleton() {
  return (
    <div className="space-y-2 rounded-xl border bg-card p-4">
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 py-2">
          <Skeleton className="h-4 w-56" />
          <Skeleton className="ml-auto h-4 w-28" />
          <Skeleton className="h-8 w-16" />
        </div>
      ))}
    </div>
  );
}

export function RatesPage() {
  const request = useAsync(() => adminService.publicationRates(), []);
  const rolesRequest = useAsync(() => adminService.roles(), []);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<PublicationRate | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSaving, setIsSaving] = useState(false);

  const update =
    <K extends keyof FormState>(key: K) =>
    (value: FormState[K]) =>
      setForm((previous) => ({ ...previous, [key]: value }));

  const roles = rolesRequest.data ?? [];
  const rates = request.data ?? [];

  /**
   * Rôles fournisseurs sans tarif : ce sont eux qui bloqueraient la
   * facturation à la validation d'une annonce.
   */
  const uncoveredRoles = PROVIDER_ROLE_OPTIONS.filter((option) => {
    const role = roles.find((candidate) => candidate.slug === option.value);
    if (!role) return false;

    return !rates.some((rate) => rate.role_id === role.id);
  });

  const openEdit = (rate: PublicationRate) => {
    setEditing(rate);
    setForm({
      amount: String(rate.amount ?? ''),
    });
    setFieldErrors({});
    setIsFormOpen(true);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editing || form.amount.trim() === '' || isSaving) return;

    setFieldErrors({});
    setIsSaving(true);

    try {
      await adminService.updatePublicationRate(editing.id, {
        amount: Number(form.amount),
      });
      notify.success('Tarif mis à jour.');
      setIsFormOpen(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      await request.reload();
    } catch (cause) {
      setFieldErrors(getValidationErrors(cause));
      notify.apiError(cause, "Le tarif n'a pas pu être enregistré.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tarifs de publication"
        description="Le montant facturé au fournisseur lorsqu'une de ses annonces est validée, selon son rôle."
      />

      {uncoveredRoles.length > 0 ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Rôles sans tarif défini</AlertTitle>
          <AlertDescription>
            {uncoveredRoles.map((role) => role.label).join(', ')} — la validation
            d'une annonce déposée par ces rôles ne pourra pas générer de frais de
            publication.
          </AlertDescription>
        </Alert>
      ) : null}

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
      ) : rates.length === 0 ? (
        <EmptyState
          title="Aucun tarif défini"
          description="Sans tarif, aucune annonce validée ne peut être facturée."
          icon={BanknoteIcon}
        />
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rôle facturé</TableHead>
                <TableHead>Montant par annonce</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rates.map((rate) => (
                <TableRow key={rate.id}>
                  <TableCell>
                    <span className="font-medium">
                      {roleLabel(rate.role, rate.role_id)}
                    </span>
                    {rate.role?.slug ? (
                      <span className="block text-xs text-muted-foreground">
                        {rate.role.slug}
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <span className="font-semibold tabular-nums">
                      {formatPrice(rate.amount, rate.currency)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Modifier le tarif"
                        onClick={() => openEdit(rate)}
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
      )}

      {/* -------------------------------------------------------------------- */}
      {/* Modification                                                        */}
      {/* -------------------------------------------------------------------- */}
      <Dialog
        open={isFormOpen}
        onOpenChange={(open) => {
          if (!open && !isSaving) {
            setIsFormOpen(false);
            setEditing(null);
          }
        }}
      >
        <DialogContent className="max-w-md">
          <form noValidate onSubmit={(event) => void handleSubmit(event)}>
            <DialogHeader>
              <DialogTitle>Modifier le tarif</DialogTitle>
              <DialogDescription>
                Ce montant s'applique à chaque annonce validée d'un fournisseur portant ce rôle.
              </DialogDescription>
            </DialogHeader>

            <FieldGroup className="py-4">
              <div className="rounded-lg border bg-muted/40 p-3 space-y-1">
                <span className="text-xs font-medium text-muted-foreground block">
                  Rôle fournisseur
                </span>
                <span className="text-sm font-semibold text-foreground">
                  {roleLabel(editing?.role, editing?.role_id ?? 0)}
                </span>
                {editing?.role?.slug ? (
                  <span className="text-xs text-muted-foreground block">
                    {editing.role.slug}
                  </span>
                ) : null}
              </div>

              <FormField
                label="Montant (FCFA)"
                required
                error={fieldErrors.amount}
                description="Frais dus par annonce validée."
              >
                {(control) => (
                  <Input
                    {...control}
                    type="number"
                    min={0}
                    step={100}
                    value={form.amount}
                    onChange={(event) => update('amount')(event.target.value)}
                    placeholder="5000"
                    disabled={isSaving}
                    autoFocus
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
              <Button
                type="submit"
                disabled={isSaving || form.amount.trim() === ''}
              >
                {isSaving ? <Spinner /> : null}
                Enregistrer
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default RatesPage;
