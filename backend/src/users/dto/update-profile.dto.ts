import { Transform } from 'class-transformer';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class UpdateProfileDto {
    @IsOptional()
    @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
    @IsString({ message: 'Bio must be a string' })
    @MaxLength(500, { message: 'Bio must be at most 500 characters long' })
    bio?: string;
}