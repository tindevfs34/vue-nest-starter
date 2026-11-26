import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class LoginAuthDto {
  @ApiProperty({
    description: 'Email người dùng',
    example: 'superadmin@topreview.vn',
  })
  @IsNotEmpty()
  @IsString()
  email: string;

  @ApiProperty({
    description: 'Mật khẩu',
    example: '123456',
  })
  @IsNotEmpty()
  @IsString()
  password: string;
}
