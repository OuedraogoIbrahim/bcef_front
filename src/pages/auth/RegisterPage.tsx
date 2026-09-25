/**
 * Inscription client — avec flux de paiement post-inscription.
 *
 * Après la création du compte, le comportement dépend du mode de paiement
 * configuré en base (setting `payment_gateway_active`) :
 *
 *  - Gateway (true)  → on initie immédiatement le paiement et on affiche le
 *                      formulaire OTP Orange Money. Le succès active le compte
 *                      et redirige vers l'espace client.
 *  - Manuel (false)  → le compte est créé, on affiche les instructions de
 *                      virement et on invite le client à contacter le support
 *                      pour la validation.
 *
 * Les fournisseurs sont créés par l'administration uniquement.
 */

import { useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  BadgeCheckIcon,
  ClockIcon,
  InfoIcon,
  MessageCircleIcon,
  PhoneIcon,
  SparklesIcon,
} from 'lucide-react';

import { OrangeMoneyGatewayForm } from '@/components/shared/orange-money-gateway-form';
import { PaymentInstructions } from '@/components/shared/payment-instructions';
import { FormField } from '@/components/shared/form-field';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@/components/ui/input-group';
import { Spinner } from '@/components/ui/spinner';
import { useAsyncAction } from '@/hooks/use-async';
import { useAuth } from '@/hooks/use-auth';
import { useSettings } from '@/context/settings-context';
import { getErrorMessage, isApiError } from '@/lib/api-client';
import { formatPrice } from '@/lib/format';
import { notify } from '@/lib/notify';
import { clientService } from '@/services/client.service';
import { paths } from '@/routes/paths';
import type { PaymentInitiation } from '@/types/models';

import { AuthError, AuthHeading, PasswordInput } from './auth-parts';

const EMPTY_FORM = {
  first_name: '',
  last_name: '',
  email: '',
  phone: '',
  password: '',
  password_confirmation: '',
};

