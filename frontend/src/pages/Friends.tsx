import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLobbySocket } from "../context/lobbySocket";

type FriendUser = {
  id: number;
  username: string;
  avatar: string | null;
};

type PlayerStatus = "idle" | "matchmaking" | "in_game";
type DisplayStatus = PlayerStatus | "offline";
type LobbyPlayer = { userId: number; username: string; status: PlayerStatus };

type FriendsOverview = {
  friends: FriendUser[];
  incomingRequests: FriendUser[];
  blocked: FriendUser[];
};

type FriendsTab = "friends" | "blocked";

async function fetchFriends(): Promise<FriendsOverview | null> {
  const response = await fetch("/api/friends", {
    credentials: "include",
  });
  if (!response.ok) {
    return null;
  }
  return (await response.json()) as FriendsOverview;
}

export default function Friends() {
  const [data, setData] = useState<FriendsOverview | null>(null);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<FriendsTab>("friends");
  const [lobbyPlayers, setLobbyPlayers] = useState<LobbyPlayer[]>([]);
  const { socket } = useLobbySocket();

  const statusClass: Record<DisplayStatus, string> = {
    idle: "border-emerald-400/60 bg-emerald-400/10 text-emerald-200",
    matchmaking: "border-amber-400/60 bg-amber-400/10 text-amber-200",
    in_game: "border-red-400/60 bg-red-400/10 text-red-200",
    offline: "border-white/20 bg-white/10 text-white/60",
  };

  const load = useCallback(async () => {
    try {
      const overview = await fetchFriends();
      if (!overview) {
        setError("Impossible de charger la liste.");
        return;
      }
      setData(overview);
      setError("");
    } catch {
      setError("Serveur indisponible.");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    fetchFriends().then(
      (overview) => {
        if (cancelled) {
          return;
        }
        if (!overview) {
          setError("Impossible de charger la liste.");
          return;
        }
        setData(overview);
        setError("");
      },
      () => {
        if (!cancelled) setError("Serveur indisponible.");
      },
    );

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!socket) {
      return;
    }

    const onState = (state: { players: LobbyPlayer[] }) =>
      setLobbyPlayers(state.players);
    const onConnect = () => socket.emit("lobby:get");

    socket.on("lobby:state", onState);
    socket.on("connect", onConnect);
    socket.emit("lobby:get");

    return () => {
      socket.off("lobby:state", onState);
      socket.off("connect", onConnect);
    };
  }, [socket]);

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
  if (!data) {
    return <p>{error || "Loading..."}</p>;
  }
  return (
    <div className="flex flex-col gap-3 w-full rounded-2xl border border-white/10 bg-black/60 p-8 shadow-xl ">
      <h1 className="text-2xl font-bold">
        <strong>FRIENDS</strong>
      </h1>
      {error && <p className="text-sm text-red-400">{error}</p>}
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Incoming requests</h2>
        {data.incomingRequests.length === 0 ? (
          <p className="text-sm text-white/60">No incoming request.</p>
        ) : (
          <ul className="w-full overflow-hidden rounded-xl border border-white/10">
            {data.incomingRequests.map((user) => (
              <li
                key={user.id}
                className="flex items-center gap-3 px-4 py-3 odd:bg-white/5 even:bg-white/10 hover:bg-white/15"
              >
                <strong className="min-w-32 truncate">{user.username}</strong>
                <span aria-hidden="true" className="text-white/30">
                  {" "}
                  |{" "}
                </span>
                <span className="ml-auto text-sm text-white/60">
                  <Link
                    to={`/users/${user.id}`}
                    className="ml-auto text-sm text-white/60 hover:text-white"
                  >
                    see profile
                  </Link>
                </span>
                <span aria-hidden="true" className="text-white/30">
                  {" "}
                  |{" "}
                </span>
                <span className="ml-auto text-sm text-white/60">
                  <button
                    type="button"
                    className="border-emerald-400/60 bg-emerald-400/10 text-emerald-200 inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium"
                    onClick={() =>
                      void handleAction(
                        `/api/friends/requests/${user.id}/accept`,
                        "POST",
                      )
                    }
                  >
                    accept
                  </button>
                </span>
                <span aria-hidden="true" className="text-white/30">
                  {" "}
                  |{" "}
                </span>
                <span className="ml-auto text-sm text-white/60">
                  <button
                    type="button"
                    className="border-red-400/60 bg-red-400/10 text-red-200 inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium"
                    onClick={() =>
                      void handleAction(
                        `/api/friends/requests/${user.id}/reject`,
                        "POST",
                      )
                    }
                  >
                    reject
                  </button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <div className="h-0.5 w-full bg-white/50" />
      <section className="flex flex-col gap-3">
        <div
          role="tablist"
          aria-label="Friends and blocked users"
          className="mb-3 flex gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "friends"}
            onClick={() => setActiveTab("friends")}
            className={`flex-1 rounded px-2 py-1 ${activeTab === "friends" ? "bg-black/35 text-white" : "bg-white/10 text-white/75"}`}
          >
            <strong>Friends</strong>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "blocked"}
            onClick={() => setActiveTab("blocked")}
            className={`flex-1 rounded px-2 py-1 ${activeTab === "blocked" ? "bg-black/35 text-white" : "bg-white/10 text-white/75"}`}
          >
            <strong>Blocked</strong>
          </button>
        </div>

        <div
          className={
            activeTab === "friends"
              ? "flex min-h-0 flex-1 flex-col gap-3"
              : "hidden"
          }
        >
          {data.friends.length === 0 ? (
            <p className="text-sm text-white/60">No friend yet.</p>
          ) : (
            <ul className="w-full overflow-hidden rounded-xl border border-white/10">
              {data.friends.map((user) => {
                const status: DisplayStatus =
                  lobbyPlayers.find((player) => player.userId === user.id)
                    ?.status ?? "offline";

                return (
                  <li
                    key={user.id}
                    className="flex overflow-x-scroll items-center gap-3 px-4 py-3 odd:bg-white/5 even:bg-white/10 hover:bg-white/15"
                  >
                    <strong className="min-w-32 truncate">
                      {user.username}
                    </strong>

                    <span aria-hidden="true" className="text-white/30">
                      |
                    </span>

                    <span className="ml-auto text-sm text-white">Status:</span>
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${statusClass[status]}`}
                    >
                      {status}
                    </span>

                    <span aria-hidden="true" className="text-white/30">
                      |
                    </span>

                    <span className="ml-auto text-sm text-white/60">
                      <Link
                        to={`/users/${user.id}`}
                        className="ml-auto text-sm text-white/60 hover:text-white"
                      >
                        see profile
                      </Link>
                    </span>

                    <span aria-hidden="true" className="text-white/30">
                      |
                    </span>

                    <span className="ml-auto text-sm text-white/60">
                      <button
                        type="button"
                        className="border-red-400/60 bg-red-400/10 text-red-200 inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium"
                        onClick={() =>
                          void handleAction(`/api/friends/${user.id}`, "DELETE")
                        }
                      >
                        remove
                      </button>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div
          className={
            activeTab === "blocked"
              ? "flex min-h-0 flex-1 flex-col gap-3"
              : "hidden"
          }
        >
          {data.blocked.length === 0 ? (
            <p className="text-sm text-white/60">No blocked user.</p>
          ) : (
            <ul className="w-full overflow-hidden rounded-xl border border-white/10">
              {data.blocked.map((user) => (
                <li
                  key={user.id}
                  className="flex items-center gap-3 px-4 py-3 odd:bg-white/5 even:bg-white/10 hover:bg-white/15"
                >
                  <strong className="min-w-32 truncate">{user.username}</strong>
                  <span aria-hidden="true" className="text-white/30">
                    {" "}
                    |{" "}
                  </span>
                  <span className="ml-auto text-sm text-white/60">
                    <Link
                      to={`/users/${user.id}`}
                      className="ml-auto text-sm text-white/60 hover:text-white"
                    >
                      see profile
                    </Link>
                  </span>
                  <span aria-hidden="true" className="text-white/30">
                    {" "}
                    |{" "}
                  </span>
                  <span className="ml-auto text-sm text-white/60">
                    <button
                      type="button"
                      className="border-emerald-400/60 bg-emerald-400/10 text-emerald-200 inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium"
                      onClick={() =>
                        void handleAction(
                          `/api/friends/${user.id}/block`,
                          "DELETE",
                        )
                      }
                    >
                      unblock
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
