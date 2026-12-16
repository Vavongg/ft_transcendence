import { useAuth } from '../context/auth';

export default function Ranking() {
  const { user } = useAuth();
  if (!user) {
    return null;
  }
  return (
    <div className="p-6 flex flex-col gap-3 w-full max-w-md rounded-2xl border border-white/10 bg-black/45 shadow-xl ">
      <h1 className="text-2xl font-bold">Top ELO </h1>
      <p> A definir ici: Je vous laisse gerer ca. </p>
    </div>
  );
}