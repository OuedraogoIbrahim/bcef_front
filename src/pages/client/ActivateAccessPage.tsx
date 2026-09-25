/**
 * Activation de l'accès à vie.
 *
 * Cœur du modèle économique côté acheteur. Trois états successifs :
 *
 *  1. accès déjà actif      → confirmation, plus rien à régler ;
 *  2. rien d'initié         → présentation de l'offre et bouton de règlement ;
 *  3. paiement initié       → passerelle (redirection) ou instructions manuelles.
 *
 * Le backend décide du mode : `POST /v1/client/payments/activate` répond
 * `mode: 'gateway'` avec une `payment_url`, ou `mode: 'manual'` avec des
 * instructions. Particularité à connaître : un paiement déjà en cours arrive
 * en **422** avec le paiement existant dans `data` — c'est une information, pas
 * une erreur de saisie, et cette page la traite comme telle.
 */

import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRightIcon,
  BadgeCheckIcon,
  ClockIcon,
  InfoIcon,
  MessageCircleIcon,
  PhoneIcon,
  SparklesIcon,
  UsersIcon,
} from 'lucide-react';

import { OrangeMoneyGatewayForm } from '@/components/shared/orange-money-gateway-form';
import { PageHeader } from '@/components/shared/page-header';
import { PaymentInstructions } from '@/components/shared/payment-instructions';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { Spinner } from '@/components/ui/spinner';
import { useAuth } from '@/hooks/use-auth';
import { useSettings } from '@/context/settings-context';
import { getErrorMessage, isApiError } from '@/lib/api-client';
import { formatPrice } from '@/lib/format';
import { notify } from '@/lib/notify';
import { clientService } from '@/services/client.service';
import { paths } from '@/routes/paths';
import type { PaymentInitiation } from '@/types/models';

/** Ce que l'accès débloque, énoncé sans détour. */
const BENEFITS = [
  {
    icon: PhoneIcon,
    title: 'Téléphone et WhatsApp directs',
    description:
      'Appelez ou écrivez au fournisseur depuis la fiche de l\'annonce, sans intermédiaire.',
  },
  {
    icon: UsersIcon,
    title: 'Tous les fournisseurs',
    description:
      "L'accès n'est pas lié à une annonce : il couvre l'ensemble du catalogue, véhicules, électroménager, transport et location.",
  },
  {
    icon: BadgeCheckIcon,
    title: 'Sans limite de durée',
    description:
      'Un seul règlement, définitif. Aucun abonnement, aucune commission sur vos achats.',
  },
];

