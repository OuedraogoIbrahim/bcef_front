/**
 * Instructions de paiement manuel.
 *
 * Rendu de la branche `mode: 'manual'` d'une initiation de paiement : le
 * backend a créé un paiement `pending` et attend qu'un administrateur le
 * confirme. La référence est l'information critique — sans elle, l'admin ne
 * peut pas rattacher le versement au compte, d'où le bouton de copie.
 *
 * Le champ « référence de transaction » demandé au client est saisi ici mais
 * n'est pas encore transmissible : aucune route ne permet au client de
 * déclarer son versement (`PATCH /v1/admin/payments/{id}/confirm` est
 * réservée à l'administration). Le bouton compose donc un message WhatsApp
 * ou un e-mail contenant la référence, ce qui aboutit réellement.
 */

import { useState } from 'react';
import {
  BanknoteIcon,
  CheckIcon,
  CopyIcon,
  MailIcon,
  MessageCircleIcon,
  SmartphoneIcon,
} from 'lucide-react';

import { FormField } from '@/components/shared/form-field';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { useSettings } from '@/context/settings-context';
import { PLATFORM } from '@/lib/constants';
import { formatPrice, mailtoHref, whatsappHref } from '@/lib/format';
import type { ManualPaymentInstructions } from '@/types/models';

export interface PaymentInstructionsProps {
  instructions: ManualPaymentInstructions;
  /** Intitulé de ce qui est payé (« Accès à vie », « Annonce … »). */
  label: string;
}

/** Ligne « intitulé / valeur » avec copie optionnelle. */
function InfoRow({
  label,
  value,
  copyable = false,
  strong = false,
}: {
  label: string;
  value: string;
  copyable?: boolean;
  strong?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Presse-papiers refusé (contexte non sécurisé) : la valeur reste
      // sélectionnable à la main, rien de plus à faire.
    }
  };

  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="flex items-center gap-1.5">
        <span
          className={
            strong
              ? 'font-heading text-sm font-semibold tabular-nums'
              : 'text-sm font-medium tabular-nums'
          }
        >
          {value}
        </span>
        {copyable ? (
          <Button
            variant="ghost"
            size="icon-xs"
            onClick={() => void copy()}
            aria-label={`Copier ${label.toLowerCase()}`}
          >
            {copied ? <CheckIcon className="text-emerald-600" /> : <CopyIcon />}
          </Button>
        ) : null}
      </span>
    </div>
  );
}

export function PaymentInstructions({
  instructions,
  label,
}: PaymentInstructionsProps) {
  const { platformName, supportWhatsapp, supportPhone, supportEmail } = useSettings();
  const [reference, setReference] = useState('');

  const amount = formatPrice(instructions.amount, instructions.currency);

  /** Message adressé au support, référence plateforme incluse. */
  const body =
    `Bonjour, j'ai effectué le paiement « ${label} » de ${amount}.\n` +
    `Référence ${platformName} : ${instructions.reference}` +
    (reference.trim()
      ? `\nRéférence de la transaction Orange Money : ${reference.trim()}`
      : '');

  const wa = whatsappHref(supportWhatsapp || supportPhone, body);
  const mail = mailtoHref(
    supportEmail,
    `[${platformName}] Paiement ${instructions.reference}`,
  );

  return (
    <div className="space-y-5">
      <Alert>
        <SmartphoneIcon />
        <AlertTitle>Paiement par {instructions.method ?? 'Orange Money'}</AlertTitle>
        <AlertDescription>
          La passerelle automatique est momentanément désactivée. Effectuez le
          transfert ci-dessous, puis transmettez-nous votre reçu : un
          administrateur confirme le paiement et votre accès s'ouvre.
        </AlertDescription>
      </Alert>

      {/* ------------------------------------------------------------------ */}
      {/* Coordonnées du versement                                          */}
      {/* ------------------------------------------------------------------ */}
      <div className="rounded-xl border bg-card px-4 py-2">
        <InfoRow label="Montant à envoyer" value={amount} strong />
        <Separator />
        <InfoRow
          label="Numéro marchand"
          value={instructions.orange_number ?? 'Non configuré'}
          copyable={Boolean(instructions.orange_number)}
        />
        <Separator />
        <InfoRow
          label="Nom du compte"
          value={instructions.account_name ?? PLATFORM.legalName}
        />
        <Separator />
        <InfoRow label="Référence à rappeler" value={instructions.reference} copyable />
      </div>

      {instructions.note ? (
        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <BanknoteIcon className="mt-0.5 size-3.5 shrink-0" />
          {instructions.note}
        </p>
      ) : null}

      {/* ------------------------------------------------------------------ */}
      {/* Déclaration du versement                                          */}
      {/* ------------------------------------------------------------------ */}
      <div className="space-y-4 rounded-xl border border-dashed bg-muted/40 p-4">
        <div className="space-y-1">
          <h3 className="font-heading text-sm font-semibold">
            Déclarer votre versement
          </h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Saisissez la référence reçue par SMS après le transfert, puis
            envoyez-la nous : la vérification est immédiate.
          </p>
        </div>

        <FormField
          label="Référence de la transaction"
          description="Le code de confirmation Orange Money (facultatif mais accélère la vérification)."
        >
          {(control) => (
            <Input
              {...control}
              value={reference}
              onChange={(event) => setReference(event.target.value)}
              placeholder="Ex. PP250912.1430.C12345"
            />
          )}
        </FormField>

        <div className="flex flex-wrap gap-2">
          {wa ? (
            <Button
              size="sm"
              nativeButton={false}
              render={<a href={wa} target="_blank" rel="noreferrer" />}
            >
              <MessageCircleIcon />
              Envoyer par WhatsApp
            </Button>
          ) : null}
          {mail ? (
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<a href={mail} />}
            >
              <MailIcon />
              Envoyer par e-mail
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default PaymentInstructions;
