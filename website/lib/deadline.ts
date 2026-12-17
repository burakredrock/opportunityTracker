// An overall deadline also covers work that driver/socket timeouts may not cover,
// such as SRV DNS resolution or a stalled HTTP response.
export class DeadlineError extends Error {
  constructor() {
    super("The opportunity feed timed out.");
    this.name = "DeadlineError";
  }
}

export async function withinDeadline<T>(
  work: Promise<T>,
  milliseconds: number,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new DeadlineError()), milliseconds);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
