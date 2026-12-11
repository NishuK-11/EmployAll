import { Injectable } from '@nestjs/common';
import { timestamp } from 'rxjs';

@Injectable()
export class HealthService {
    check(){
        return {
            status:'ok',
            service:"EmployeeAll API nishu",
            timestamp:new Date().toISOString(),
        };
    }
}
