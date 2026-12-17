import { Controller, Get } from '@nestjs/common';
import { HealthService } from './health.service.js';

@Controller('health')
export class HealthController {
    constructor(
        private readonly heathService: HealthService,
    ){}
    @Get('database')
    check(){
        return this.heathService.check();
    }
}
