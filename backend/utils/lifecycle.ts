// Process-wide lifecycle state shared by the HTTP/Socket server and the
// health endpoints. A process that is draining must report itself unready so a
// load balancer stops sending it new traffic before it exits.
let shuttingDown = false;

export const beginShutdown = (): void => {
  shuttingDown = true;
};

export const isShuttingDown = (): boolean => shuttingDown;

export const isReady = (): boolean => !shuttingDown;

// Bounds a shutdown step so a stuck Mongo/Redis/socket close cannot keep the
// process alive. The caller is still responsible for exiting afterwards.
export const withTimeout = async <T>(
  promise: Promise<T>,
  timeoutMs: number
): Promise<T | void> => {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(() => resolve(), timeoutMs);
    timer.unref?.();
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer!);
  }
};
