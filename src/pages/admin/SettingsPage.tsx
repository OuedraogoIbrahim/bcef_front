/**
 * Paramètres de la plateforme.
 *
 * Réglages clé/valeur lus par le backend à chaud : ils changent le
 * comportement du site sans redéploiement. Le plus lourd de conséquences est
 * `payment_gateway_active` — il bascule toute la plateforme entre paiement
 * automatique (Orange Money) et paiement manuel au guichet.
 *
 * ⚠️ `PUT /v1/admin/settings/{key}` valide `value` en `required` : un `false`
 * ou un `0` JSON serait rejeté. Toutes les valeurs partent donc en chaîne
 * (`"false"`, `"0"`), ce que la colonne attend de toute façon.
 * ⚠️ Les clés ne se créent pas depuis l'interface : elles viennent du
 * `SettingSeeder`. Une clé inconnue s'affiche quand même, en saisie libre.
 */

import { useState, useRef } from 'react';
import type { ComponentType } from 'react';
import {
  BuildingIcon,
  CoinsIcon,
  ImageIcon,
  LifeBuoyIcon,
  SettingsIcon,
  SlidersHorizontalIcon,
  Trash2Icon,
  TriangleAlertIcon,
  UploadIcon,
  WalletIcon,
} from 'lucide-react';

import { EmptyState } from '@/components/shared/empty-state';
import { FormField } from '@/components/shared/form-field';
import { PageHeader } from '@/components/shared/page-header';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { useAsync } from '@/hooks/use-async';
import { useSettings } from '@/context/settings-context';
import { storageUrl } from '@/lib/api-client';
import { formatPrice } from '@/lib/format';
import { notify } from '@/lib/notify';
import { adminService } from '@/services/admin.service';
import type { Setting } from '@/types/models';

/** Clés dont la valeur se saisit sur plusieurs lignes. */
const LONG_TEXT_KEYS = new Set(['payment_manual_instructions']);

interface SettingGroup {
  id: string;
  title: string;
  description: string;
  icon: ComponentType<{ className?: string }>;
  keys: string[];
}

/**
 * Regroupement d'affichage. Les clés absentes de cette liste sont rassemblées
 * dans un dernier bloc « Autres réglages ».
 */
const GROUPS: SettingGroup[] = [
  {
    id: 'payment',
    title: 'Paiements',
    description:
      'Mode de règlement appliqué à toute la plateforme et coordonnées de encaissement.',
    icon: WalletIcon,
    keys: [
      'payment_gateway_active',
      'manual_payment_orange_number',
      'manual_payment_account_name',
      'payment_orange_merchant_number',
      'payment_manual_instructions',
    ],
  },
  {
    id: 'pricing',
    title: 'Tarifs',
    description:
      "Le montant de l'accès à vie payé par un client. Les frais de publication des fournisseurs se règlent sur la page Tarifs de publication.",
    icon: CoinsIcon,
    keys: ['client_lifetime_access_fee', 'currency'],
  },
  {
    id: 'platform',
    title: 'Identité',
    description: 'Le nom sous lequel la plateforme se présente et son logo officiel.',
    icon: BuildingIcon,
    keys: ['platform_name', 'logo'],
  },
  {
    id: 'support',
    title: 'Service client',
    description:
      'Coordonnées affichées aux visiteurs et utilisées pour recevoir les preuves de paiement.',
    icon: LifeBuoyIcon,
    keys: ['support_phone', 'support_whatsapp', 'support_email'],
  },
];

/** Libellés courts : la description du backend sert de texte d'aide. */
const KEY_LABEL: Record<string, string> = {
  payment_gateway_active: 'Passerelle de paiement automatique',
  manual_payment_orange_number: 'Numéro marchand Orange Money (Paiement manuel)',
  manual_payment_account_name: 'Nom du compte bénéficiaire (Paiement manuel)',
  payment_orange_merchant_number: 'Numéro marchand Orange Money (Passerelle/Général)',
  payment_manual_instructions: 'Instructions de paiement manuel',
  client_lifetime_access_fee: 'Accès à vie client (FCFA)',
  currency: 'Devise',
  platform_name: 'Nom de la plateforme',
  logo: 'Logo officiel de la plateforme',
  support_phone: 'Téléphone du support',
  support_whatsapp: 'WhatsApp du support',
  support_email: 'E-mail du support',
};

function isTruthy(setting: Setting): boolean {
  if (typeof setting.typed_value === 'boolean') return setting.typed_value;
  return setting.value === 'true' || setting.value === '1';
}

function labelOf(setting: Setting): string {
  return KEY_LABEL[setting.key] ?? setting.key;
}

function GroupSkeleton() {
  return (
    <div className="space-y-6">
      {Array.from({ length: 3 }).map((_, index) => (
        <Skeleton key={index} className="h-64 rounded-xl" />
      ))}
    </div>
  );
}

