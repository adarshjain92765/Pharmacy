import type { Metadata } from 'next';
import './globals.css';
import ToasterProvider from './ToasterProvider';

export const metadata: Metadata = {
  title: 'PharmaTrust — Blockchain Medicine Tracking',
  description: 'Secure pharmaceutical supply chain on Hyperledger Fabric'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-gray-50 min-h-screen">
        <ToasterProvider />
        {children}
      </body>
    </html>
  );
}
