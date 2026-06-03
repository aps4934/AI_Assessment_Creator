import type { Metadata } from 'next';
import { Manrope, Fraunces } from 'next/font/google';
import './styles.css';

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope' });
const fraunces = Fraunces({ subsets: ['latin'], variable: '--font-fraunces' });

export const metadata: Metadata = {
  title: 'VedaAI Assessment Creator',
  description: 'Create, generate, and present AI-powered assessment papers with a teacher-friendly workflow.'
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body className={`${manrope.variable} ${fraunces.variable}`}>
        {children}
      </body>
    </html>
  );
}
