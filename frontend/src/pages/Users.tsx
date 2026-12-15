import { useAuth } from '../context/auth';

export default function UsersList() {
  const { user } = useAuth();
  if (!user) {
    return null;
  }
  return (
    <div className="p-6 flex flex-col gap-3 w-full max-w-md rounded-2xl border border-white/10 bg-black/45 shadow-xl ">
      <h1 className="text-2xl font-bold">Users</h1>
      <p> Liste de tous els joueurs, va certanement ressembler a Lobby</p>
    </div>
  );
}