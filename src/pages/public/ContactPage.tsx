/**
 * Page de contact.
 *
 * ⚠️ Le backend n'expose aucune route de messagerie publique. Le formulaire est
 * donc construit en amont, prêt à être branché, mais l'envoi compose pour
 * l'instant un `mailto:` pré-rempli : mieux vaut une action qui aboutit qu'un
 * bouton qui prétend envoyer sans destinataire.
 */

import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClockIcon,
  InfoIcon,
  MailIcon,
  MapPinIcon,
  MessageCircleIcon,
  PhoneIcon,
  SendIcon,
} from 'lucide-react';

import { Section } from '@/components/shared/section';
import { FormField } from '@/components/shared/form-field';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { SearchableSelect } from '@/components/shared/searchable-select';
import { useSettings } from '@/context/settings-context';
import { PLATFORM } from '@/lib/constants';
import { whatsappHref } from '@/lib/format';
import { paths } from '@/routes/paths';
import type { SelectOption } from '@/types/ui';

/** Motifs de contact, repris dans l'objet du message. */
type Subject =
  | 'buyer'
  | 'provider'
  | 'rental'
  | 'transport'
  | 'payment'
  | 'other';

const SUBJECT_OPTIONS: SelectOption<Subject>[] = [
  { value: 'buyer', label: 'Question sur une annonce' },
  { value: 'provider', label: 'Devenir fournisseur' },
  { value: 'rental', label: 'Location de véhicule avec chauffeur' },
  { value: 'transport', label: 'Transport de marchandises' },
  { value: 'payment', label: 'Paiement ou accès à vie' },
  { value: 'other', label: 'Autre demande' },
];

const SUBJECT_LABEL = Object.fromEntries(
  SUBJECT_OPTIONS.map((option) => [option.value, option.label]),
) as Record<Subject, string>;

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  message: '',
};

