import { IsString, MinLength } from 'class-validator';

export class CreateKeywordDto {
  @IsString()
  @MinLength(1)
  name: string;
}