export function SettingsPage() {
  const { refreshSettings } = useSettings();
  const request = useAsync(() => adminService.settings(), []);

  /** Valeurs en cours d'édition, par clé. Absente = valeur enregistrée. */
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);

  /** Téléversement du logo officiel */
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);

  const handleLogoFile = async (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      notify.error('Image trop volumineuse (2 Mo maximum).');
      return;
    }

    setIsUploadingLogo(true);
    try {
      const res = await adminService.uploadLogo(file);
      const updated = (request.data ?? []).map((entry: Setting) =>
        entry.key === 'logo' ? res.data : entry,
      );
      request.setData(updated);
      void refreshSettings();
      notify.success('Logo officiel mis à jour avec succès.');
    } catch (cause) {
      notify.apiError(cause, "Le logo n'a pas pu être téléversé.");
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleDeleteLogo = async () => {
    setIsUploadingLogo(true);
    try {
      const res = await adminService.deleteLogo();
      const updated = (request.data ?? []).map((entry: Setting) =>
        entry.key === 'logo' ? (res.data ?? { ...entry, value: '' }) : entry,
      );
      request.setData(updated);
      void refreshSettings();
      notify.success('Logo officiel supprimé.');
    } catch (cause) {
      notify.apiError(cause, "Le logo n'a pas pu être supprimé.");
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const settings = request.data ?? [];
  const byKey = new Map(settings.map((setting) => [setting.key, setting]));

  const knownKeys = new Set(GROUPS.flatMap((group) => group.keys));
  const others = settings.filter((setting) => !knownKeys.has(setting.key));

  const draftOf = (setting: Setting) => drafts[setting.key] ?? setting.value ?? '';

  const isDirty = (setting: Setting) =>
    drafts[setting.key] !== undefined && drafts[setting.key] !== (setting.value ?? '');

  const setDraft = (key: string, value: string) =>
    setDrafts((previous) => ({ ...previous, [key]: value }));

  /**
   * Enregistre une valeur. Tout part en chaîne : le backend valide `required`,
   * ce qui rejetterait un `false` ou un `0` transmis en JSON natif.
   */
  const save = async (setting: Setting, rawValue: string) => {
    if (savingKey) return;

    setSavingKey(setting.key);

    try {
      const saved = await adminService.updateSetting(setting.key, rawValue);
      const next = saved.data ?? { ...setting, value: rawValue };

      request.setData(
        settings.map((entry) => (entry.key === setting.key ? next : entry)),
      );

      setDrafts((previous) => {
        const next = { ...previous };
        delete next[setting.key];
        return next;
      });

      void refreshSettings();
      notify.success('Paramètre enregistré.');
    } catch (cause) {
      notify.apiError(cause, "Le paramètre n'a pas pu être enregistré.");
    } finally {
      setSavingKey(null);
    }
  };

  const renderSetting = (setting: Setting) => {
    const isSaving = savingKey === setting.key;

    /* Booléen : l'interrupteur enregistre immédiatement. -------------------- */
    if (setting.type === 'boolean') {
      return (
        <FormField
          key={setting.key}
          label={labelOf(setting)}
          orientation="horizontal"
          description={setting.description ?? undefined}
        >
          {(control) => (
            <div className="flex items-center gap-2">
              {isSaving ? <Spinner /> : null}
              <Switch
                id={control.id}
                checked={isTruthy(setting)}
                onCheckedChange={(checked) =>
                  void save(setting, checked ? 'true' : 'false')
                }
                disabled={isSaving}
              />
            </div>
          )}
        </FormField>
      );
    }

    /* Logo officiel : Téléversement de fichier et prévisualisation --------- */
    if (setting.key === 'logo') {
      const logoSrc = storageUrl(setting.value);

      return (
        <div key={setting.key} className="space-y-3">
          <div className="space-y-1">
            <label className="text-sm font-medium leading-none">
              {labelOf(setting)}
            </label>
            <p className="text-xs text-muted-foreground">
              {setting.description ??
                "Téléversez l'image du logo officiel (PNG, JPG, WebP ou SVG — 2 Mo maximum). Il s'affichera dans l'en-tête du site et sur tous les espaces."}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 rounded-xl border bg-muted/20 p-4">
            <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border bg-card p-2 shadow-xs">
              {logoSrc ? (
                <img
                  src={logoSrc}
                  alt="Logo officiel"
                  className="max-h-full max-w-full object-contain"
                />
              ) : (
                <ImageIcon className="size-8 text-muted-foreground/40" />
              )}
            </div>

            <div className="space-y-2">
              <input
                ref={logoInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) void handleLogoFile(file);
                }}
              />

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isUploadingLogo}
                  onClick={() => logoInputRef.current?.click()}
                >
                  {isUploadingLogo ? <Spinner /> : <UploadIcon />}
                  <span>{logoSrc ? 'Remplacer le logo' : 'Téléverser un logo'}</span>
                </Button>

                {logoSrc ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    disabled={isUploadingLogo}
                    onClick={() => void handleDeleteLogo()}
                  >
                    <Trash2Icon />
                    <span>Supprimer</span>
                  </Button>
                ) : null}
              </div>

              <p className="text-xs text-muted-foreground">
                {logoSrc
                  ? 'Logo configuré et actif sur la plateforme.'
                  : 'Aucun logo téléversé (le sigle textuel « BCEF » est affiché par défaut).'}
              </p>
            </div>
          </div>
        </div>
      );
    }

    /* Texte long : zone multiligne. ---------------------------------------- */
    const isLongText = LONG_TEXT_KEYS.has(setting.key);
    const isInteger = setting.type === 'integer';
    const currentValue = draftOf(setting);

    return (
      <div key={setting.key} className="space-y-2">
        <FormField
          label={labelOf(setting)}
          description={setting.description ?? undefined}
        >
          {(control) =>
            isLongText ? (
              <Textarea
                {...control}
                value={currentValue}
                onChange={(event) => setDraft(setting.key, event.target.value)}
                rows={5}
                disabled={isSaving}
              />
            ) : (
              <Input
                {...control}
                type={isInteger ? 'number' : 'text'}
                min={isInteger ? 0 : undefined}
                step={isInteger ? 500 : undefined}
                value={currentValue}
                onChange={(event) => setDraft(setting.key, event.target.value)}
                className={isInteger ? 'tabular-nums' : undefined}
                disabled={isSaving}
              />
            )
          }
        </FormField>

        <div className="flex items-center justify-between gap-3">
          <span className="font-mono text-xs text-muted-foreground">
            {setting.key}
          </span>

          {isDirty(setting) ? (
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={isSaving}
                onClick={() =>
                  setDrafts((previous) => {
                    const next = { ...previous };
                    delete next[setting.key];
                    return next;
                  })
                }
              >
                Annuler
              </Button>
              <Button
                size="sm"
                disabled={isSaving}
                onClick={() => void save(setting, draftOf(setting))}
              >
                {isSaving ? <Spinner /> : null}
                Enregistrer
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    );
  };

  const gatewaySetting = byKey.get('payment_gateway_active');
  const feeSetting = byKey.get('client_lifetime_access_fee');

  return (
    <div className="space-y-6">
      <PageHeader
        title="Paramètres"
        description="Réglages appliqués à chaud, sans redéploiement du site."
      />

      {request.isLoading ? (
        <GroupSkeleton />
      ) : request.error ? (
        <EmptyState
          title="Chargement impossible"
          description={request.error}
          icon={SettingsIcon}
          action={
            <Button variant="outline" onClick={() => void request.reload()}>
              Réessayer
            </Button>
          }
        />
      ) : settings.length === 0 ? (
        <EmptyState
          title="Aucun paramètre"
          description="La table des réglages est vide : lancez le SettingSeeder côté backend."
          icon={SettingsIcon}
        />
      ) : (
        <>
          {gatewaySetting && !isTruthy(gatewaySetting) ? (
            <Alert>
              <TriangleAlertIcon />
              <AlertTitle>Paiement manuel actif</AlertTitle>
              <AlertDescription>
                La passerelle automatique est désactivée : chaque versement doit
                être saisi et confirmé à la main depuis la page Paiements avant
                de débloquer une annonce ou l'accès d'un client.
                {feeSetting?.value
                  ? ` L'accès à vie est actuellement facturé ${formatPrice(feeSetting.value)}.`
                  : null}
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-2">
            {GROUPS.map((group) => {
              const items = group.keys
                .map((key) => byKey.get(key))
                .filter((setting): setting is Setting => setting !== undefined);

              if (items.length === 0) return null;

              const Icon = group.icon;

              return (
                <Card key={group.id}>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Icon className="size-4 text-muted-foreground" />
                      {group.title}
                    </CardTitle>
                    <CardDescription>{group.description}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <FieldGroup>{items.map(renderSetting)}</FieldGroup>
                  </CardContent>
                </Card>
              );
            })}

            {others.length > 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <SlidersHorizontalIcon className="size-4 text-muted-foreground" />
                    Autres réglages
                  </CardTitle>
                  <CardDescription>
                    Clés ajoutées côté backend et non encore décrites ici.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <FieldGroup>{others.map(renderSetting)}</FieldGroup>
                </CardContent>
              </Card>
            ) : null}
          </div>
        </>
      )}
    </div>
  );
}

export default SettingsPage;
