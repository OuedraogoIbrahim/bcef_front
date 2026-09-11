/**
 * Vérification d'identité (KYC) du fournisseur.
 *
 * La pièce d'identité conditionne la validation des annonces : sans elle,
 * l'administration refuse la publication. La page sert donc deux usages —
 * déposer la pièce, et suivre l'état de l'examen.
 *
 * ⚠️ Défauts backend connus sur les deux routes d'écriture (documentés dans
 * `provider.service.ts`) :
 *   — `POST /v1/provider/kyc` écrit `expires_at`, colonne absente de la table,
 *     et ne remplit pas `front_file_path` qui est NOT NULL → 500 ;
 *   — `POST /v1/provider/kyc/file` écrit dans `file_path`, colonne absente
 *     (les vraies colonnes sont `front_file_path` / `back_file_path`) → 500.
 *
 * `GET /v1/provider/kyc` fonctionne. La page est donc écrite pour rester
 * utilisable en lecture, et pour **échouer proprement** à l'envoi : un 500 est
 * présenté comme une indisponibilité du service avec le contact du support,
 * jamais comme une erreur de saisie du fournisseur. `expires_at` n'est
 * volontairement pas envoyé — le champ n'existe pas côté base.
 */

import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangleIcon,
  BadgeCheckIcon,
  ClockIcon,
  FileTextIcon,
  MailIcon,
  PhoneIcon,
  SendIcon,
  ShieldCheckIcon,
  UploadIcon,
} from 'lucide-react';

import { FormField } from '@/components/shared/form-field';
import { EmptyState } from '@/components/shared/empty-state';
import { PageHeader } from '@/components/shared/page-header';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { StatusBadge } from '@/components/shared/status-badge';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { Spinner } from '@/components/ui/spinner';
import { useAsync } from '@/hooks/use-async';
import { useSettings } from '@/context/settings-context';
import { getValidationErrors, storageUrl } from '@/lib/api-client';
import {
  IDENTITY_DOCUMENT_TYPE_LABEL,
  IDENTITY_STATUS_META,
  KYC_FILE_RULES,
} from '@/lib/constants';
import { formatDateTime, formatFileSize, mailtoHref, telHref } from '@/lib/format';
import { notify } from '@/lib/notify';
import { providerService } from '@/services/provider.service';
import { paths } from '@/routes/paths';
import type { IdentityDocumentType } from '@/types/models';
import type { SelectOption } from '@/types/ui';

const TYPE_OPTIONS: SelectOption<IdentityDocumentType>[] = (
  Object.keys(IDENTITY_DOCUMENT_TYPE_LABEL) as IdentityDocumentType[]
).map((type) => ({ value: type, label: IDENTITY_DOCUMENT_TYPE_LABEL[type] }));

/**
 * Un 5xx ici ne vient pas du fournisseur : il faut le dire, sinon il croira
 * avoir mal rempli le formulaire et réessaiera indéfiniment.
 */
function isServerFault(cause: unknown): boolean {
  const status = (cause as { response?: { status?: number } })?.response?.status;
  return typeof status === 'number' && status >= 500;
}

