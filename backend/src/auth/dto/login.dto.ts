import { IsString, IsEmail, IsNotEmpty, MaxLength} from 'class-validator';
import { Transform } from 'class-transformer';

export class LoginDto {
    @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
    @IsString()
    @IsEmail()
    @IsNotEmpty()
    @MaxLength(254)
    email: string;

    @IsString()
    @IsNotEmpty()
    @MaxLength(72)
    password: string;
}

// telecharger et ajouter de le vocabula machin pour un second checking des valeurs