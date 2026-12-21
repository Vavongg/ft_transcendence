const DEFAULT_AVATAR = '/sprites/red.png';

export function avatarSrc(avatar: string | null | undefined): string {
  if (
    !avatar ||
    avatar === 'default-avatar.png' ||
    avatar === '/avatars/default-avatar.png' ||
    avatar === 'red.png'
  ) {
    return DEFAULT_AVATAR;
  }
  return avatar;
}