export function KycPage() {
  const { platformName, supportPhone, supportEmail } = useSettings();
  const fileInput = useRef<HTMLInputElement>(null);

  const request = useAsync(() => providerService.kyc(), []);
  const identity = request.data;

  const [documentType, setDocumentType] = useState<IdentityDocumentType>('cnib');
  const [documentNumber, setDocumentNumber] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  /** Renseigné quand une route d'écriture répond 5xx. */
  const [serviceDown, setServiceDown] = useState(false);

  const complete = documentNumber.trim().length > 0;

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!complete) return;

    setFieldErrors({});
    setServiceDown(false);
    setIsSaving(true);

    try {
      // `expires_at` est délibérément omis : la colonne n'existe pas.
      const saved = await providerService.submitKyc({
        document_type: documentType,
        document_number: documentNumber.trim(),
      });

      request.setData(saved);
      notify.success('Pièce d\'identité enregistrée. Envoyez maintenant le scan.');
    } catch (cause) {
      if (isServerFault(cause)) {
        setServiceDown(true);
        notify.error("Le service de vérification est momentanément indisponible.");
      } else {
        setFieldErrors(getValidationErrors(cause));
        notify.apiError(cause, "La pièce d'identité n'a pas pu être enregistrée.");
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Réinitialisé tout de suite : rechoisir le même fichier après un échec
    // doit redéclencher l'événement.
    event.target.value = '';
    if (!file) return;

    if (file.size > KYC_FILE_RULES.maxSizeBytes) {
      notify.error(
        `Fichier trop volumineux (${formatFileSize(KYC_FILE_RULES.maxSizeBytes)} maximum).`,
      );
      return;
    }

    setServiceDown(false);
    setIsUploading(true);

    try {
      await providerService.uploadKycFile(file);
      notify.success('Scan envoyé. Votre pièce part en vérification.');
      await request.reload();
    } catch (cause) {
      if (isServerFault(cause)) {
        setServiceDown(true);
        notify.error("L'envoi du scan est momentanément indisponible.");
      } else {
        notify.apiError(cause, "Le scan n'a pas pu être envoyé.");
      }
    } finally {
      setIsUploading(false);
    }
  };

  if (request.isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  if (request.error) {
    return (
      <EmptyState
        title="Chargement impossible"
        description={request.error}
        icon={ShieldCheckIcon}
        action={
          <Button variant="outline" onClick={() => void request.reload()}>
            Réessayer
          </Button>
        }
      />
    );
  }

  const statusMeta = identity ? IDENTITY_STATUS_META[identity.status] : null;
  const frontUrl = identity?.front_file_path
    ? storageUrl(identity.front_file_path)
    : null;
  const backUrl = identity?.back_file_path
    ? storageUrl(identity.back_file_path)
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vérification d'identité"
        description="Une pièce d'identité valide est exigée avant la validation de vos annonces."
        eyebrow={
          identity ? (
            <StatusBadge kind="identity" status={identity.status} withDot />
          ) : null
        }
      />

      {/* ------------------------------------------------------------------ */}
      {/* Indisponibilité du service d'écriture                             */}
      {/* ------------------------------------------------------------------ */}
      {serviceDown ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Service de vérification indisponible</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>
              Le dépôt de pièce d'identité est momentanément hors service côté
              serveur — le problème ne vient pas de votre saisie. Transmettez
              votre pièce au support, qui l'enregistrera manuellement.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                nativeButton={false}
                render={<a href={telHref(supportPhone) ?? undefined} />}
              >
                <PhoneIcon />
                {supportPhone}
              </Button>
              <Button
                size="sm"
                variant="outline"
                nativeButton={false}
                render={
                  <a
                    href={
                      mailtoHref(
                        supportEmail,
                        "Vérification d'identité fournisseur",
                      ) ?? undefined
                    }
                  />
                }
              >
                <MailIcon />
                {supportEmail}
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      ) : null}

      {/* ------------------------------------------------------------------ */}
      {/* État de l'examen                                                  */}
      {/* ------------------------------------------------------------------ */}
      {identity?.status === 'approved' ? (
        <Alert>
          <BadgeCheckIcon />
          <AlertTitle>Identité vérifiée</AlertTitle>
          <AlertDescription>
            Votre pièce a été validée
            {identity.verified_at
              ? ` le ${formatDateTime(identity.verified_at)}`
              : ''}
            . Vos annonces peuvent désormais être validées sans blocage
            d'identité.
          </AlertDescription>
        </Alert>
      ) : null}

      {identity?.status === 'pending' ? (
        <Alert>
          <ClockIcon />
          <AlertTitle>Vérification en cours</AlertTitle>
          <AlertDescription>
            Un administrateur BCEF examine votre pièce. Aucune action de votre
            part n'est nécessaire.
          </AlertDescription>
        </Alert>
      ) : null}

      {identity?.status === 'rejected' ? (
        <Alert variant="destructive">
          <AlertTriangleIcon />
          <AlertTitle>Pièce refusée</AlertTitle>
          <AlertDescription>
            {identity.rejection_reason ??
              'Aucun motif détaillé n\'a été transmis. Déposez une pièce lisible et en cours de validité.'}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <div className="min-w-0 space-y-6">
          {/* ---------------------------------------------------------------- */}
          {/* Étape 1 : les informations de la pièce                          */}
          {/* ---------------------------------------------------------------- */}
          <form
            noValidate
            onSubmit={(event) => void handleSubmit(event)}
            className="space-y-5 rounded-xl border bg-card p-6"
          >
            <div className="space-y-1">
              <p className="text-xs font-medium text-brand-foreground">Étape 1</p>
              <h2 className="font-heading text-base font-semibold">
                Informations de la pièce
              </h2>
              <p className="text-xs text-muted-foreground">
                Elles doivent correspondre exactement à ce qui figure sur le
                document.
              </p>
            </div>

            <Separator />

            {identity ? (
              <dl className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-0.5">
                  <dt className="text-xs text-muted-foreground">Type</dt>
                  <dd className="text-sm font-medium">
                    {IDENTITY_DOCUMENT_TYPE_LABEL[identity.document_type]}
                  </dd>
                </div>
                <div className="space-y-0.5">
                  <dt className="text-xs text-muted-foreground">Numéro</dt>
                  <dd className="font-mono text-sm font-medium">
                    {identity.document_number ?? '—'}
                  </dd>
                </div>
                <div className="space-y-0.5">
                  <dt className="text-xs text-muted-foreground">Déposée le</dt>
                  <dd className="text-sm font-medium">
                    {formatDateTime(identity.created_at)}
                  </dd>
                </div>
                <div className="space-y-0.5">
                  <dt className="text-xs text-muted-foreground">État</dt>
                  <dd className="text-sm font-medium">{statusMeta?.label}</dd>
                </div>
              </dl>
            ) : (
              <FieldGroup>
                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField
                    label="Type de pièce"
                    required
                    error={fieldErrors.document_type}
                  >
                    {(control) => (
                      <SearchableSelect<IdentityDocumentType>
                        id={control.id}
                        options={TYPE_OPTIONS}
                        value={documentType}
                        onValueChange={(next) => setDocumentType(next ?? 'cnib')}
                        placeholder="Choisir"
                        emptyMessage="Aucun type."
                        disabled={isSaving}
                        invalid={Boolean(fieldErrors.document_type)}
                        aria-describedby={control['aria-describedby']}
                      />
                    )}
                  </FormField>

                  <FormField
                    label="Numéro de la pièce"
                    required
                    description="Tel qu'imprimé, sans espace superflu."
                    error={fieldErrors.document_number}
                  >
                    {(control) => (
                      <Input
                        {...control}
                        value={documentNumber}
                        onChange={(event) => setDocumentNumber(event.target.value)}
                        placeholder="B1234567"
                        disabled={isSaving}
                      />
                    )}
                  </FormField>
                </div>

                <Button type="submit" disabled={!complete || isSaving}>
                  {isSaving ? <Spinner /> : <SendIcon />}
                  Enregistrer la pièce
                </Button>
              </FieldGroup>
            )}
          </form>

          {/* ---------------------------------------------------------------- */}
          {/* Étape 2 : le scan                                               */}
          {/* ---------------------------------------------------------------- */}
          <section className="space-y-5 rounded-xl border bg-card p-6">
            <div className="space-y-1">
              <p className="text-xs font-medium text-brand-foreground">Étape 2</p>
              <h2 className="font-heading text-base font-semibold">
                Scan du document
              </h2>
              <p className="text-xs text-muted-foreground">
                Photo ou PDF lisible, coins visibles —{' '}
                {formatFileSize(KYC_FILE_RULES.maxSizeBytes)} maximum.
              </p>
            </div>

            <Separator />

            {frontUrl || backUrl ? (
              <ul className="flex flex-wrap gap-3">
                {frontUrl ? (
                  <li>
                    <Button
                      variant="outline"
                      size="sm"
                      nativeButton={false}
                      render={
                        <a href={frontUrl} target="_blank" rel="noreferrer" />
                      }
                    >
                      <FileTextIcon />
                      Voir le recto
                    </Button>
                  </li>
                ) : null}
                {backUrl ? (
                  <li>
                    <Button
                      variant="outline"
                      size="sm"
                      nativeButton={false}
                      render={
                        <a href={backUrl} target="_blank" rel="noreferrer" />
                      }
                    >
                      <FileTextIcon />
                      Voir le verso
                    </Button>
                  </li>
                ) : null}
              </ul>
            ) : (
              <p className="rounded-lg border border-dashed bg-muted/30 p-4 text-xs text-muted-foreground">
                Aucun scan reçu pour le moment.
              </p>
            )}

            <input
              ref={fileInput}
              type="file"
              accept={KYC_FILE_RULES.accept}
              hidden
              onChange={(event) => void handleFileChange(event)}
            />

            <Button
              variant={frontUrl ? 'outline' : 'default'}
              disabled={isUploading || identity?.status === 'approved'}
              onClick={() => fileInput.current?.click()}
            >
              {isUploading ? <Spinner /> : <UploadIcon />}
              {frontUrl ? 'Remplacer le scan' : 'Envoyer le scan'}
            </Button>

            {identity?.status === 'approved' ? (
              <p className="text-xs text-muted-foreground">
                Votre pièce est validée : plus rien à envoyer.
              </p>
            ) : null}
          </section>
        </div>

        {/* ------------------------------------------------------------------ */}
        {/* Aide latérale                                                     */}
        {/* ------------------------------------------------------------------ */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="space-y-3 rounded-xl border bg-card p-5">
            <h2 className="font-heading text-sm font-semibold">
              Pourquoi cette vérification
            </h2>
            <ul className="space-y-2 text-xs leading-relaxed text-muted-foreground">
              <li>
                Elle protège les acheteurs : sur {platformName}, la transaction
                se conclut hors plateforme, en direct.
              </li>
              <li>
                Elle conditionne la validation de vos annonces par
                l'administration.
              </li>
              <li>
                Votre pièce n'est jamais visible des clients : seuls les
                administrateurs {platformName} y ont accès.
              </li>
            </ul>
          </div>

          <div className="space-y-2.5 rounded-xl border bg-card p-5">
            <h2 className="font-heading text-sm font-semibold">
              Documents acceptés
            </h2>
            <ul className="space-y-1.5 text-xs text-muted-foreground">
              <li>• CNIB en cours de validité</li>
              <li>• Passeport burkinabè ou étranger en cours de validité</li>
            </ul>
            <Separator />
            <Button
              variant="ghost"
              size="sm"
              className="w-full"
              render={<Link to={paths.providerCompany} />}
            >
              Compléter mon profil entreprise
            </Button>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default KycPage;
