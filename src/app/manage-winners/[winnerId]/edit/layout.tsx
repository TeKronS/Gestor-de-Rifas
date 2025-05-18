import type { Metadata } from 'next';

export const metadata: Metadata = {
  robots: {
    index: false,
    follow: true, // Puedes cambiarlo a false si tampoco quieres que se sigan los enlaces de esta página
  },
};

export default function EditWinnerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
