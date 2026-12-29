import { Link } from 'react-router-dom';
import { AdminLoginPage } from './admin/AdminLoginPage';
import { useAuth } from '../context/AuthContext';
import { ROUTES, getRoleHome } from '../routes/routePaths';

export { AdminLoginPage };

export const UnauthorizedPage = () => {
  const { user } = useAuth();
  const homePath = user?.role ? getRoleHome(user.role) : ROUTES.PUBLIC.LOGIN;
  const roleTitle = user?.role ? user.role.replaceAll('_', ' ').toLowerCase() : 'account';

  return (
    <main className="min-h-screen bg-[#070709] text-zinc-100 flex items-center justify-center px-6">
      <section className="max-w-md w-full rounded-2xl border border-white/10 bg-white/[0.03] backdrop-blur-xl p-8 text-center shadow-2xl">
        <p className="text-xs font-mono font-semibold uppercase tracking-[0.16em] text-rose-400">Access Restricted</p>
        <h1 className="mt-2 text-2xl font-bold text-white">You cannot open this page</h1>
        <p className="mt-2 text-sm text-zinc-400">Your {roleTitle} account does not have permission for this portal route.</p>
        <Link to={homePath} className="mt-6 inline-flex h-11 items-center rounded-xl bg-gradient-to-r from-rose-600 to-rose-500 hover:from-rose-500 hover:to-rose-400 px-5 text-sm font-semibold text-white shadow-lg shadow-rose-950/50 transition-all">
          Back to your portal
        </Link>
      </section>
    </main>
  );
};
