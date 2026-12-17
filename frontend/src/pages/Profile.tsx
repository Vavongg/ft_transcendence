import { useCallback, useEffect, useState } from 'react';

type PrivateProfile = {
    id: number;
    username: string;
    email: string;
    avatar: string | null;
    elo: number;
    createdAt: string;
    relationship: 'self';
};

export default function Profile() {
  const [profile, setProfile] = useState<PrivateProfile | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
          try {
              const response = await fetch(`/api/auth/me`, {
              credentials: 'include',
          });
  
          if (!response.ok) {
              setError('Impossible de charger le profil.');
              return;
          }
          const body = (await response.json()) as { user: PrivateProfile };
          setProfile(body.user);
          setError('');
          } 
          catch {
              setError('Serveur indisponible.');
          }
      }, []);

      useEffect(() => {
        void load();
    }, [load]);

    if (!profile) {
        return <p>{error || 'Loading...'}</p>;
    }

    
  return (
        <div className="rounded-2xl border border-white/10 bg-black/60 p-8 shadow-xl">
            {error && <p className="mb-4 text-sm text-red-400">{error}</p>}
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
                <div className="flex flex-1 flex-col gap-3">
                    <h1 className="text-2xl font-bold">Profil</h1>
                    <p>Username : {profile.username}</p>
                    <p>email : {profile.email}</p>
                    <p>ELO : {profile.elo}</p>
                    <p>Since :{' '}{new Date(profile.createdAt).toLocaleDateString()}</p>
                </div>
                <div className="flex h-40 w-40 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-black/40">
                    {profile.avatar ? (
                        <img
                        src={profile.avatar}
                        alt={`Avatar de ${profile.username}`}
                        className="h-full w-full object-cover"
                        />
                    ) : (
                    <span className="text-4xl font-bold text-white/50">
                        {profile.username[0]?.toUpperCase()}
                    </span>
                    )}
                </div>
            </div>
        </div>
    );
}



