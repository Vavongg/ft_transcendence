import * as path from 'node:path';

export const AVATAR_DIR = path.resolve(process.cwd(), 'uploads/avatars');
export const MAX_AVATAR_SIZE = 2 * 1024 * 1024;

export type AvatarUpload = {
  buffer: Buffer; //contenu binaire brut de l'image
  size: number;
  mimetype: string; // type du fichier
};

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

export type AvatarExtension = 'png' | 'jpg';

export function detectAvatarExtension(buffer: Buffer): AvatarExtension | null {
  if ( buffer.length >= PNG_SIGNATURE.length && buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    return 'png';
  }
  if ( buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  return null;
}

const AVATAR_FILENAME_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg)$/;

export function isValidAvatarFilename(filename: string): boolean {
  return AVATAR_FILENAME_RE.test(filename);
}

export function avatarFilePath(filename: string): string {
  return path.join(AVATAR_DIR, filename);
}

export function storedAvatarFilename(avatar: string | null): string | null {
  const prefix = '/api/users/avatar/';
  if (!avatar?.startsWith(prefix)) {
    return null;
  }
  const filename = avatar.slice(prefix.length);
  return isValidAvatarFilename(filename) ? filename : null;
}