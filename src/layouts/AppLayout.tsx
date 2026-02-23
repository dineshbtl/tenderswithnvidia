import { Outlet } from 'react-router-dom';
import { AppSidebar } from '@/components/tender/AppSidebar';
import { MobileHeader } from '@/components/tender/MobileHeader';

export default function AppLayout() {
  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <AppSidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <MobileHeader />
        <main className="flex-1 overflow-y-auto px-4 py-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
