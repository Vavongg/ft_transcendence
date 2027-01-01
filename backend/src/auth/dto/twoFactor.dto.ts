import {
  IsString,
  Matches,
} from 'class-validator';

export class TwoFactorDto {
    @IsString()
    @Matches(/^\d{6}$/)
    code: string;
}