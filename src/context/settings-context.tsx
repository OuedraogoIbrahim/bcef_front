import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';

import { PLATFORM } from '@/lib/constants';
import { catalogService } from '@/services/catalog.service';

export interface PlatformSettings {
  platformName: string;
  logo: string;
  supportPhone: string;
  supportWhatsapp: string;
  supportEmail: string;
  currency: string;
  paymentGatewayActive: boolean;
  paymentOrangeMerchantNumber: string;
  paymentManualInstructions: string;
  manualPaymentOrangeNumber: string;
  manualPaymentAccountName: string;
  clientLifetimeAccessFee: number;
  rawSettings: Record<string, any>;
  isLoading: boolean;
  refreshSettings: () => Promise<void>;
}

const DEFAULT_SETTINGS: PlatformSettings = {
  platformName: '',
  logo: '',
  supportPhone: '',
  supportWhatsapp: '',
  supportEmail: '',
  currency: 'XOF',
  paymentGatewayActive: false,
  paymentOrangeMerchantNumber: '',
  paymentManualInstructions: '',
  manualPaymentOrangeNumber: '',
  manualPaymentAccountName: '',
  clientLifetimeAccessFee: 10000,
  rawSettings: {},
  isLoading: true,
  refreshSettings: async () => {},
};

const SettingsContext = createContext<PlatformSettings>(DEFAULT_SETTINGS);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Record<string, any>>({});
  const [isLoading, setIsLoading] = useState(true);

  const fetchSettings = useCallback(async () => {
    try {
      const data = await catalogService.settings();
      setSettings(data);
    } catch {
      // Ignorer l'erreur pour s'appuyer sur les valeurs de repli
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchSettings();
  }, [fetchSettings]);

  const platformName = settings.platform_name || (isLoading ? '' : PLATFORM.name);
  const logo = settings.logo || '';
  const supportPhone = settings.support_phone || (isLoading ? '' : PLATFORM.supportPhone);
  const supportWhatsapp =
    settings.support_whatsapp || (isLoading ? '' : settings.support_phone || PLATFORM.supportPhone);
  const supportEmail = settings.support_email || (isLoading ? '' : PLATFORM.supportEmail);
  const currency = settings.currency || 'XOF';
  const paymentGatewayActive =
    settings.payment_gateway_active === true ||
    settings.payment_gateway_active === 'true' ||
    settings.payment_gateway_active === 1 ||
    settings.payment_gateway_active === '1';
  const paymentOrangeMerchantNumber =
    settings.payment_orange_merchant_number || '';
  const paymentManualInstructions =
    settings.payment_manual_instructions || '';
  const manualPaymentOrangeNumber =
    settings.manual_payment_orange_number || settings.payment_orange_merchant_number || '';
  const manualPaymentAccountName =
    settings.manual_payment_account_name || '';
  const clientLifetimeAccessFee = Number(
    settings.client_lifetime_access_fee ?? 10000,
  );

  return (
    <SettingsContext.Provider
      value={{
        platformName,
        logo,
        supportPhone,
        supportWhatsapp,
        supportEmail,
        currency,
        paymentGatewayActive,
        paymentOrangeMerchantNumber,
        paymentManualInstructions,
        manualPaymentOrangeNumber,
        manualPaymentAccountName,
        clientLifetimeAccessFee,
        rawSettings: settings,
        isLoading,
        refreshSettings: fetchSettings,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): PlatformSettings {
  return useContext(SettingsContext);
}
