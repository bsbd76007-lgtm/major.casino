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

// Company details go here when they are ready. Left empty, the documents read
// as Major Casino with contact through the support chat; filled in, the legal
// name, registration and emails appear in them on their own.
export const OPERATOR: OperatorDetails = {
  legalName: '',
  tradingName: 'Major Casino',
  registrationNumber: '',
  address: [],
  jurisdiction: '',
  licenceAuthority: '',
  licenceNumber: '',
  supportEmail: '',
  privacyEmail: '',
  dpoName: '',
  
  siteUrl: SITE_URL,
  minimumAge: 18,
};

export const IS_LICENSED: boolean =
  OPERATOR.licenceAuthority.trim() !== '' && OPERATOR.licenceNumber.trim() !== '';

export const LEGAL_LAST_UPDATED = '2026-08-29';
