// Historial de deshacer/rehacer, independiente de Fabric para poder probarlo solo.

/** Huella barata de un estado: acorta las cadenas largas (imágenes en dataURL) para comparar rápido. */
export function fingerprint(value: unknown): string {
  return JSON.stringify(value, (_k, v: unknown) =>
    typeof v === 'string' && v.length > 256 ? `${v.length}:${v.slice(-96)}` : v,
  );
}

export class History<T> {
  private undoStack: T[] = [];
  private redoStack: T[] = [];
  private current: T;
  private currentPrint: string;

  constructor(
    initial: T,
    private readonly limit = 60,
  ) {
    this.current = initial;
    this.currentPrint = fingerprint(initial);
  }

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }
  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }
  get value(): T {
    return this.current;
  }

  /** Guarda un estado nuevo. Devuelve false si es igual al actual. */
  push(state: T): boolean {
    const print = fingerprint(state);
    if (print === this.currentPrint) return false;
    this.undoStack.push(this.current);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
    this.current = state;
    this.currentPrint = print;
    return true;
  }

  undo(): T | null {
    const prev = this.undoStack.pop();
    if (prev === undefined) return null;
    this.redoStack.push(this.current);
    this.setCurrent(prev);
    return prev;
  }

  redo(): T | null {
    const next = this.redoStack.pop();
    if (next === undefined) return null;
    this.undoStack.push(this.current);
    this.setCurrent(next);
    return next;
  }

  /** Reinicia el historial con un estado base. */
  reset(state: T): void {
    this.undoStack = [];
    this.redoStack = [];
    this.setCurrent(state);
  }

  private setCurrent(state: T): void {
    this.current = state;
    this.currentPrint = fingerprint(state);
  }
}
