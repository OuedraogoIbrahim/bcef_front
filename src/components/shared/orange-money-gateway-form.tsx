/**
 * Formulaire de paiement automatique Orange Money.
 *
 * Rendu de la branche `mode: 'gateway'` : demande le numéro de téléphone
 * du client/fournisseur et le code d'autorisation OTP pour prélever directement
 * le montant via l'API Orange Money (ou sa simulation).
 */

import { useState } from 'react';
import { KeyRoundIcon, ShieldCheckIcon, SmartphoneIcon } from 'lucide-react';

import { FormField } from '@/components/shared/form-field';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { formatPrice } from '@/lib/format';
import type { Currency } from '@/types/api';

export interface OrangeMoneyGatewayFormProps {
  amount: number | string;
  currency?: Currency;
  label: string;
  defaultPhone?: string;
  isSubmitting?: boolean;
  onSubmit: (data: { phone: string; otp: string }) => Promise<void>;
  onCancel?: () => void;
}

export function OrangeMoneyGatewayForm({
  amount,
  currency = 'XOF',
  label,
  defaultPhone = '',
  isSubmitting = false,
  onSubmit,
  onCancel,
}: OrangeMoneyGatewayFormProps) {
  const [phone, setPhone] = useState(defaultPhone);
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);

  const formattedAmount = formatPrice(amount, currency);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!phone.trim()) {
      setError('Veuillez renseigner votre numéro Orange Money.');
      return;
    }

    if (!otp.trim() || otp.trim().length < 4) {
      setError('Veuillez saisir le code d\'autorisation OTP (au moins 4 chiffres).');
      return;
    }

    try {
      await onSubmit({ phone: phone.trim(), otp: otp.trim() });
    } catch (cause: any) {
      setError(cause?.message || 'Échec de la validation du paiement.');
    }
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-5">
      <Alert className="border-orange-500/30 bg-orange-500/5 text-orange-950 dark:text-orange-200">
        <SmartphoneIcon className="text-orange-600" />
        <AlertTitle className="text-orange-700 dark:text-orange-300 font-semibold">
          Paiement direct Orange Money
        </AlertTitle>
        <AlertDescription className="text-xs leading-relaxed text-muted-foreground">
          Règlement instantané et sécurisé. Votre demande sera validée immédiatement dès validation de l'opération.
        </AlertDescription>
      </Alert>

      {/* ------------------------------------------------------------------ */}
      {/* Récapitulatif du montant                                           */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex items-center justify-between rounded-xl border bg-card p-4">
        <div className="space-y-0.5">
          <span className="text-xs text-muted-foreground">Objet du règlement</span>
          <p className="font-heading text-sm font-semibold text-foreground line-clamp-1">
            {label}
          </p>
        </div>
        <div className="text-right">
          <span className="text-xs text-muted-foreground">Montant à débiter</span>
          <p className="font-heading text-lg font-bold text-emerald-600 tabular-nums">
            {formattedAmount}
          </p>
        </div>
      </div>

      {error ? (
        <p className="rounded-lg bg-destructive/10 p-2.5 text-xs font-medium text-destructive">
          {error}
        </p>
      ) : null}

      {/* ------------------------------------------------------------------ */}
      {/* Saisie Numéro & Code OTP                                           */}
      {/* ------------------------------------------------------------------ */}
      <div className="space-y-4 rounded-xl border bg-muted/20 p-4">
        <FormField
          label="Numéro de téléphone Orange Money"
          required
          description="Le numéro qui sera débité du montant indiqué."
        >
          {(control) => (
            <div className="relative">
              <Input
                {...control}
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Ex. 70 00 00 00 ou +226 70 00 00 00"
                disabled={isSubmitting}
                className="pl-9"
              />
              <SmartphoneIcon className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            </div>
          )}
        </FormField>

        <FormField
          label="Code d'autorisation (OTP)"
          required
          description="Générez votre code temporaire sur votre téléphone (ex: via *144*4*6*montant#)."
        >
          {(control) => (
            <div className="relative">
              <Input
                {...control}
                type="text"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="Ex. 123456"
                maxLength={8}
                disabled={isSubmitting}
                className="pl-9 font-mono tracking-widest"
              />
              <KeyRoundIcon className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            </div>
          )}
        </FormField>
      </div>

      {/* ------------------------------------------------------------------ */}
      {/* Actions                                                           */}
      {/* ------------------------------------------------------------------ */}
      <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            disabled={isSubmitting}
            onClick={onCancel}
          >
            Annuler
          </Button>
        ) : null}

        <Button
          type="submit"
          className="bg-orange-600 hover:bg-orange-700 text-white"
          disabled={isSubmitting || !phone.trim() || !otp.trim()}
        >
          <span style={{ display: 'contents' }}>
            {isSubmitting ? <Spinner /> : <ShieldCheckIcon />}
          </span>
          <span>
            {isSubmitting
              ? 'Paiement en cours…'
              : `Valider le paiement (${formattedAmount})`}
          </span>
        </Button>
      </div>
    </form>
  );
}

export default OrangeMoneyGatewayForm;
