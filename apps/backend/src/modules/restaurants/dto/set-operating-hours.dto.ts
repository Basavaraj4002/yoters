import { ApiProperty } from '@nestjs/swagger';
import { IsArray, ValidateNested, IsInt, Min, Max, IsString, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';

export class DayScheduleDto {
  @ApiProperty({ example: 1, description: 'Day of week: 0=Sunday, 1=Monday, ..., 6=Saturday' })
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek: number;

  @ApiProperty({ example: '08:00', description: 'Opening time HH:mm' })
  @IsString()
  openTime: string;

  @ApiProperty({ example: '22:30', description: 'Closing time HH:mm' })
  @IsString()
  closeTime: string;

  @ApiProperty({ example: false, description: 'Is restaurant closed on this day' })
  @IsBoolean()
  isClosed: boolean;
}

export class SetOperatingHoursDto {
  @ApiProperty({ type: [DayScheduleDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => DayScheduleDto)
  schedules: DayScheduleDto[];
}