export function ContactPage() {
  const { platformName, supportPhone, supportWhatsapp, supportEmail } = useSettings();
  const [form, setForm] = useState(EMPTY_FORM);
  const [subject, setSubject] = useState<Subject>('buyer');

  const channels = [
    {
      icon: PhoneIcon,
      label: 'Téléphone',
      value: supportPhone,
      href: `tel:${supportPhone.replace(/\s/g, '')}`,
    },
    ...(supportWhatsapp
      ? [
          {
            icon: MessageCircleIcon,
            label: 'WhatsApp',
            value: supportWhatsapp,
            href: whatsappHref(supportWhatsapp) ?? undefined,
          },
        ]
      : []),
    {
      icon: MailIcon,
      label: 'E-mail',
      value: supportEmail,
      href: `mailto:${supportEmail}`,
    },
  ];

  const update = (key: keyof typeof EMPTY_FORM) => (value: string) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const complete = form.name.trim() !== '' && form.message.trim() !== '';

  /** Compose le brouillon d'e-mail avec les informations saisies. */
  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!complete) return;

    const body = [
      `Nom : ${form.name.trim()}`,
      form.email.trim() ? `E-mail : ${form.email.trim()}` : null,
      form.phone.trim() ? `Téléphone : ${form.phone.trim()}` : null,
      '',
      form.message.trim(),
    ]
      .filter((line) => line !== null)
      .join('\n');

    const href =
      `mailto:${supportEmail}` +
      `?subject=${encodeURIComponent(`[${platformName}] ${SUBJECT_LABEL[subject]}`)}` +
      `&body=${encodeURIComponent(body)}`;

    window.location.href = href;
  };

  return (
    <Section width="default">
      <div className="mb-8 max-w-2xl space-y-3">
        <Badge variant="secondary">Contact</Badge>
        <h1 className="font-heading text-3xl font-semibold tracking-tight text-balance">
          Une question ? Notre équipe répond
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Pour une question sur une annonce précise, le plus rapide reste de
          joindre directement le fournisseur depuis la page de l'annonce.
        </p>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.4fr_1fr]">
        {/* ---------------------------------------------------------------- */}
        {/* Formulaire                                                      */}
        {/* ---------------------------------------------------------------- */}
        <form noValidate onSubmit={handleSubmit} className="min-w-0">
          <Alert className="mb-6">
            <InfoIcon />
            <AlertTitle>Envoi par messagerie</AlertTitle>
            <AlertDescription>
              Votre message ouvre un brouillon dans votre logiciel de messagerie,
              pré-rempli et adressé à {supportEmail}.
            </AlertDescription>
          </Alert>

          <FieldGroup>
            <FormField label="Votre nom" required>
              {(control) => (
                <Input
                  {...control}
                  value={form.name}
                  onChange={(event) => update('name')(event.target.value)}
                  placeholder="Nom et prénom"
                  autoComplete="name"
                />
              )}
            </FormField>

            <div className="grid gap-5 sm:grid-cols-2">
              <FormField label="E-mail">
                {(control) => (
                  <Input
                    {...control}
                    type="email"
                    value={form.email}
                    onChange={(event) => update('email')(event.target.value)}
                    placeholder="vous@exemple.bf"
                    autoComplete="email"
                  />
                )}
              </FormField>

              <FormField label="Téléphone">
                {(control) => (
                  <Input
                    {...control}
                    type="tel"
                    value={form.phone}
                    onChange={(event) => update('phone')(event.target.value)}
                    placeholder="70 00 00 00"
                    autoComplete="tel"
                  />
                )}
              </FormField>
            </div>

            <FormField label="Motif" required>
              {(control) => (
                <SearchableSelect<Subject>
                  id={control.id}
                  options={SUBJECT_OPTIONS}
                  value={subject}
                  onValueChange={(next) => setSubject(next ?? 'other')}
                  clearable={false}
                />
              )}
            </FormField>

            <FormField
              label="Votre message"
              required
              description="Précisez la référence de l'annonce si votre demande la concerne."
            >
              {(control) => (
                <Textarea
                  {...control}
                  rows={6}
                  value={form.message}
                  onChange={(event) => update('message')(event.target.value)}
                  placeholder="Décrivez votre besoin…"
                />
              )}
            </FormField>

            <Button type="submit" size="lg" disabled={!complete}>
              <SendIcon />
              Préparer mon message
            </Button>
          </FieldGroup>
        </form>

        {/* ---------------------------------------------------------------- */}
        {/* Coordonnées et raccourcis                                       */}
        {/* ---------------------------------------------------------------- */}
        <aside className="space-y-4">
          <div className="space-y-4 rounded-xl border bg-card p-5">
            <h2 className="font-heading text-sm font-semibold">Nous joindre</h2>

            {channels.map((channel) => (
              <a
                key={channel.label}
                href={channel.href}
                className="flex items-start gap-3 rounded-lg p-2 -mx-2 transition-colors hover:bg-muted"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-muted text-brand-foreground">
                  <channel.icon className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs text-muted-foreground">
                    {channel.label}
                  </span>
                  <span className="block truncate text-sm font-medium">
                    {channel.value}
                  </span>
                </span>
              </a>
            ))}

            <div className="flex items-start gap-3 p-2 -mx-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                <MapPinIcon className="size-4" />
              </span>
              <span>
                <span className="block text-xs text-muted-foreground">Adresse</span>
                <span className="block text-sm font-medium">{PLATFORM.city}</span>
              </span>
            </div>

            <div className="flex items-start gap-3 p-2 -mx-2">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                <ClockIcon className="size-4" />
              </span>
              <span>
                <span className="block text-xs text-muted-foreground">
                  Horaires
                </span>
                <span className="block text-sm font-medium">
                  Lundi — vendredi, 8h à 18h
                </span>
              </span>
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-dashed bg-brand-muted/40 p-5">
            <h2 className="font-heading text-sm font-semibold">
              Réponses immédiates
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Beaucoup de demandes se règlent sans nous : le catalogue est libre
              d'accès et les coordonnées des fournisseurs se débloquent en une
              fois.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                render={<Link to={paths.catalog} />}
              >
                Voir les annonces
              </Button>
              <Button
                variant="outline"
                size="sm"
                render={<Link to={paths.becomeProvider} />}
              >
                Devenir fournisseur
              </Button>
            </div>
          </div>
        </aside>
      </div>
    </Section>
  );
}

export default ContactPage;
