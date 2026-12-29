import { Module, NestModule, MiddlewareConsumer } from '@nestjs/common';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';

@Module({
  controllers: [MetricsController],
  providers: [MetricsService],
  exports: [MetricsService],
})
export class MetricsModule implements NestModule {
  constructor(private readonly metricsService: MetricsService) {}

  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply((req: any, res: any, next: () => void) => {
        const path = (req.originalUrl || req.url || '').split('?')[0];
        if (path === '/metrics' || path === '/api/health') {
          return next();
        }
        const end = this.metricsService.httpRequestDuration.startTimer();
        res.on('finish', () => {
          const matchedRoute = req.route?.path
            ? `${req.baseUrl || ''}${req.route.path}`
            : undefined;
          const route =
            matchedRoute ??
            (res.statusCode === 404 ? 'not_found' : path || 'unknown');
          const labels = {
            method: req.method,
            route,
            status_code: String(res.statusCode),
          };
          this.metricsService.httpRequestsTotal.inc(labels);
          end(labels);
        });
        next();
      })
      .forRoutes('*');
  }
}