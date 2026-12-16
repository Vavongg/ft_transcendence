import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsNotEmpty,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDto {
    @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
    @IsString({ message: 'Username must be a string' })
    @IsNotEmpty({ message: 'Username is required' })
    @MaxLength(30, { message: 'Username must be at most 30 characters long' })
    username: string;

    @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
    @IsString({ message: 'Email must be a string' })
    @IsNotEmpty({ message: 'Email is required' })
    @IsEmail({}, { message: 'Email must be a valid email address' })
    @MaxLength(254, { message: 'Email must be at most 254 characters long' })
    email: string;

    @IsString({ message: 'Password must be a string' })
    @IsNotEmpty({ message: 'Password is required' })
    @MinLength(5, { message: 'Password must be at least 5 characters long' })
    @MaxLength(72, { message: 'Password must be at most 72 characters long' })
    @Matches(/[A-Za-z]/, { message: 'Password must contain at least one letter' })
    @Matches(/\d/, { message: 'Password must contain at least one digit' })
    @Matches(/[@$!%*?&]/, { message: 'Password must contain at least one special character (@$!%*?&)' })
    password: string;
}

// telecharger et ajouter de le vocabula machin pour un second checking des valeurs