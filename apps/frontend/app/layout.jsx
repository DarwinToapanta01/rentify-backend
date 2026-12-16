import './globals.css';

export const metadata = { title: 'Rentify', description: 'Gestión distribuida de arrendamientos' };

export default function RootLayout({ children }) {
  return <html lang="es"><body>{children}</body></html>;
}
