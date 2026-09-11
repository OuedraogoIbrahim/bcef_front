/**
 * Fragments partagés par les quatre écrans d'authentification (trois logins +
 * l'inscription client). Ils vivent ici plutôt que dans `components/shared`
 * parce qu'ils n'ont de sens que dans la coquille `AuthLayout`.
 */

import { useState } from 'react';
import type { ReactNode } from 'react';
import { EyeIcon, EyeOffIcon, OctagonAlertIcon } from 'lucide-react';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from '@/components/ui/input-group';
import type { ControlProps } from '@/components/shared/form-field';

/** Titre + accroche d'un écran d'authentification. */
export function AuthHeading({
  title,
  description,
}: {
  title: string;
  description?: ReactNode;
}) {
  return (
    <div className="mb-6 space-y-1.5">
      <h1 className="font-heading text-2xl font-semibold tracking-tight">{title}</h1>
      {description ? (
        <p className="text-sm text-muted-foreground">{description}</p>
      ) : null}
    </div>
  );
}

/**
 * Erreur globale du formulaire (401, 403, panne réseau). Les 422 ne passent pas
 * par ici : elles s'affichent sous les champs concernés.
 */
export function AuthError({ message }: { message?: string | null }) {
  if (!message) return null;

  return (
    <Alert variant="destructive">
      <OctagonAlertIcon />
      <AlertTitle>Connexion impossible</AlertTitle>
      <AlertDescription>{message}</AlertDescription>
    </Alert>
  );
}

export interface PasswordInputProps extends Partial<ControlProps> {
  name?: string;
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  disabled?: boolean;
}

/** Champ mot de passe avec bascule de visibilité. */
export function PasswordInput({
  name = 'password',
  value,
  onValueChange,
  placeholder = '••••••••',
  autoComplete = 'current-password',
  disabled = false,
  ...control
}: PasswordInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <InputGroup>
      <InputGroupInput
        {...control}
        name={name}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        placeholder={placeholder}
        autoComplete={autoComplete}
        disabled={disabled}
      />
      <InputGroupAddon align="inline-end">
        <InputGroupButton
          onClick={() => setVisible((previous) => !previous)}
          aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
          aria-pressed={visible}
          disabled={disabled}
        >
          {visible ? <EyeOffIcon /> : <EyeIcon />}
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  );
}
