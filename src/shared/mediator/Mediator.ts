import { AppError } from '@/shared/domain/AppError';

export interface IRequest<TResult = unknown> {
  readonly type: string;
  readonly _resultType?: TResult;
}

export type RequestResult<TRequest> =
  TRequest extends IRequest<infer TResult> ? TResult : unknown;

export interface IRequestHandler<TRequest extends IRequest<TResult>, TResult> {
  handle(request: TRequest): Promise<TResult>;
}

/**
 * Mediator Layer (docs/17-coding-standard.md):
 * Bertanggung jawab atas pendaftaran Dependency Injection (DI) dan dispatch
 * Command/Query ke handler terkait secara terisolasi.
 */
export class Mediator {
  private readonly services = new Map<string, unknown>();
  private readonly handlers = new Map<string, IRequestHandler<IRequest<unknown>, unknown>>();

  registerService<T>(token: string, instance: T): void {
    this.services.set(token, instance);
  }

  resolveService<T>(token: string): T {
    if (!this.services.has(token)) {
      throw new AppError(`Service DI '${token}' belum didaftarkan di Mediator.`, 500, 'DI_ERROR');
    }
    return this.services.get(token) as T;
  }

  registerHandler<TRequest extends IRequest<TResult>, TResult>(
    requestType: string,
    handler: IRequestHandler<TRequest, TResult>
  ): void {
    this.handlers.set(
      requestType,
      handler as unknown as IRequestHandler<IRequest<unknown>, unknown>
    );
  }

  async send<TRequest extends IRequest<any>>(
    command: TRequest
  ): Promise<RequestResult<TRequest>>;
  async send<TResult>(
    command: IRequest<TResult> & Record<string, any>
  ): Promise<TResult>;
  async send(command: IRequest<unknown>): Promise<unknown> {
    return this.dispatch(command);
  }

  async query<TRequest extends IRequest<any>>(
    query: TRequest
  ): Promise<RequestResult<TRequest>>;
  async query<TResult>(
    query: IRequest<TResult> & Record<string, any>
  ): Promise<TResult>;
  async query(query: IRequest<unknown>): Promise<unknown> {
    return this.dispatch(query);
  }

  private async dispatch(request: IRequest<unknown>): Promise<unknown> {
    const handler = this.handlers.get(request.type);
    if (!handler) {
      throw new AppError(
        `Handler untuk '${request.type}' belum didaftarkan pada Mediator.`,
        500,
        'HANDLER_NOT_FOUND'
      );
    }
    return handler.handle(request);
  }
}
