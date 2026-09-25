/**
 * Formulaire de connexion commun aux trois espaces.
 *
 * Les trois écrans partagent exactement le même contrat (`POST
 * v1/{space}/auth/login` avec e-mail + mot de passe) : seuls le titre, le
 * texte d'accroche et les liens secondaires changent. On factorise donc le
 * formulaire ici et chaque page ne décrit que son habillage.
 */

import { useState } from 'react';
import type { ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormField } from '@/components/shared/form-field';
import { Button } from '@/components/ui/button';
import { FieldGroup } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Spinner } from '@/components/ui/spinner';
import { useAsyncAction } from '@/hooks/use-async';
import { useAuth } from '@/hooks/use-auth';
import { notify } from '@/lib/notify';
import { fullName } from '@/lib/format';
import { SPACE_HOME_PATH } from '@/types/auth';
import type { AuthSpace } from '@/types/auth';
import { paths } from '@/routes/paths';

import { AuthError, AuthHeading, PasswordInput } from './auth-parts';

export interface LoginFormProps {
  space: AuthSpace;
  title: string;
  description?: ReactNode;
  /** Lien secondaire sous le bouton (inscription, autre espace…). */
  footer?: ReactNode;
  submitLabel?: string;
  /** Complète le formulaire, par exemple avec les comptes de démonstration. */
  children?: ReactNode;
}

export function LoginForm({
  space,
  title,
  description,
  footer,
  submitLabel = 'Se connecter',
  children,
}: LoginFormProps) {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const action = useAsyncAction(login);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const user = await action.run(space, { email: email.trim(), password });
    if (!user) return;

    notify.success(`Bienvenue, ${fullName(user)}`);

    // Un client sans accès à vie doit directement être orienté vers la page d'activation
    const redirect = searchParams.get('redirect');
    const destination =
      space === 'client' && !user.has_lifetime_access
        ? paths.clientActivate
        : redirect || SPACE_HOME_PATH[space];
    navigate(destination, { replace: true });
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <AuthHeading title={title} description={description} />

      <FieldGroup>
        <AuthError message={action.error} />

        <FormField label="Adresse e-mail" required error={action.fieldErrors.email}>
          {(control) => (
            <Input
              {...control}
              name="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="vous@exemple.bf"
              autoComplete="email"
              autoFocus
              disabled={action.isPending}
            />
          )}
        </FormField>

        <FormField
          label="Mot de passe"
          required
          error={action.fieldErrors.password}
        >
          {(control) => (
            <PasswordInput
              {...control}
              value={password}
              onValueChange={setPassword}
              disabled={action.isPending}
            />
          )}
        </FormField>

        <Button type="submit" size="lg" disabled={action.isPending}>
          <span style={{ display: 'contents' }}>
            {action.isPending ? <Spinner /> : null}
          </span>
          <span>{submitLabel}</span>
        </Button>

        {children}
      </FieldGroup>

      {footer ? (
        <div className="mt-6 text-center text-sm text-muted-foreground">{footer}</div>
      ) : null}
    </form>
  );
}

export default LoginForm;
