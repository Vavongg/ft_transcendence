import { useAuth } from '../context/auth';

export default function MatchHistory() {
  const { user } = useAuth();
  if (!user) {
    return null;
  }
  return (
    <div className="p-6 flex flex-col gap-3 w-full max-w-md rounded-2xl border border-white/10 bg-black/45 shadow-xl ">
      <h1 className="text-2xl font-bold">Match History</h1>
      <p> Je vous laisse gerer cette liste</p>
    </div>
  );
}