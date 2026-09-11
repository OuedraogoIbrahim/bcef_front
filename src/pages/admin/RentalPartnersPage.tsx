/**
 * Partenaires de location.
 *
 * Les partenaires sont les propriétaires tiers dont BCEF diffuse les véhicules :
 * une offre de location leur est rattachée par `rental_partner_id`, et le taux de
 * commission enregistré ici sert de référence au règlement, qui se fait hors
 * plateforme.
 *
 * ⚠️ `GET /v1/admin/rental-partners` renvoie un tableau (pas un paginator) :
 * la liste est donc affichée d'un bloc, sans pagination.
 * ⚠️ Un partenaire désactivé n'est plus proposé à la création d'offre, mais ses
 * offres existantes restent en ligne.
 */

import { useState } from 'react';
import {
  BuildingIcon,
  HandshakeIcon,
  MailIcon,
  PencilIcon,
  PhoneIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react';

import { ConfirmDialog } from '@/components/shared/confirm-dialog';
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
import { Switch } from '@/components/ui/switch';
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
import { CITY_OPTIONS } from '@/lib/constants';
import { formatNumber, formatPhone, mailtoHref, telHref } from '@/lib/format';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import type { RentalPartner } from '@/types/models';

interface FormState {
  name: string;
  city: string;
  address: string;
  contact_1: string;
  contact_2: string;
  email: string;
  commission_rate: string;
}

const EMPTY_FORM: FormState = {
  name: '',
  city: '',
  address: '',
  contact_1: '',
  contact_2: '',
  email: '',
  commission_rate: '',
};

function TableSkeleton() {
  return (
    <div className="space-y-2 rounded-xl border bg-card p-4">
      {Array.from({ length: 5 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 py-2">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="h-4 w-32" />
          <Skeleton className="ml-auto h-4 w-24" />
          <Skeleton className="h-8 w-20" />
        </div>
      ))}
    </div>
  );
}

export function RentalPartnersPage() {
  const request = useAsync(() => adminService.rentalPartners(), []);

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<RentalPartner | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSaving, setIsSaving] = useState(false);

  const [toDelete, setToDelete] = useState<RentalPartner | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const update =
    <K extends keyof FormState>(key: K) =>
    (value: FormState[K]) =>
      setForm((previous) => ({ ...previous, [key]: value }));

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setIsFormOpen(true);
  };

  const openEdit = (partner: RentalPartner) => {
    setEditing(partner);
    setForm({
      name: partner.name,
      city: partner.city ?? '',
      address: partner.address ?? '',
      contact_1: partner.contact_1 ?? '',
      contact_2: partner.contact_2 ?? '',
      email: partner.email ?? '',
      commission_rate:
        partner.commission_rate === null || partner.commission_rate === undefined
          ? ''
          : String(partner.commission_rate),
    });
    setFieldErrors({});
    setIsFormOpen(true);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (form.name.trim() === '' || isSaving) return;

    setFieldErrors({});
    setIsSaving(true);

    const payload = {
      name: form.name.trim(),
      city: form.city.trim() || null,
      address: form.address.trim() || null,
      contact_1: form.contact_1.trim() || null,
      contact_2: form.contact_2.trim() || null,
      email: form.email.trim() || null,
      commission_rate:
        form.commission_rate.trim() === '' ? null : Number(form.commission_rate),
    };

    try {
      if (editing) {
        await adminService.updateRentalPartner(editing.id, payload);
        notify.success('Partenaire mis à jour.');
      } else {
        await adminService.createRentalPartner(payload);
        notify.success('Partenaire enregistré.');
      }

      setIsFormOpen(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      await request.reload();
    } catch (cause) {
      setFieldErrors(getValidationErrors(cause));
      notify.apiError(cause, "Le partenaire n'a pas pu être enregistré.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggle = async (partner: RentalPartner) => {
    setTogglingId(partner.id);

    try {
      await adminService.toggleRentalPartnerActive(partner.id);
      await request.reload();
    } catch (cause) {
      notify.apiError(cause, "L'état du partenaire n'a pas pu être modifié.");
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;

    if (toDelete.listings_count && toDelete.listings_count > 0) {
      notify.error('Impossible de supprimer ce partenaire car des annonces lui sont associées.');
      setToDelete(null);
      return;
    }

    try {
      await adminService.deleteRentalPartner(toDelete.id);
      notify.success('Partenaire supprimé.');
      setToDelete(null);
      await request.reload();
    } catch (cause) {
      notify.apiError(cause, "Le partenaire n'a pas pu être supprimé.");
    }
  };

  const partners = request.data ?? [];
  const activeCount = partners.filter((partner) => partner.is_active).length;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={
          partners.length > 0 ? (
            <Badge variant="secondary">
              {activeCount} actif(s) sur {partners.length}
            </Badge>
          ) : null
        }
        title="Partenaires de location"
        description="Les propriétaires tiers dont BCEF diffuse les véhicules, et leur taux de commission."
        actions={
          <Button onClick={openCreate}>
            <PlusIcon />
            Nouveau partenaire
          </Button>
        }
      />

      {request.isLoading ? (
        <TableSkeleton />
      ) : request.error ? (
        <EmptyState
          title="Chargement impossible"
          description={request.error}
          icon={HandshakeIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      ) : partners.length === 0 ? (
        <EmptyState
          title="Aucun partenaire"
          description="Enregistrez un partenaire pour pouvoir lui rattacher des offres de location."
          icon={HandshakeIcon}
          action={
            <Button onClick={openCreate}>
              <PlusIcon />
              Nouveau partenaire
            </Button>
          }
        />
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Partenaire</TableHead>
                <TableHead>Contacts</TableHead>
                <TableHead>Annonces</TableHead>
                <TableHead>Commission</TableHead>
                <TableHead>Actif</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {partners.map((partner) => (
                <TableRow key={partner.id}>
                  <TableCell>
                    <span className="flex items-center gap-2 font-medium">
                      <BuildingIcon className="size-3.5 text-muted-foreground" />
                      {partner.name}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {partner.city ?? '—'}
                      {partner.address ? ` · ${partner.address}` : ''}
                    </span>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-0.5 text-xs">
                      {partner.contact_1 ? (
                        <a
                          href={telHref(partner.contact_1) ?? undefined}
                          className="flex items-center gap-1.5 hover:underline"
                        >
                          <PhoneIcon className="size-3 text-muted-foreground" />
                          {formatPhone(partner.contact_1)}
                        </a>
                      ) : null}
                      {partner.contact_2 ? (
                        <a
                          href={telHref(partner.contact_2) ?? undefined}
                          className="flex items-center gap-1.5 text-muted-foreground hover:underline"
                        >
                          <PhoneIcon className="size-3" />
                          {formatPhone(partner.contact_2)}
                        </a>
                      ) : null}
                      {partner.email ? (
                        <a
                          href={mailtoHref(partner.email) ?? undefined}
                          className="flex items-center gap-1.5 text-muted-foreground hover:underline"
                        >
                          <MailIcon className="size-3" />
                          {partner.email}
                        </a>
                      ) : null}
                      {!partner.contact_1 && !partner.contact_2 && !partner.email ? (
                        <span className="text-muted-foreground">—</span>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="tabular-nums text-muted-foreground">
                    {partner.listings_count === undefined
                      ? '—'
                      : formatNumber(partner.listings_count)}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {partner.commission_rate === null ||
                    partner.commission_rate === undefined
                      ? '—'
                      : `${partner.commission_rate} %`}
                  </TableCell>
                  <TableCell>
                    <Switch
                      checked={partner.is_active}
                      onCheckedChange={() => void handleToggle(partner)}
                      disabled={togglingId === partner.id}
                      aria-label={
                        partner.is_active
                          ? 'Désactiver le partenaire'
                          : 'Activer le partenaire'
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Modifier"
                        onClick={() => openEdit(partner)}
                      >
                        <PencilIcon />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label="Supprimer"
                        onClick={() => {
                          if (partner.listings_count && partner.listings_count > 0) {
                            notify.error(
                              'Impossible de supprimer ce partenaire car des annonces lui sont associées.',
                            );
                            return;
                          }
                          setToDelete(partner);
                        }}
                      >
                        <Trash2Icon />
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
      {/* Création / modification                                             */}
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
        <DialogContent className="max-w-xl">
          <form noValidate onSubmit={(event) => void handleSubmit(event)}>
            <DialogHeader>
              <DialogTitle>
                {editing ? 'Modifier le partenaire' : 'Nouveau partenaire'}
              </DialogTitle>
              <DialogDescription>
                Le nom est obligatoire ; les contacts servent au suivi interne et
                ne sont pas publiés.
              </DialogDescription>
            </DialogHeader>

            <FieldGroup className="py-4">
              <FormField label="Nom" required error={fieldErrors.name}>
                {(control) => (
                  <Input
                    {...control}
                    value={form.name}
                    onChange={(event) => update('name')(event.target.value)}
                    placeholder="Ex. : Sahel Auto Location"
                    disabled={isSaving}
                  />
                )}
              </FormField>

              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="Ville" error={fieldErrors.city}>
                  {(control) => (
                    <SearchableSelect<string>
                      id={control.id}
                      options={CITY_OPTIONS}
                      value={form.city || null}
                      onValueChange={(next) => update('city')(next ?? '')}
                      placeholder="Choisir une ville"
                      emptyMessage="Aucune ville."
                      disabled={isSaving}
                      clearable
                    />
                  )}
                </FormField>

                <FormField
                  label="Commission (%)"
                  error={fieldErrors.commission_rate}
                  description="Part reversée à BCEF, pour mémoire."
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={form.commission_rate}
                      onChange={(event) =>
                        update('commission_rate')(event.target.value)
                      }
                      disabled={isSaving}
                    />
                  )}
                </FormField>
              </div>

              <FormField label="Adresse" error={fieldErrors.address}>
                {(control) => (
                  <Input
                    {...control}
                    value={form.address}
                    onChange={(event) => update('address')(event.target.value)}
                    disabled={isSaving}
                  />
                )}
              </FormField>

              <div className="grid gap-5 sm:grid-cols-2">
                <FormField
                  label="Téléphone principal"
                  error={fieldErrors.contact_1}
                >
                  {(control) => (
                    <Input
                      {...control}
                      type="tel"
                      value={form.contact_1}
                      onChange={(event) => update('contact_1')(event.target.value)}
                      placeholder="+226 70 00 00 00"
                      disabled={isSaving}
                    />
                  )}
                </FormField>

                <FormField label="Téléphone secondaire" error={fieldErrors.contact_2}>
                  {(control) => (
                    <Input
                      {...control}
                      type="tel"
                      value={form.contact_2}
                      onChange={(event) => update('contact_2')(event.target.value)}
                      disabled={isSaving}
                    />
                  )}
                </FormField>
              </div>

              <FormField label="E-mail" error={fieldErrors.email}>
                {(control) => (
                  <Input
                    {...control}
                    type="email"
                    value={form.email}
                    onChange={(event) => update('email')(event.target.value)}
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
              <Button type="submit" disabled={isSaving || form.name.trim() === ''}>
                {isSaving ? <Spinner /> : null}
                {editing ? 'Enregistrer' : 'Créer le partenaire'}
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
        title="Supprimer ce partenaire ?"
        description={
          toDelete
            ? `« ${toDelete.name} » sera retiré. Préférez la désactivation si des offres lui sont encore rattachées.`
            : undefined
        }
        confirmLabel="Supprimer"
        destructive
        icon={Trash2Icon}
        onConfirm={handleDelete}
      />
    </div>
  );
}

export default RentalPartnersPage;
