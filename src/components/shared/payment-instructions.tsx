/**
 * Instructions de paiement manuel.
 *
 * Rendu de la branche `mode: 'manual'` d'une initiation de paiement : le
 * backend fonctionne en mode manuel / guichet. Les coordonnées du compte
 * marchand Orange Money sont affichées ainsi que les numéros officiels
 * du support (WhatsApp et téléphone) pour confirmer directement le règlement.
 */

import { useState } from 'react';
import {
  BanknoteIcon,
  CheckIcon,
  CopyIcon,
  MessageCircleIcon,
  PhoneCallIcon,
  SmartphoneIcon,
} from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useSettings } from '@/context/settings-context';
import { PLATFORM } from '@/lib/constants';
import { formatPrice, whatsappHref } from '@/lib/format';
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
  const { supportWhatsapp, supportPhone } = useSettings();

  const amount = formatPrice(instructions.amount, instructions.currency);

  /** Message WhatsApp pré-rempli adressé au service client */
  const body = `Bonjour, j'ai effectué le versement pour « ${label} » d'un montant de ${amount} via Orange Money. Merci de valider la confirmation.`;

  const wa = whatsappHref(supportWhatsapp || supportPhone, body);

  return (
    <div className="space-y-5">
      <Alert>
        <SmartphoneIcon />
        <AlertTitle>Paiement par {instructions.method ?? 'Orange Money'}</AlertTitle>
        <AlertDescription>
          Effectuez votre transfert vers les coordonnées ci-dessous, puis transmettez
          votre confirmation directement à notre équipe pour validation immédiate.
        </AlertDescription>
      </Alert>

      {/* ------------------------------------------------------------------ */}
      {/* Coordonnées du versement                                          */}
      {/* ------------------------------------------------------------------ */}
      <div className="rounded-xl border bg-card px-4 py-2">
        <InfoRow label="Montant à envoyer" value={amount} strong />
        <Separator />
        <InfoRow
          label="Numéro marchand Orange Money"
          value={instructions.orange_number ?? 'Non configuré'}
          copyable={Boolean(instructions.orange_number)}
        />
        <Separator />
        <InfoRow
          label="Nom du compte"
          value={instructions.account_name ?? PLATFORM.legalName}
        />
      </div>

      {instructions.note ? (
        <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <BanknoteIcon className="mt-0.5 size-3.5 shrink-0" />
          <span>{instructions.note}</span>
        </p>
      ) : null}

      {/* ------------------------------------------------------------------ */}
      {/* Confirmation & Contacts directs                                    */}
      {/* ------------------------------------------------------------------ */}
      <div className="space-y-4 rounded-xl border bg-muted/30 p-4">
        <div className="space-y-1">
          <h3 className="font-heading text-sm font-semibold">
            Confirmer votre versement
          </h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Une fois le transfert effectué, contactez directement notre équipe pour
            transmettre votre capture d'écran ou reçu et valider votre annonce :
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {/* WhatsApp */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border bg-card p-3.5">
            <div className="flex items-start gap-2.5">
              <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-600 dark:text-emerald-400">
                <MessageCircleIcon className="size-4" />
              </div>
              <div className="space-y-0.5">
                <span className="text-xs font-medium text-muted-foreground">
                  WhatsApp direct
                </span>
                <p className="font-heading text-sm font-semibold text-foreground">
                  {supportWhatsapp || 'Non configuré'}
                </p>
              </div>
            </div>
            {wa ? (
              <Button
                size="sm"
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                nativeButton={false}
                render={<a href={wa} target="_blank" rel="noreferrer" />}
              >
                <MessageCircleIcon />
                <span>Ouvrir WhatsApp</span>
              </Button>
            ) : null}
          </div>

          {/* Téléphone support */}
          <div className="flex flex-col justify-between gap-3 rounded-xl border bg-card p-3.5">
            <div className="flex items-start gap-2.5">
              <div className="rounded-lg bg-primary/10 p-2 text-primary">
                <PhoneCallIcon className="size-4" />
              </div>
              <div className="space-y-0.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Téléphone support
                </span>
                <p className="font-heading text-sm font-semibold text-foreground">
                  {supportPhone || 'Non configuré'}
                </p>
              </div>
            </div>
            {supportPhone ? (
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                nativeButton={false}
                render={<a href={`tel:${supportPhone.replace(/\s+/g, '')}`} />}
              >
                <PhoneCallIcon />
                <span>Appeler directement</span>
              </Button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export default PaymentInstructions;
