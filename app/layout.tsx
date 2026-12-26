import type { Metadata } from 'next';
import './globals.css';
import './qualities.css';
import './batch-links.css';
import './green-studio.css';

export const metadata: Metadata = {
  title: 'Media Desk — Audio & Video Downloader',
  description: 'Download permitted audio and video links in one workspace.'
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
