/**
 * Catégories du catalogue.
 *
 * Le type d'une catégorie décide du comportement de toutes ses annonces :
 * `product` (vente de véhicules et d'appareils), `service` (transport de
 * marchandises, avec trajet et type de fret) et `rental` (offres de location
 * créées par l'administration). C'est donc le champ le plus lourd de
 * conséquences de cette page.
 *
 * ⚠️ `GET /v1/admin/categories` renvoie un tableau : pas de pagination.
 * ⚠️ La désactivation (`PATCH .../toggle-active`) retire la catégorie des
 * formulaires de dépôt sans toucher aux annonces déjà publiées.
 */

import { useState } from 'react';
import {
  FolderTreeIcon,
  LockIcon,
  PencilIcon,
  PlusIcon,
  TagIcon,
  Trash2Icon,
  XIcon,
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
import { Textarea } from '@/components/ui/textarea';
import { useAsync } from '@/hooks/use-async';
import { getValidationErrors } from '@/lib/api-client';
import { CATEGORY_TYPE_LABEL } from '@/lib/constants';
import { formatNumber } from '@/lib/format';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import type { Category, CategoryType } from '@/types/models';
import type { SelectOption } from '@/types/ui';

const TYPE_OPTIONS: SelectOption<CategoryType>[] = (
  Object.keys(CATEGORY_TYPE_LABEL) as CategoryType[]
).map((value) => ({
  value,
  label: CATEGORY_TYPE_LABEL[value],
  description:
    value === 'product'
      ? 'Vente de véhicules et d’appareils'
      : value === 'service'
        ? 'Transport de marchandises (trajet, fret)'
        : 'Offres de location gérées par BCEF',
}));

interface FormState {
  name: string;
  description: string;
  type: CategoryType;
}

const EMPTY_FORM: FormState = { name: '', description: '', type: 'product' };

/** Slugs des 4 catégories système initiales */
const SYSTEM_CATEGORY_SLUGS = [
  'vehicules',
  'electromenager',
  'transport-marchandises',
  'location-vehicules',
];

function isSystemCategory(category: Category): boolean {
  return (
    category.is_system === true ||
    SYSTEM_CATEGORY_SLUGS.includes(category.slug)
  );
}

function TableSkeleton() {
  return (
    <div className="space-y-2 rounded-xl border bg-card p-4">
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="flex items-center gap-4 py-2">
          <Skeleton className="h-4 w-52" />
          <Skeleton className="h-5 w-20 rounded-full" />
          <Skeleton className="ml-auto h-4 w-16" />
          <Skeleton className="h-8 w-16" />
        </div>
      ))}
    </div>
  );
}