export function RegisterPage() {
  const { register, refreshUser, isAuthenticated, hasLifetimeAccess } = useAuth();
  const {
    platformName,
    paymentGatewayActive,
    clientLifetimeAccessFee,
    currency,
    supportPhone,
    supportEmail,
    supportWhatsapp,
  } = useSettings();

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [form, setForm] = useState(EMPTY_FORM);
  const [accepted, setAccepted] = useState(false);
  const [mismatch, setMismatch] = useState<string | null>(null);

  /** Étape post-inscription : null = formulaire, 'payment' = flux paiement */
  const [registeredPhone, setRegisteredPhone] = useState<string | null>(null);
  const [initiation, setInitiation] = useState<PaymentInitiation | null>(null);
  const [isInitiating, setIsInitiating] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [isGatewaySubmitting, setIsGatewaySubmitting] = useState(false);
  const [paymentSuccess, setPaymentSuccess] = useState(false);

  const hasRegisteredRef = useRef(false);
  const action = useAsyncAction(register);

  // Si l'utilisateur est déjà connecté avant de venir sur la page et n'est pas dans le flux d'inscription
  if (isAuthenticated && !hasRegisteredRef.current && registeredPhone === null) {
    return <Navigate to={hasLifetimeAccess ? paths.clientHome : paths.clientActivate} replace />;
  }

  const update = (key: keyof typeof EMPTY_FORM) => (value: string) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  /* ---------------------------------------------------------------------- */
  /* Inscription                                                             */
  /* ---------------------------------------------------------------------- */
  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (form.password !== form.password_confirmation) {
      setMismatch('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setMismatch(null);

    const phone = form.phone.replace(/\s/g, '');
    hasRegisteredRef.current = true;
    setRegisteredPhone(phone);

    const user = await action.run({
      ...form,
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      email: form.email.trim(),
      phone,
    });
    if (!user) {
      hasRegisteredRef.current = false;
      setRegisteredPhone(null);
      return;
    }

    notify.success('Compte créé avec succès !');

    // Lancer immédiatement le paiement et afficher le flux approprié
    await initiatePayment(phone);
  };

  /* ---------------------------------------------------------------------- */
  /* Initiation du paiement                                                 */
  /* ---------------------------------------------------------------------- */
  const initiatePayment = async (phone: string) => {
    setIsInitiating(true);
    setPaymentError(null);

    try {
      const result = await clientService.activateAccount({
        payment_method: 'orange_money',
        phone_number: phone,
      });

      setInitiation(result);

      if (result.mode === 'gateway') {
        notify.info('Saisissez votre code OTP pour finaliser le paiement.');
      } else {
        notify.info('Effectuez votre virement selon les instructions ci-dessous.');
      }
    } catch (cause) {
      if (isApiError(cause) && cause.response?.status === 422) {
        const existingData = cause.response.data?.data;
        if (paymentGatewayActive) {
          setInitiation({
            mode: 'gateway',
            amount: existingData?.amount ?? clientLifetimeAccessFee,
            currency: existingData?.currency ?? currency,
            method: 'Orange Money',
            user_phone: phone,
          });
          notify.info('Saisissez votre code OTP pour finaliser le paiement.');
          return;
        }
        if (existingData?.instructions) {
          setInitiation({
            mode: 'manual',
            amount: existingData.amount ?? clientLifetimeAccessFee,
            currency: existingData.currency ?? currency,
            instructions: existingData.instructions,
          });
          return;
        }
        const msg = cause.response.data?.message ?? 'Un paiement est déjà en cours.';
        setPaymentError(msg);
        return;
      }
      const msg = getErrorMessage(cause, "L'initiation du paiement a échoué.");
      setPaymentError(msg);
    } finally {
      setIsInitiating(false);
    }
  };

  /* ---------------------------------------------------------------------- */
  /* Confirmation paiement OTP                                               */
  /* ---------------------------------------------------------------------- */
  const handleGatewaySubmit = async ({ phone, otp }: { phone: string; otp: string }) => {
    setIsGatewaySubmitting(true);
    try {
      const res = await clientService.gatewayActivate({ phone, otp });
      notify.success(res.message || 'Paiement validé — votre accès est actif !');
      setPaymentSuccess(true);
      await refreshUser();

      const redirect = searchParams.get('redirect');
      navigate(redirect || paths.clientHome, { replace: true });
    } catch (cause) {
      notify.apiError(cause, 'Échec du paiement Orange Money.');
      throw cause;
    } finally {
      setIsGatewaySubmitting(false);
    }
  };

  /* ---------------------------------------------------------------------- */
  /* Rendu — Phase de paiement                                              */
  /* ---------------------------------------------------------------------- */
  if (registeredPhone !== null) {
    // Chargement de l'initiation
    if (isInitiating) {
      return (
        <div className="space-y-4">
          <AuthHeading
            title="Activation de votre accès"
            description="Initialisation du paiement en cours…"
          />
          <div className="flex justify-center py-8">
            <Spinner className="size-8 text-primary" />
          </div>
        </div>
      );
    }

    // Erreur d'initiation
    if (paymentError && !initiation) {
      return (
        <div className="space-y-4">
          <AuthHeading
            title="Compte créé"
            description="Une erreur est survenue lors de l'initialisation du paiement."
          />
          <Alert variant="destructive">
            <InfoIcon />
            <AlertTitle>Paiement non initié</AlertTitle>
            <AlertDescription>{paymentError}</AlertDescription>
          </Alert>
          <div className="rounded-xl border bg-muted/40 p-4 space-y-3">
            <p className="text-sm font-medium">
              Votre compte est créé. Contactez-nous pour finaliser l'activation :
            </p>
            <div className="flex flex-col gap-2">
              {supportPhone ? (
                <a
                  href={`tel:${supportPhone.replace(/\s/g, '')}`}
                  className="inline-flex items-center gap-2 text-sm font-medium hover:underline"
                >
                  <PhoneIcon className="size-4 text-primary" />
                  {supportPhone}
                </a>
              ) : null}
              {supportEmail ? (
                <a
                  href={`mailto:${supportEmail}`}
                  className="inline-flex items-center gap-2 text-sm font-medium hover:underline"
                >
                  <MessageCircleIcon className="size-4 text-primary" />
                  {supportEmail}
                </a>
              ) : null}
            </div>
          </div>
          <Button
            className="w-full"
            onClick={() => {
              navigate(paths.clientActivate, { replace: true });
            }}
          >
            Aller à l'activation
          </Button>
        </div>
      );
    }

    // Mode gateway → formulaire OTP
    if (initiation?.mode === 'gateway') {
      return (
        <div className="space-y-4">
          <AuthHeading
            title="Finaliser le paiement"
            description={`Réglez ${formatPrice(initiation.amount ?? clientLifetimeAccessFee, initiation.currency ?? currency)} pour activer votre accès à vie et contacter les fournisseurs.`}
          />
          <OrangeMoneyGatewayForm
            amount={initiation.amount ?? clientLifetimeAccessFee}
            currency={initiation.currency ?? currency}
            label={`Accès à vie ${platformName}`}
            defaultPhone={initiation.user_phone || registeredPhone}
            isSubmitting={isGatewaySubmitting}
            onSubmit={handleGatewaySubmit}
            onCancel={() => {
              // Permettre de sauter le paiement et aller vers l'espace client
              navigate(paths.clientActivate, { replace: true });
            }}
          />
          <p className="text-center text-xs text-muted-foreground">
            Vous pouvez effectuer ce paiement plus tard depuis votre espace client.
          </p>
        </div>
      );
    }

    // Mode manuel → instructions de virement
    if (initiation?.mode === 'manual') {
      return (
        <div className="space-y-4">
          <AuthHeading
            title="Compte créé — Paiement manuel"
            description="Effectuez votre virement selon les instructions ci-dessous. Notre équipe activera votre compte dans la journée."
          />
          <PaymentInstructions
            instructions={initiation.instructions}
            label={`Accès à vie ${platformName}`}
          />
          <Alert>
            <ClockIcon />
            <AlertTitle>Validation en cours</AlertTitle>
            <AlertDescription>
              Dès confirmation du virement par notre équipe, votre accès à vie sera activé.
              Vous pouvez également contacter le support directement pour accélérer la validation.
            </AlertDescription>
          </Alert>
          <Button
            className="w-full"
            onClick={() => navigate(paths.clientActivate, { replace: true })}
          >
            <BadgeCheckIcon />
            Aller à mon espace
          </Button>
        </div>
      );
    }

    // paymentGatewayActive = false mais pas d'initiation réussie → fallback manuel
    return (
      <div className="space-y-4">
        <AuthHeading
          title="Compte créé !"
          description="Pour accéder aux coordonnées des fournisseurs, vous devez activer votre accès à vie."
        />
        <Alert>
          <SparklesIcon />
          <AlertTitle>Activation requise</AlertTitle>
          <AlertDescription>
            Votre compte est prêt. Contactez notre équipe pour effectuer le paiement unique de{' '}
            <strong>{formatPrice(clientLifetimeAccessFee, currency)}</strong> et obtenir votre
            accès à vie.
          </AlertDescription>
        </Alert>
        <div className="rounded-xl border bg-muted/40 p-4 space-y-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Contacts — {platformName}
          </p>
          <div className="flex flex-col gap-2">
            {supportPhone ? (
              <a
                href={`tel:${supportPhone.replace(/\s/g, '')}`}
                className="inline-flex items-center gap-2 text-sm font-medium hover:underline"
              >
                <PhoneIcon className="size-4 text-primary shrink-0" />
                {supportPhone}
              </a>
            ) : null}
            {supportWhatsapp ? (
              <a
                href={`https://wa.me/${supportWhatsapp.replace(/[^0-9]/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 text-sm font-medium hover:underline"
              >
                <MessageCircleIcon className="size-4 text-emerald-600 shrink-0" />
                {supportWhatsapp}
              </a>
            ) : null}
            {supportEmail ? (
              <a
                href={`mailto:${supportEmail}`}
                className="inline-flex items-center gap-2 text-sm font-medium hover:underline"
              >
                <MessageCircleIcon className="size-4 text-primary shrink-0" />
                {supportEmail}
              </a>
            ) : null}
          </div>
        </div>
        <Button
          className="w-full"
          onClick={() => navigate(paths.clientActivate, { replace: true })}
        >
          Accéder à mon espace
        </Button>
      </div>
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Rendu — Formulaire d'inscription                                        */
  /* ---------------------------------------------------------------------- */
  return (
    <form onSubmit={(e) => void handleSubmit(e)} noValidate>
      <AuthHeading
        title="Créer un compte"
        description="Quelques informations suffisent pour commencer à contacter les fournisseurs."
      />

      {/* Aperçu du montant de l'accès à vie (affiché que la passerelle soit active ou non) */}
      {clientLifetimeAccessFee > 0 ? (
        <div className="mb-5 flex items-center justify-between rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
          <div>
            <p className="text-xs text-muted-foreground">Accès à vie requis après inscription</p>
            <p className="font-heading text-base font-bold text-primary">
              {formatPrice(clientLifetimeAccessFee, currency)}
            </p>
          </div>
          <SparklesIcon className="size-5 text-primary/60" />
        </div>
      ) : null}

      <FieldGroup>
        <AuthError message={action.error} />

        <div className="grid gap-5 sm:grid-cols-2">
          <FormField label="Prénom" required error={action.fieldErrors.first_name}>
            {(control) => (
              <Input
                {...control}
                name="first_name"
                value={form.first_name}
                onChange={(event) => update('first_name')(event.target.value)}
                autoComplete="given-name"
                autoFocus
                disabled={action.isPending}
              />
            )}
          </FormField>

          <FormField label="Nom" required error={action.fieldErrors.last_name}>
            {(control) => (
              <Input
                {...control}
                name="last_name"
                value={form.last_name}
                onChange={(event) => update('last_name')(event.target.value)}
                autoComplete="family-name"
                disabled={action.isPending}
              />
            )}
          </FormField>
        </div>

        <FormField label="Adresse e-mail" required error={action.fieldErrors.email}>
          {(control) => (
            <Input
              {...control}
              name="email"
              type="email"
              value={form.email}
              onChange={(event) => update('email')(event.target.value)}
              placeholder="vous@exemple.bf"
              autoComplete="email"
              disabled={action.isPending}
            />
          )}
        </FormField>

        <FormField
          label="Téléphone"
          required
          error={action.fieldErrors.phone}
        >
          {(control) => (
            <InputGroup>
              <InputGroupAddon>
                <InputGroupText>+226</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                {...control}
                name="phone"
                type="tel"
                inputMode="numeric"
                value={form.phone}
                onChange={(event) => update('phone')(event.target.value)}
                placeholder="70 00 00 00"
                autoComplete="tel-national"
                disabled={action.isPending}
              />
            </InputGroup>
          )}
        </FormField>

        <FormField
          label="Mot de passe"
          required
          description="8 caractères minimum."
          error={action.fieldErrors.password}
        >
          {(control) => (
            <PasswordInput
              {...control}
              value={form.password}
              onValueChange={update('password')}
              autoComplete="new-password"
              disabled={action.isPending}
            />
          )}
        </FormField>

        <FormField
          label="Confirmer le mot de passe"
          required
          error={mismatch ?? action.fieldErrors.password_confirmation}
        >
          {(control) => (
            <PasswordInput
              {...control}
              name="password_confirmation"
              value={form.password_confirmation}
              onValueChange={update('password_confirmation')}
              autoComplete="new-password"
              disabled={action.isPending}
            />
          )}
        </FormField>

        <Field orientation="horizontal">
          <Checkbox
            id="accept-terms"
            checked={accepted}
            onCheckedChange={setAccepted}
            disabled={action.isPending}
            className="mt-0.5"
          />
          <FieldLabel
            htmlFor="accept-terms"
            className="text-sm font-normal text-muted-foreground"
          >
            J'accepte que {platformName || 'la plateforme'} me mette en relation avec les
            fournisseurs. Les transactions se concluent directement entre les parties.
          </FieldLabel>
        </Field>

        <Button type="submit" size="lg" disabled={action.isPending || !accepted}>
          <span style={{ display: 'contents' }}>
            {action.isPending ? <Spinner /> : null}
          </span>
          <span>Créer mon compte</span>
        </Button>
      </FieldGroup>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Vous avez déjà un compte ?{' '}
        <Link
          to={paths.login}
          className="font-medium text-primary underline-offset-4 hover:underline"
        >
          Se connecter
        </Link>
      </p>
    </form>
  );
}

export default RegisterPage;
