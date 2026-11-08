import type { Metadata } from 'next';

import { MessengerLanding } from '@/app/(information)/about-messenger/MessengerLanding';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Messenger',
  description:
    'A private messenger with end-to-end encrypted personal chats, disappearing messages and no phone number at sign-up.',
  path: '/about-messenger',
});

export default function AboutMessengerPage() {
  return <MessengerLanding />;
}
