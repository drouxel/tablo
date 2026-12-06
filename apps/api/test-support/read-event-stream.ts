export interface OpenedEventStream {
  readonly response: Response;
  readUntilIncludes(expectedText: string, timeoutMilliseconds?: number): Promise<string>;
  close(): void;
}

export async function openEventStream(
  url: string,
  headers: Record<string, string> = {},
): Promise<OpenedEventStream> {
  const abortController = new AbortController();
  const response = await fetch(url, { signal: abortController.signal, headers });
  const reader = response.body?.getReader();
  const decoder = new TextDecoder();
  let receivedText = '';

  return {
    response,
    close: () => abortController.abort(),
    async readUntilIncludes(expectedText, timeoutMilliseconds = 2000) {
      const deadline = Date.now() + timeoutMilliseconds;
      while (!receivedText.includes(expectedText)) {
        if (reader === undefined || Date.now() > deadline) {
          throw new Error(`Expected "${expectedText}" in event stream, received "${receivedText}"`);
        }
        const chunk = await readWithTimeout(reader, deadline - Date.now());
        receivedText += decoder.decode(chunk.value, { stream: true });
      }
      return receivedText;
    },
  };
}

async function readWithTimeout(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  timeoutMilliseconds: number,
): Promise<Awaited<ReturnType<ReadableStreamDefaultReader<Uint8Array>['read']>>> {
  const timeout = new Promise<never>((_resolve, reject) => {
    setTimeout(
      () => reject(new Error('Timed out waiting for event stream data')),
      timeoutMilliseconds,
    );
  });
  return Promise.race([reader.read(), timeout]);
}
