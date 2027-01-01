import { Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { DemoBanner } from './DemoBanner';
import { MobileNav } from './MobileNav';
import { Sidebar } from './Sidebar';

export function AppLayout() {
  const { profile } = useAuth();

  if (!profile) {
    return null;
  }

  return (
    <div className="min-h-screen bg-paper md:flex">
      <Sidebar profile={profile} />
      <div className="flex min-w-0 flex-1 flex-col">
        <DemoBanner />
        <MobileNav profile={profile} />
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-24 md:px-8 md:py-8 md:pb-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
