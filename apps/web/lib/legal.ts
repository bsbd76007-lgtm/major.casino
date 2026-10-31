import { SITE_URL } from '@/lib/site';

export interface OperatorDetails {
  legalName: string;
  tradingName: string;
  registrationNumber: string;
  address: readonly string[];
  jurisdiction: string;
  licenceAuthority: string;
  licenceNumber: string;
  supportEmail: string;
  privacyEmail: string;
  dpoName: string;
  siteUrl: string;
  minimumAge: number;
}

const PLACEHOLDER = '[TO BE COMPLETED]';

export const OPERATOR: OperatorDetails = {
  legalName: PLACEHOLDER,
  tradingName: 'Major Casino',
  registrationNumber: PLACEHOLDER,
  address: [PLACEHOLDER],
  jurisdiction: PLACEHOLDER,
  licenceAuthority: '',
  licenceNumber: '',
  supportEmail: PLACEHOLDER,
  privacyEmail: PLACEHOLDER,
  dpoName: '',
  
  siteUrl: SITE_URL,
  minimumAge: 18,
};

export const IS_LICENSED: boolean =
  OPERATOR.licenceAuthority.trim() !== '' && OPERATOR.licenceNumber.trim() !== '';

export const LEGAL_LAST_UPDATED = '2026-08-29';
