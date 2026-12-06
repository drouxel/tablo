export type ApiFailure =
  | { readonly kind: 'network' }
  | { readonly kind: 'unexpected' }
  | {
      readonly kind: 'api';
      readonly code: string;
      readonly violations: readonly string[];
      readonly body?: unknown;
    };

export type ApiResult<TValue> =
  | { readonly isOk: true; readonly value: TValue }
  | { readonly isOk: false; readonly failure: ApiFailure };
