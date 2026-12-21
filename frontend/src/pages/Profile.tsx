import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
  type ChangeEvent,
} from "react";
import { avatarSrc } from "./Avatar";

type PrivateProfile = {
  id: number;
  username: string;
  email: string;
  avatar: string | null;
  bio: string | null;
  elo: number;
  createdAt: string;
  relationship: "self";
};
const MAX_AVATAR_SIZE = 2 * 1024 * 1024;
const ALLOWED_AVATAR_TYPES = ["image/png", "image/jpeg"];

async function fetchProfile(): Promise<PrivateProfile | null> {
  const response = await fetch("/api/users/me", {
    credentials: "include",
  });
  if (!response.ok) {
    return null;
  }
  const body = (await response.json()) as { user: PrivateProfile };
  return body.user;
}

export default function Profile() {
  const [profile, setProfile] = useState<PrivateProfile | null>(null);
  const [error, setError] = useState("");
  const [bioDraft, setBioDraft] = useState("");
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordSuccess, setPasswordSuccess] = useState("");
  const [changingPassword, setChangingPassword] = useState(false);

  const load = useCallback(async () => {
    try {
      const user = await fetchProfile();
      if (!user) {
        setError("Impossible de charger le profil.");
        return;
      }
      setProfile(user);
      setBioDraft(user.bio ?? "");
      setError("");
    } catch {
      setError("Serveur indisponible.");
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchProfile().then(
      (user) => {
        if (cancelled) return;
        if (!user) {
          setError("Impossible de charger le profil.");
          return;
        }
        setProfile(user);
        setBioDraft(user.bio ?? "");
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
  }, []);

  function startEdit() {
    if (!profile) return;
    setBioDraft(profile.bio ?? "");
    setAvatarFile(null);
    setAvatarPreview("");
    setFormError("");
    setEditing(true);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordError("");
    setPasswordSuccess("");
  }

  function cancelEdit() {
    setBioDraft(profile?.bio ?? "");
    setAvatarFile(null);
    setAvatarPreview("");
    setFormError("");
    setEditing(false);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordError("");
    setPasswordSuccess("");
  }

  function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const files = event.currentTarget.files;
    let file: File | null = null;
    if (files && files.length > 0) {
      file = files[0];
    }
    setFormError("");
    if (!file) {
      setAvatarFile(null);
      setAvatarPreview("");
      return;
    }
    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      event.currentTarget.value = "";
      setAvatarFile(null);
      setAvatarPreview("");
      setFormError("L’avatar doit être un PNG ou un JPEG.");
      return;
    }
    if (file.size > MAX_AVATAR_SIZE) {
      event.currentTarget.value = "";
      setAvatarFile(null);
      setAvatarPreview("");
      setFormError("L’avatar ne doit pas dépasser 2 Mo.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setAvatarPreview(reader.result);
      } else {
        setAvatarPreview("");
      }
    };
    reader.readAsDataURL(file);
    setAvatarFile(file);
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFormError("");
    try {
      const bioResponse = await fetch("/api/users/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ bio: bioDraft }),
      });
      if (!bioResponse.ok) {
        setFormError("Impossible de sauvegarder la bio.");
        return;
      }
      if (avatarFile) {
        const formData = new FormData();
        formData.append("avatar", avatarFile);
        const avatarResponse = await fetch("/api/users/me/avatar", {
          method: "POST",
          credentials: "include",
          body: formData,
        });
        if (!avatarResponse.ok) {
          await load();
          setFormError(
            "L'avatar n'a pas pu être envoyé. La bio a été enregistrée.",
          );
          return;
        }
      }
      await load();
      setAvatarFile(null);
      setAvatarPreview("");
      setEditing(false);
    } catch {
      setFormError("Serveur indisponible.");
    } finally {
      setSaving(false);
    }
  }

  async function changePassword() {
    setPasswordError("");
    setPasswordSuccess("");

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordError("All fields are required.");
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }
    setChangingPassword(true);

    try {
      const response = await fetch("/api/auth/me/editPassword", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (response.status === 401) {
        setPasswordError("Current password is incorrect.");
        return;
      }
      if (response.status === 403) {
        setPasswordError("This Google/42 account does not have a password.");
        return;
      }
      if (response.status === 400) {
        setPasswordError("The new password does not meet the requirements.");
        return;
      }
      if (!response.ok) {
        setPasswordError("Unable to change password.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess("Password updated");
    } catch {
      setPasswordError("Server unavailable.");
    } finally {
      setChangingPassword(false);
    }
  }

  if (!profile) {
    return <p>{error || "Loading..."}</p>;
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-black/60 p-8 shadow-xl">
      {error && <p className="mb-4 text-sm text-red-400">{error}</p>}
      {editing ? (
        <form
          onSubmit={(event) => void saveProfile(event)}
          className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between"
        >
          <div className="flex flex-1 flex-col gap-3">
            <h1 className="text-2xl font-bold">Edit profile</h1>
            {formError && <p className="text-sm text-red-400">{formError}</p>}
            <p>Username : {profile.username}</p>
            <p>email : {profile.email}</p>
            <p>ELO : {profile.elo}</p>
            <p>Since : {new Date(profile.createdAt).toLocaleDateString()}</p>
            <label className="flex flex-col gap-1">
              <span>Bio</span>
              <textarea
                value={bioDraft}
                onChange={(event) => setBioDraft(event.target.value)}
                maxLength={500}
                rows={4}
                className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-base outline-none focus:border-white/30"
              />
              <span className="self-end text-xs text-white/50">
                {bioDraft.length}/500
              </span>
            </label>
            <label className="flex flex-col gap-1">
              <span>Avatar (PNG ou JPEG, max 2 Mo)</span>
              <input
                type="file"
                accept="image/png,image/jpeg"
                onChange={handleAvatarChange}
                className="text-sm"
              />
            </label>
            <div className="flex flex-col gap-2 border-t border-white/10 pt-4">
              <h2 className="text-lg font-semibold">Update password</h2>

              <label className="flex flex-col gap-1">
                <span>Current password</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-base outline-none focus:border-white/30"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span>New password</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-base outline-none focus:border-white/30"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span>Confirm new password</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  className="rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-base outline-none focus:border-white/30"
                />
              </label>
              <p className="text-xs text-white/50">
                5 to 72 characters, with a letter, a number, and a special
                character.
              </p>
              {passwordError && (
                <p className="text-sm text-red-400">{passwordError}</p>
              )}
              {passwordSuccess && (
                <p className="text-sm text-emerald-400">{passwordSuccess}</p>
              )}
              <button
                type="button"
                onClick={() => void changePassword()}
                disabled={changingPassword}
                className="self-start rounded-md border border-sky-400/60 bg-sky-400/10 px-3 py-1 text-sm font-medium text-sky-200 hover:bg-sky-400/20 disabled:opacity-50"
              >
                {changingPassword ? "Changing..." : "Change password"}
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={saving}
                className="rounded-md border border-emerald-400/60 bg-emerald-400/10 px-3 py-1 text-sm font-medium text-emerald-200 hover:bg-emerald-400/20 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save"}
              </button>
              <button
                type="button"
                onClick={cancelEdit}
                disabled={saving}
                className="rounded-md border border-white/20 bg-white/10 px-3 py-1 text-sm font-medium hover:bg-white/15 disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
          <div className="flex h-40 w-40 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-black/40">
            <img
              src={avatarPreview || avatarSrc(profile.avatar)}
              alt={`Avatar de ${profile.username}`}
              className="h-full w-full object-cover"
            />
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex flex-1 flex-col gap-3">
            <h1 className="text-2xl font-bold">Profil</h1>
            <p>Username : {profile.username}</p>
            <p>email : {profile.email}</p>
            <p>ELO : {profile.elo}</p>
            <p>Since : {new Date(profile.createdAt).toLocaleDateString()}</p>
            <p>Bio : {profile.bio || "Aucune bio"}</p>
            <button
              type="button"
              onClick={startEdit}
              className="rounded-md border border-white/20 bg-white/10 px-3 py-1 text-sm font-medium hover:bg-white/15"
            >
              Edit profile
            </button>
          </div>
          <div className="flex h-40 w-40 items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-black/40">
            <img
              src={avatarPreview || avatarSrc(profile.avatar)}
              alt={`Avatar de ${profile.username}`}
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      )}
    </div>
  );
}
