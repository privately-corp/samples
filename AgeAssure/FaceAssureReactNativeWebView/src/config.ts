import {NativeModules} from 'react-native';

const BACKEND_PORT = 3000;

/**
 * Backend used by the app: ../FaceAssureSimpleBackend, port 3000 on the machine running Metro.
 *
 * The host is taken from the Metro bundle URL, so it works unchanged on the simulator (localhost) and on a
 * physical device on the same network (the Mac's LAN address). Set BACKEND_URL_OVERRIDE to use another backend.
 */
const BACKEND_URL_OVERRIDE: string | undefined = undefined;

function metroHost(): string | undefined {
  try {
    const scriptURL: string | undefined = NativeModules.SourceCode?.scriptURL;
    const match = scriptURL ? /^https?:\/\/([^:/]+)/.exec(scriptURL) : null;
    return match?.[1];
  } catch {
    return undefined;
  }
}

export const BACKEND_URL =
  BACKEND_URL_OVERRIDE ??
  `http://${metroHost() ?? 'localhost'}:${BACKEND_PORT}`;
