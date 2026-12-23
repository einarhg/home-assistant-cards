// A card that can't be drawn says so on its screen, where maybe nobody looks. Home Assistant's page writes every error that
// nothing caught into Home Assistant's log, with the browser it happened in. So the cards hand theirs over.

const told = new Set<string>();

/** Hands over an error that a card caught. Each once for a page: a card tries again on every update. */
export function tellFailure(where: string, error: unknown) {
  const message = `Home cards: ${where} can’t be drawn: ${error instanceof Error ? error.message : String(error)}`;
  if (told.has(message)) return;
  told.add(message);
  const failure = new Error(message);
  if (error instanceof Error && error.stack) failure.stack = `${message}\n${error.stack}`;
  // Browsers from before 2022 may not have it.
  if (typeof reportError === 'function') reportError(failure);
  else console.error(failure);
}
