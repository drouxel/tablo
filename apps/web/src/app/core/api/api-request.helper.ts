import { type Observable, firstValueFrom } from 'rxjs';
import type { ApiResult } from './api-failure';
import { toApiFailure } from './api-failure.helper';

export interface ResponseSchema<TValue> {
  safeParse(data: unknown): { readonly data?: TValue };
}

/** Attend une réponse HTTP et la valide avec son schéma ; une réponse invalide est un échec technique. */
export async function resolveApiResult<TValue>(
  response$: Observable<unknown>,
  schema: ResponseSchema<TValue>,
): Promise<ApiResult<TValue>> {
  try {
    const parsedValue = schema.safeParse(await firstValueFrom(response$)).data;
    return parsedValue === undefined
      ? { isOk: false, failure: { kind: 'unexpected' } }
      : { isOk: true, value: parsedValue };
  } catch (error: unknown) {
    return { isOk: false, failure: toApiFailure(error) };
  }
}

/** Schéma des réponses sans contenu (204) : il accepte tout et ne retourne rien. */
export const emptyResponseSchema: ResponseSchema<null> = {
  safeParse: () => ({ data: null }),
};
