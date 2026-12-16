// Écran de profil en construction.
import { useAuth } from '../context/auth';

export default function ProfileUser() {
  const { user } = useAuth();
  if (!user) {
    return null;
  }
  return (
    <div className="rounded-2xl border border-white/10 bg-black/60 p-8 shadow-xl">
  <p> a implémenter</p>
</div>
  );
}

