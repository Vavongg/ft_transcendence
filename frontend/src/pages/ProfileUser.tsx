import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { avatarSrc } from "./Avatar";

type Relationship = "self" | "none" | "friends" | "blocked" | "blocked_by";

type PublicProfile = {
  id: number;
  username: string;
  avatar: string | null;
  elo: number;
  createdAt: string;
  relationship: Relationship;
  bio: string | null;
};

const relationLabel: Record<Relationship, string> = {
  self: "you",
  none: "none",
  friends: "friend",
  blocked: "blocked",
  blocked_by: "unavailable",
};

async function fetchPublicProfile(id: string): Promise<PublicProfile | null> {
  const response = await fetch(`/api/users/${id}`, {
    credentials: "include",
  });
  if (!response.ok) {
    return null;
  }
  const body = (await response.json()) as { user: PublicProfile };
  return body.user;
}

export default function ProfileUser() {
  const { id } = useParams<{ id: string }>();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!id) {
      return;
    }
    try {
      const user = await fetchPublicProfile(id);
      if (!user) {
        setError("Impossible de charger le profil.");
        return;
      }
      setProfile(user);
      setError("");
    } catch {
      setError("Serveur indisponible.");
    }
  }, [id]);

  useEffect(() => {
    if (!id) {
      return;
    }
    let cancelled = false;

    fetchPublicProfile(id).then(
      (user) => {
        if (cancelled) {
          return;
        }
        if (!user) {
          setError("Impossible de charger le profil.");
          return;
        }
        setProfile(user);
        setError("");
      },
      () => {
        if (!cancelled) {
          setError("Serveur indisponible.");
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function handleAction(
    url: string,
    method: "POST" | "DELETE",
  ): Promise<void> {
    try {
      const response = await fetch(url, {
        method,
        credentials: "include",
      });
      if (!response.ok) {
        setError("Action impossible.");
        return;
      }
      setError("");
      await load();
    } catch {
      setError("Serveur indisponible.");
    }
  }
  if (!profile) {
    return <p>{error || "Loading..."}</p>;
  }

  const canAddFriend = profile.relationship === "none";
  const canBlock =
    profile.relationship === "none" || profile.relationship === "friends";
  const canUnblock = profile.relationship === "blocked";

  return (
    <div className="rounded-2xl border border-white/10 bg-black/60 p-8 shadow-xl">
      {error && <p className="mb-4 text-sm text-red-400">{error}</p>}
      <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-1 flex-col gap-3">
          <h1 className="text-2xl font-bold">Profil</h1>
          <p>Username : {profile.username}</p>
          <p>ELO : {profile.elo}</p>
          <p>Since : {new Date(profile.createdAt).toLocaleDateString()}</p>
          <p>Relation : {relationLabel[profile.relationship]}</p>
          <p>Bio : {profile.bio || "No bio"}</p>
        </div>

        <div className="flex flex-col items-end gap-3">
          {canAddFriend && (
            <button
              type="button"
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium border-emerald-400/60 bg-emerald-400/10 text-emerald-200`}
              onClick={() =>
                void handleAction(`/api/friends/requests/${profile.id}`, "POST")
              }
            >
              add friend
            </button>
          )}
          {canBlock && (
            <button
              type="button"
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium border-red-400/60 bg-red-400/10 text-red-200`}
              onClick={() =>
                void handleAction(`/api/friends/${profile.id}/block`, "POST")
              }
            >
              block
            </button>
          )}
          {canUnblock && (
            <button
              type="button"
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium border-emerald-400/60 bg-emerald-400/10 text-emerald-200`}
              onClick={() =>
                void handleAction(`/api/friends/${profile.id}/block`, "DELETE")
              }
            >
              unblock
            </button>
          )}
        </div>
        <div className="flex h-40 w-40 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-black/40">
          <img
            src={avatarSrc(profile.avatar)}
            alt={`Avatar de ${profile.username}`}
            className="h-full w-full object-cover"
          />
        </div>
      </div>
    </div>
  );
}
