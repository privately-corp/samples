import {useCallback, useRef, useState} from 'react';
import {createSession} from './api';

export type VerificationState =
  | {kind: 'idle'}
  | {kind: 'creating'}
  | {kind: 'verifying'; url: string}
  | {kind: 'failed'; message: string};

/** Drives the flow: ask the backend for a signed URL, then show it in the WebView. */
export function useVerification() {
  const [state, setState] = useState<VerificationState>({kind: 'idle'});
  // Incremented on every start/reset so a slow response from an abandoned attempt is ignored.
  const runId = useRef(0);

  const reset = useCallback(() => {
    runId.current++;
    setState({kind: 'idle'});
  }, []);

  const start = useCallback(async () => {
    const id = ++runId.current;
    setState({kind: 'creating'});
    try {
      const session = await createSession();
      if (runId.current === id) {
        setState({kind: 'verifying', url: session.url});
      }
    } catch (e) {
      if (runId.current === id) {
        setState({
          kind: 'failed',
          message: e instanceof Error ? e.message : String(e),
        });
      }
    }
  }, []);

  return {state, start, reset};
}
