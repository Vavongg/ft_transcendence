import {
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class EditPasswordDto {
    @IsString({ message: 'Password must be a string' })
    @IsNotEmpty({ message: 'Password is required' })
    @MinLength(5, { message: 'Password must be at least 5 characters long' })
    @MaxLength(72, { message: 'Password must be at most 72 characters long' })
    @Matches(/[A-Za-z]/, { message: 'Password must contain at least one letter' })
    @Matches(/\d/, { message: 'Password must contain at least one digit' })
    @Matches(/[@$!%*?&]/, { message: 'Password must contain at least one special character (@$!%*?&)' })
    currentPassword: string;

    @IsString({ message: 'New password must be a string' })
    @IsNotEmpty({ message: 'New password is required' })
    @MinLength(5, { message: 'New password must be at least 5 characters long' })
    @MaxLength(72, { message: 'New password must be at most 72 characters long' })
    @Matches(/[A-Za-z]/, { message: 'New password must contain at least one letter' })
    @Matches(/\d/, { message: 'New password must contain at least one digit' })
    @Matches(/[@$!%*?&]/, { message: 'New password must contain at least one special character (@$!%*?&)' })
    newPassword: string;
}

// telecharger et ajouter de le vocabula machin pour un second checking des valeurs