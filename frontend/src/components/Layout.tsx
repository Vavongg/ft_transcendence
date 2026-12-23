import { NavLink, Outlet, useNavigate } from "react-router-dom";
import ChatPanel from "../pages/Chat";
import { useAuth } from "../context/auth.ts";
import { useLobbySocket } from "../context/lobbySocket.ts";

// Enveloppe les pages avec la navigation et le panneau de chat partagé.
// ici qu'on gere la connexion, inscription, chat, deconnexion
// penser a custom room qd le jeu sera implémenté
export default function Layout() {
  const { user, loading, logout } = useAuth();
  const navigate = useNavigate();
  const { room } = useLobbySocket();

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };
  return (
    <div>
      <header className="sticky top-0 z-10 border-b border-white/10 bg-white/30 backdrop-blur ">
        <nav className="flex flex-wrap items-center gap-x-4 gap-y-2 p-3 sm:p-4">
          {!loading && user && (
            <>
              <span>
                <strong>{user.username}</strong>
              </span>
              <NavLink to="/">Lobby</NavLink>
              {room && (
                <NavLink
                  to={room.roomStatus === "playing" ? "/arena" : "/room"}
                >
                  {room.roomStatus === "playing"
                    ? "Room: ongoing"
                    : "Room: result"}
                </NavLink>
              )}
              <NavLink to="/profile">Profil</NavLink>
              <NavLink to="/ranking">ELO</NavLink>
              <NavLink to="/friends">Friends</NavLink>
              <NavLink to="/users">Users</NavLink>
              <button type="button" onClick={handleLogout}>
                Log out
              </button>
            </>
          )}
          {!loading && !user && (
            <>
              <NavLink to="/login">Connexion</NavLink>
              <NavLink to="/signup">Inscription</NavLink>
            </>
          )}
        </nav>
      </header>
      <div className="mx-auto mt-4 flex w-full max-w-7xl flex-col gap-4 px-3 pb-6 sm:mt-6 sm:px-6 lg:h-[80vh] lg:flex-row">
        <main className="min-w-0 flex-1 rounded-xl lg:min-h-0 lg:overflow-y-auto">
          <Outlet />
        </main>
        {user && <ChatPanel />}
      </div>
    </div>
  );
}
