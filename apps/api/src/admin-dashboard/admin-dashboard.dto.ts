import { ApiProperty } from '@nestjs/swagger';

export class TravelDayDto {
  @ApiProperty({ type: String }) date!: string;
  @ApiProperty({ type: Number }) users!: number;
  @ApiProperty({ type: Number }) trips!: number;
}

export class ProvinceCountDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: Number }) count!: number;
}

export class DepartureDto {
  @ApiProperty({ type: String }) destination!: string;
  @ApiProperty({ type: String }) date!: string;
  @ApiProperty({ type: Number }) members!: number;
  @ApiProperty({ type: Number }) packed!: number;
  @ApiProperty({ type: Number }) total!: number;
}

export class PublishedStoryDto {
  @ApiProperty({ type: String }) id!: string;
  @ApiProperty({ type: String }) title!: string;
  @ApiProperty({ type: String }) image!: string;
  @ApiProperty({ enum: ['guides', 'trip-suggestions'] }) section!: 'guides' | 'trip-suggestions';
  @ApiProperty({ type: String, format: 'date-time' }) publishedAt!: string;
}

export class AdminDashboardDto {
  @ApiProperty({ type: [PublishedStoryDto] }) recent!: PublishedStoryDto[];
  @ApiProperty({ type: [TravelDayDto] }) days!: TravelDayDto[];
  @ApiProperty({ type: [ProvinceCountDto] }) provinces!: ProvinceCountDto[];
  @ApiProperty({ type: [DepartureDto] }) departures!: DepartureDto[];
  @ApiProperty({ type: Number }) publishedGuides!: number;

  @ApiProperty({ type: Number })
  totalUsers!: number;

  @ApiProperty({ type: Number })
  activeUsers!: number;

  @ApiProperty({ type: Number })
  suspendedUsers!: number;

  @ApiProperty({ type: Number })
  totalTrips!: number;

  @ApiProperty({ type: Number })
  activeTrips!: number;

  @ApiProperty({ type: Number })
  joinsLast7Days!: number;

  @ApiProperty({ type: Number })
  publishedPackingRules!: number;

  @ApiProperty({ type: Number })
  publishedTripSuggestions!: number;

  @ApiProperty({ type: String, format: 'date-time' })
  generatedAt!: string;
}