export function CategoriesPage() {
  const [typeFilter, setTypeFilter] = useState<CategoryType | null>(null);
  const [includeInactive, setIncludeInactive] = useState(false);

  const request = useAsync(
    () =>
      adminService.categories({
        ...(typeFilter ? { type: typeFilter } : {}),
        ...(!includeInactive ? { is_active: true } : {}),
      }),
    [typeFilter, includeInactive],
  );

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSaving, setIsSaving] = useState(false);

  const [toDelete, setToDelete] = useState<Category | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const update =
    <K extends keyof FormState>(key: K) =>
    (value: FormState[K]) =>
      setForm((previous) => ({ ...previous, [key]: value }));

  const openCreate = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, type: typeFilter ?? 'product' });
    setFieldErrors({});
    setIsFormOpen(true);
  };

  const openEdit = (category: Category) => {
    if (isSystemCategory(category)) {
      notify.error('Les catégories système ne peuvent pas être modifiées.');
      return;
    }
    setEditing(category);
    setForm({
      name: category.name,
      description: category.description ?? '',
      type: category.type,
    });
    setFieldErrors({});
    setIsFormOpen(true);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (form.name.trim() === '' || isSaving) return;

    setFieldErrors({});
    setIsSaving(true);

    try {
      if (editing) {
        await adminService.updateCategory(editing.id, {
          name: form.name.trim(),
          description: form.description.trim() || null,
          type: form.type,
        });
        notify.success('Catégorie mise à jour.');
      } else {
        await adminService.createCategory({
          name: form.name.trim(),
          description: form.description.trim() || null,
          type: form.type,
        });
        notify.success('Catégorie créée.');
      }

      setIsFormOpen(false);
      setEditing(null);
      setForm(EMPTY_FORM);
      await request.reload();
    } catch (cause) {
      setFieldErrors(getValidationErrors(cause));
      notify.apiError(cause, "La catégorie n'a pas pu être enregistrée.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggle = async (category: Category) => {
    setTogglingId(category.id);

    try {
      await adminService.toggleCategoryActive(category.id);
      await request.reload();
    } catch (cause) {
      notify.apiError(cause, "L'état de la catégorie n'a pas pu être modifié.");
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!toDelete) return;

    if (isSystemCategory(toDelete)) {
      notify.error('Les catégories système ne peuvent pas être supprimées.');
      setToDelete(null);
      return;
    }

    try {
      await adminService.deleteCategory(toDelete.id);
      notify.success('Catégorie supprimée.');
      setToDelete(null);
      await request.reload();
    } catch (cause) {
      notify.apiError(cause, "La catégorie n'a pas pu être supprimée.");
    }
  };

  const categories = request.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Catégories"
        description="Le classement du catalogue. Le type conditionne les champs demandés au dépôt d'une annonce."
        actions={
          <Button onClick={openCreate}>
            <PlusIcon />
            Nouvelle catégorie
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4">
        <div className="w-56">
          <SearchableSelect<CategoryType>
            options={TYPE_OPTIONS}
            value={typeFilter}
            onValueChange={setTypeFilter}
            placeholder="Tous les types"
            emptyMessage="Aucun type."
            clearable
            aria-label="Filtrer par type"
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
          <Switch
            checked={includeInactive}
            onCheckedChange={setIncludeInactive}
          />
          Afficher également les inactives
        </label>

        {typeFilter !== null || includeInactive ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setTypeFilter(null);
              setIncludeInactive(false);
            }}
          >
            <XIcon />
            Réinitialiser
          </Button>
        ) : null}

        <span className="ml-auto text-xs text-muted-foreground">
          {categories.length} catégorie(s)
        </span>
      </div>

      {request.isLoading ? (
        <TableSkeleton />
      ) : request.error ? (
        <EmptyState
          title="Chargement impossible"
          description={request.error}
          icon={FolderTreeIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      ) : categories.length === 0 ? (
        <EmptyState
          title="Aucune catégorie"
          description={
            typeFilter
              ? 'Aucune catégorie de ce type. Créez-en une pour ouvrir ce segment du catalogue.'
              : !includeInactive
                ? 'Aucune catégorie active. Activez l’option pour afficher les inactives ou créez-en une nouvelle.'
                : 'Le catalogue a besoin d’au moins une catégorie active pour accepter des annonces.'
          }
          icon={FolderTreeIcon}
          action={
            <Button onClick={openCreate}>
              <PlusIcon />
              Nouvelle catégorie
            </Button>
          }
        />
      ) : (
        <div className="rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Catégorie</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Annonces</TableHead>
                <TableHead>Active</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {categories.map((category) => {
                const isSystem = isSystemCategory(category);

                return (
                  <TableRow key={category.id}>
                    <TableCell>
                      <span className="flex items-center gap-2 font-medium">
                        <TagIcon className="size-3.5 text-muted-foreground" />
                        {category.name}
                        {isSystem ? (
                          <Badge variant="secondary" className="text-[0.65rem] font-normal">
                            Système
                          </Badge>
                        ) : null}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {category.description ?? category.slug}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {CATEGORY_TYPE_LABEL[category.type]}
                      </Badge>
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {category.listings_count === undefined
                        ? '—'
                        : formatNumber(category.listings_count)}
                    </TableCell>
                    <TableCell>
                      <Switch
                        checked={category.is_active}
                        onCheckedChange={() => void handleToggle(category)}
                        disabled={togglingId === category.id}
                        aria-label={
                          category.is_active
                            ? 'Désactiver la catégorie'
                            : 'Activer la catégorie'
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center justify-end gap-1">
                        {isSystem ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-md bg-muted/60 px-2 py-1 text-xs text-muted-foreground"
                            title="Catégorie système verrouillée (non modifiable ni supprimable)"
                          >
                            <LockIcon className="size-3" />
                            Système
                          </span>
                        ) : (
                          <>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Modifier"
                              onClick={() => openEdit(category)}
                            >
                              <PencilIcon />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Supprimer"
                              onClick={() => setToDelete(category)}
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
        <DialogContent className="max-w-lg">
          <form noValidate onSubmit={(event) => void handleSubmit(event)}>
            <DialogHeader>
              <DialogTitle>
                {editing ? 'Modifier la catégorie' : 'Nouvelle catégorie'}
              </DialogTitle>
              <DialogDescription>
                Le nom est visible du public ; le type détermine les champs du
                formulaire de dépôt.
              </DialogDescription>
            </DialogHeader>

            <FieldGroup className="py-4">
              <FormField label="Nom" required error={fieldErrors.name}>
                {(control) => (
                  <Input
                    {...control}
                    value={form.name}
                    onChange={(event) => update('name')(event.target.value)}
                    placeholder="Ex. : Véhicules utilitaires"
                    disabled={isSaving}
                  />
                )}
              </FormField>

              <FormField
                label="Type"
                required
                error={fieldErrors.type}
                description={
                  editing
                    ? 'Changer le type modifie les champs attendus des annonces existantes.'
                    : undefined
                }
              >
                {(control) => (
                  <SearchableSelect<CategoryType>
                    id={control.id}
                    options={TYPE_OPTIONS}
                    value={form.type}
                    onValueChange={(next) => update('type')(next ?? 'product')}
                    placeholder="Choisir un type"
                    emptyMessage="Aucun type."
                    disabled={isSaving}
                    required
                  />
                )}
              </FormField>

              <FormField label="Description" error={fieldErrors.description}>
                {(control) => (
                  <Textarea
                    {...control}
                    value={form.description}
                    onChange={(event) => update('description')(event.target.value)}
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
              <Button type="submit" disabled={isSaving || form.name.trim() === ''}>
                {isSaving ? <Spinner /> : null}
                {editing ? 'Enregistrer' : 'Créer la catégorie'}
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
        title="Supprimer cette catégorie ?"
        description={
          toDelete
            ? `« ${toDelete.name} » sera supprimée. Si des annonces y sont rattachées, préférez la désactivation.`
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

export default CategoriesPage;
