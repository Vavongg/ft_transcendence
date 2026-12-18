import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { useLobbySocket } from "../context/lobbySocket";

type Relationship = "self" | "none" | "friends" | "blocked" | "blocked_by";

type UserInfo = {
  id: number;
  username: string;
  relationship: Relationship;
};

type PlayerStatus = "idle" | "matchmaking" | "in_game";
type DisplayStatus = PlayerStatus | "offline";

type LobbyPlayer = { userId: number; username: string; status: PlayerStatus };
type LobbyState = { players: LobbyPlayer[] };

async function fetchUsersList(): Promise<UserInfo[] | null> {
  const response = await fetch("/api/users", {
    method: "GET",
    credentials: "include",
  });
  if (!response.ok) {
    return null;
  }
  const body = (await response.json()) as { users: UserInfo[] };
  return body.users;
}

export default function UsersList() {
  const [players, setPlayers] = useState<UserInfo[]>([]);
  const [lobbyPlayers, setLobbyPlayers] = useState<LobbyPlayer[]>([]);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const { socket } = useLobbySocket();

  const statusClass: Record<DisplayStatus, string> = {
    idle: "border-emerald-400/60 bg-emerald-400/10 text-emerald-200",
    matchmaking: "border-amber-400/60 bg-amber-400/10 text-amber-200",
    in_game: "border-red-400/60 bg-red-400/10 text-red-200",
    offline: "border-white/20 bg-white/10 text-white/60",
  };

  const filteredPlayers = players.filter((player) =>
    player.username.toLowerCase().includes(search.trim().toLowerCase()),
  );

  useEffect(() => {
    let cancelled = false;

    fetchUsersList().then(
      (users) => {
        if (cancelled) {
          return;
        }
        if (!users) {
          setError("Impossible de charger la liste.");
          return;
        }
        setPlayers(users);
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

    const onState = (state: LobbyState) => setLobbyPlayers(state.players);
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
    method: "POST" | "GET",
  ): Promise<void> {
    try {
      const response = await fetch(url, {
        method,
        credentials: "include",
      });
      if (!response.ok) {
        setError("Impossible action");
        return;
      }
      setError("");
    } catch {
      setError("Error: server");
    }
  }

  function RelationBadge({
    relationship,
  }: {
    relationship: Exclude<Relationship, "none">;
  }) {
    if (relationship === "self") {
      return (
        <span className="inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium border-white/20 bg-white/10 text-white/60">
          you
        </span>
      );
    }
    if (relationship === "friends") {
      return (
        <span className="inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium border-emerald-400/60 bg-emerald-400/10 text-emerald-200">
          friend
        </span>
      );
    }
    if (relationship === "blocked") {
      return (
        <span className="inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium border-red-400/60 bg-red-400/10 text-red-200">
          blocked
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium border-white/20 bg-white/10 text-white/60">
        unavailable
      </span>
    );
  }

  return (
    <div className="flex flex-col gap-3 w-full rounded-2xl border border-white/10 bg-black/60 p-8 shadow-xl ">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-2xl font-bold">Players : {players.length}</h2>
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Rechercher un joueur…"
          aria-label="Rechercher un joueur"
          className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-base outline-none focus:border-white/30 sm:w-72"
        />
      </div>
      {error && <p className="text-sm text-red-400">{error}</p>}

      <ul className="w-full overflow-hidden rounded-xl border border-white/10">
        {filteredPlayers.map((player) => {
          const lobbyPlayer = lobbyPlayers.find(
            (lobbyPlayer) => lobbyPlayer.userId === player.id,
          );
          const status: DisplayStatus = lobbyPlayer?.status ?? "offline";

          return (
            <li
              key={player.id}
              className="flex items-center gap-3 px-4 py-3 odd:bg-white/5 even:bg-white/10 hover:bg-white/15"
            >
              <strong className="min-w-32 truncate">{player.username}</strong>
              <span aria-hidden="true" className="text-white/30">
                {" "}
                |{" "}
              </span>
              <span className="ml-auto text-sm text-white "> Status: </span>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${statusClass[status]}`}
              >
                {status}
              </span>
              <span aria-hidden="true" className="text-white/30">
                {" "}
                |{" "}
              </span>
              <span className="ml-auto text-sm text-white/60">
                <Link
                  to={`/users/${player.id}`}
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
                {player.relationship === "none" ? (
                  <button
                    type="button"
                    onClick={() =>
                      void handleAction(
                        `/api/friends/requests/${player.id}`,
                        "POST",
                      )
                    }
                  >
                    add friend
                  </button>
                ) : (
                  <RelationBadge relationship={player.relationship} />
                )}
              </span>
              <span aria-hidden="true" className="text-white/30">
                {" "}
                |{" "}
              </span>
              <span className="ml-auto text-sm text-white/60">
                {" "}
                <button type="button"> send DM </button>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
