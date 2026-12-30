import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'BriefReady — Turn a vague client request into a brief you can defend',
  description:
    'Paste a vague client request. BriefReady drafts an editable brief with quoted evidence, three honest labels (Confirmed, Unclear, Missing), a delivery checklist and questions ranked by impact.',
  applicationName: 'BriefReady',
  authors: [{ name: 'TechVanta' }],
  keywords: ['client brief', 'project scoping', 'freelance', 'requirements', 'BriefReady', 'TechVanta'],
  openGraph: {
    title: 'BriefReady — The model suggests. Our code decides.',
    description:
      'Turn a vague client request into an evidence-backed brief, delivery checklist and ranked client questions.',
    type: 'website',
    siteName: 'BriefReady',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'BriefReady — The model suggests. Our code decides.',
    description:
      'Turn a vague client request into an evidence-backed brief, delivery checklist and ranked client questions.',
  },
};

export const viewport: Viewport = {
  themeColor: '#0B0F19',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-ink font-sans text-paper antialiased">{children}</body>
    </html>
  );
}
