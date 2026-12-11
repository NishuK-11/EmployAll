import { Controller, Get } from '@nestjs/common';
import { HealthService } from './health.service.js';

@Controller('health')
export class HealthController {
    constructor(
        private readonly heathService: HealthService,
    ){}
    @Get()
    check(){
        return this.heathService.check();
    }
}
