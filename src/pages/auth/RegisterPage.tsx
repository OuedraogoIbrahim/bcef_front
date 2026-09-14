/**
 * Inscription client. Le backend attend `first_name`, `last_name`, `phone`,
 * `password` et `password_confirmation` — pas de champ `name` ni de choix de
 * type de compte (les fournisseurs sont créés par l'administration).
 *
 * L'inscription ne donne pas l'accès à vie : à l'arrivée dans l'espace client,
 * le bandeau d'activation invite à le régler.
 */

import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { FormField } from '@/components/shared/form-field';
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
import { notify } from '@/lib/notify';
import { paths } from '@/routes/paths';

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
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [form, setForm] = useState(EMPTY_FORM);
  const [accepted, setAccepted] = useState(false);
  /** Vérification locale : évite un aller-retour serveur pour une faute de frappe. */
  const [mismatch, setMismatch] = useState<string | null>(null);

  const action = useAsyncAction(register);

  const update = (key: keyof typeof EMPTY_FORM) => (value: string) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (form.password !== form.password_confirmation) {
      setMismatch('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setMismatch(null);

    const user = await action.run({
      ...form,
      first_name: form.first_name.trim(),
      last_name: form.last_name.trim(),
      email: form.email.trim(),
      // Le backend attend les 8 chiffres nationaux ; l'indicatif est fixe.
      phone: form.phone.replace(/\s/g, ''),
    });
    if (!user) return;

    notify.success('Compte créé', {
      description: 'Activez votre accès à vie pour joindre les fournisseurs.',
    });

    const redirect = searchParams.get('redirect');
    navigate(redirect || paths.clientActivate, { replace: true });
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <AuthHeading
        title="Créer un compte"
        description="Quelques informations suffisent pour commencer à contacter les fournisseurs."
      />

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
          description="Numéro sur lequel les fournisseurs pourront vous rappeler."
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
            J'accepte que BCEF me mette en relation avec les fournisseurs. Les
            transactions se concluent directement entre les parties.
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
