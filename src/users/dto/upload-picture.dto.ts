import { IsNotEmpty } from 'class-validator';

export class UploadPictureDto {
  @IsNotEmpty()
  file: Express.Multer.File;
}