export function ActivateAccessPage() {
  const { user, hasLifetimeAccess, refreshUser } = useAuth();
  const { platformName, supportPhone, supportEmail, clientLifetimeAccessFee, currency } = useSettings();
  const [searchParams] = useSearchParams();

  const [initiation, setInitiation] = useState<PaymentInitiation | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  /** Message du 422 : un paiement existe déjà, ce n'est pas une erreur. */
  const [notice, setNotice] = useState<string | null>(null);
  const [isGatewaySubmitting, setIsGatewaySubmitting] = useState(false);

  /** Annonce d'où vient le client, pour l'y ramener une fois l'accès ouvert. */
  const redirect = searchParams.get('redirect');

  // Un accès confirmé côté admin n'apparaît qu'après rechargement du profil :
  // on le tente une fois à l'arrivée, sans bruit si ça échoue.
  useEffect(() => {
    if (!hasLifetimeAccess) void refreshUser().catch(() => undefined);
    // Volontairement au montage seulement.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /**
   * Lance le règlement.
   *
   * L'action n'est pas confiée à `useAsyncAction` : le 422 doit être trié à la
   * main puisque, dans les trois cas où le backend l'émet, il s'agit d'une
   * information (accès déjà ouvert, paiement déjà confirmé, paiement en
   * attente) et non d'une erreur de saisie.
   */
  const handleActivate = async () => {
    setIsPending(true);
    setError(null);
    setNotice(null);

    try {
      const result = await clientService.activateAccount({
        payment_method: 'orange_money',
        phone_number: user?.phone ?? undefined,
      });

      setInitiation(result);

      if (result.mode === 'gateway') {
        notify.info('Mode Orange Money sélectionné. Veuillez saisir votre code OTP.');
        return;
      }

      notify.info('Instructions de paiement générées');
    } catch (cause) {
      if (isApiError(cause) && cause.response?.status === 422) {
        const message =
          cause.response.data?.message ??
          'Un paiement est déjà en cours pour votre compte.';

        setNotice(message);
        notify.info(message);
        await refreshUser().catch(() => undefined);
        return;
      }

      setError(getErrorMessage(cause, "L'activation n'a pas pu être lancée."));
      notify.apiError(cause, "L'activation n'a pas pu être lancée.");
    } finally {
      setIsPending(false);
    }
  };

  /** « J'ai payé » : recharge le profil et dit franchement où ça en est. */
  const handleCheck = async () => {
    setIsChecking(true);

    try {
      const fresh = await refreshUser();

      if (fresh?.has_lifetime_access) notify.success('Votre accès est ouvert.');
      else notify.info('Le paiement n\'est pas encore confirmé.');
    } catch (cause) {
      notify.apiError(cause, 'Vérification impossible pour le moment.');
    } finally {
      setIsChecking(false);
    }
  };

  /* ------------------------------------------------------------------------ */
  /* 1. Accès déjà actif                                                      */
  /* ------------------------------------------------------------------------ */
  if (hasLifetimeAccess) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Votre accès à vie est actif"
          description="Les coordonnées des fournisseurs sont visibles sur toutes les annonces."
          eyebrow={
            <Badge className="gap-1.5">
              <BadgeCheckIcon className="size-3" />
              Compte activé
            </Badge>
          }
        />

        <div className="rounded-xl border bg-card p-6">
          <span className="mb-4 grid size-11 place-items-center rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
            <BadgeCheckIcon className="size-5" />
          </span>
          <h2 className="font-heading text-lg font-semibold tracking-tight">
            Tout est en ordre
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-muted-foreground">
            Vous n'avez plus rien à régler. Ouvrez n'importe quelle annonce : le
            téléphone, le WhatsApp et l'e-mail du fournisseur s'affichent
            directement dans le bloc de contact.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button render={<Link to={redirect || paths.catalog} />}>
              {redirect ? "Revenir à l'annonce" : 'Parcourir les annonces'}
              <ArrowRightIcon />
            </Button>
            <Button
              variant="outline"
              render={<Link to={paths.clientPayments} />}
            >
              Voir mes paiements
            </Button>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* 2 et 3. Offre, puis instructions une fois le paiement initié             */
  /* ------------------------------------------------------------------------ */
  return (
    <div className="space-y-6">
      <PageHeader
        title="Activer mon accès à vie"
        description="Un règlement unique pour joindre directement tous les fournisseurs de la plateforme."
        eyebrow={
          <Badge variant="secondary" className="gap-1.5">
            <SparklesIcon className="size-3" />
            Accès à vie
          </Badge>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="min-w-0 space-y-6">
          {error ? (
            <Alert variant="destructive">
              <InfoIcon />
              <AlertTitle>Activation impossible</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          {notice ? (
            <Alert>
              <ClockIcon />
              <AlertTitle>Paiement déjà enregistré</AlertTitle>
              <AlertDescription>
                {notice} Vous n'avez rien à régler deux fois : dès qu'un
                administrateur confirme le versement, votre accès s'ouvre.
                Utilisez le bouton de vérification pour actualiser.
              </AlertDescription>
            </Alert>
          ) : null}

          {initiation?.mode === 'manual' ? (
            <PaymentInstructions
              instructions={initiation.instructions}
              label={`Accès à vie ${platformName}`}
            />
          ) : initiation?.mode === 'gateway' ? (
            <OrangeMoneyGatewayForm
              amount={initiation.amount ?? clientLifetimeAccessFee}
              currency={initiation.currency ?? currency}
              label={`Accès à vie ${platformName}`}
              defaultPhone={initiation.user_phone || user?.phone || ''}
              isSubmitting={isGatewaySubmitting}
              onSubmit={async ({ phone, otp }) => {
                setIsGatewaySubmitting(true);
                try {
                  const res = await clientService.gatewayActivate({ phone, otp });
                  notify.success(res.message);
                  await refreshUser();
                } catch (cause) {
                  notify.apiError(cause, 'Échec du paiement Orange Money.');
                  throw cause;
                } finally {
                  setIsGatewaySubmitting(false);
                }
              }}
              onCancel={() => setInitiation(null)}
            />
          ) : (
            <div className="space-y-5 rounded-xl border bg-card p-6">
              <div className="space-y-1.5">
                <h2 className="font-heading text-lg font-semibold tracking-tight">
                  Ce que l'accès débloque
                </h2>
                <p className="text-sm text-muted-foreground">
                  L'accès complet au catalogue, aux annonces et aux coordonnées
                  directes des fournisseurs est réservé aux comptes activés.
                </p>
              </div>

              <Separator />

              <ul className="space-y-4">
                {BENEFITS.map((benefit) => (
                  <li key={benefit.title} className="flex gap-3">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-muted text-brand-foreground">
                      <benefit.icon className="size-4" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-medium">
                        {benefit.title}
                      </span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                        {benefit.description}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-xs leading-relaxed text-muted-foreground">
            Les transactions se concluent directement entre vous et le
            fournisseur. {platformName} n'intervient ni dans la négociation ni
            dans le paiement du bien ou du service, et ne perçoit aucune
            commission dessus.
          </p>
        </div>

        {/* ------------------------------------------------------------------ */}
        {/* Récapitulatif et déclenchement                                    */}
        {/* ------------------------------------------------------------------ */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <div className="space-y-4 rounded-xl border bg-brand-muted/50 p-5">
            <div className="space-y-1">
              <p className="text-xs text-muted-foreground">Montant unique</p>
              {/* Le montant définitif est celui renvoyé par l'API : tant qu'aucun
                  paiement n'est initié, le tarif reste communiqué par le backend. */}
              <p className="font-heading text-3xl font-semibold tracking-tight">
                {initiation?.mode === 'manual'
                  ? formatPrice(
                      initiation.instructions.amount,
                      initiation.instructions.currency,
                    )
                  : initiation?.mode === 'gateway' && initiation.amount
                    ? formatPrice(initiation.amount, initiation.currency)
                    : formatPrice(clientLifetimeAccessFee, currency)}
              </p>
              <p className="text-xs text-muted-foreground">
                Payable une seule fois, sans reconduction.
              </p>
            </div>

            <Button
              size="lg"
              className="w-full"
              onClick={() => void handleActivate()}
              disabled={isPending || initiation !== null || notice !== null}
            >
              <span style={{ display: 'contents' }}>
                {isPending ? <Spinner /> : <SparklesIcon />}
              </span>
              <span>{initiation || notice ? 'Paiement initié' : 'Régler mon accès'}</span>
            </Button>

            {initiation || notice ? (
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => void handleCheck()}
                disabled={isChecking}
              >
                <span style={{ display: 'contents' }}>
                  {isChecking ? <Spinner /> : null}
                </span>
                <span>J'ai payé — vérifier mon accès</span>
              </Button>
            ) : null}
          </div>

          <div className="space-y-2 rounded-xl border bg-card p-5">
            <h3 className="font-heading text-sm font-semibold">Besoin d'aide ?</h3>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Notre équipe confirme les paiements manuels dans la journée
              ouvrée.
            </p>
            <div className="flex flex-col gap-1.5 pt-1">
              <a
                href={`tel:${supportPhone.replace(/\s/g, '')}`}
                className="inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
              >
                <PhoneIcon className="size-3.5 text-muted-foreground" />
                {supportPhone}
              </a>
              <a
                href={`mailto:${supportEmail}`}
                className="inline-flex items-center gap-1.5 text-sm font-medium hover:underline"
              >
                <MessageCircleIcon className="size-3.5 text-muted-foreground" />
                Écrire au support
              </a>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default ActivateAccessPage;
