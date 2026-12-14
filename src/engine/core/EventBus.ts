export type Listener<T> = (payload: T) => void;
export type AnyListener<E> = <K extends keyof E>(type: K, payload: E[K]) => void;

/**
 * Minimal strongly typed event bus. Every subscription returns its own disposer,
 * and `listenerCount` is exposed so leak checks can assert that nothing is left behind.
 */
export class EventBus<E extends object> {
  private readonly listeners = new Map<keyof E, Set<Listener<never>>>();
  private readonly anyListeners = new Set<AnyListener<E>>();

  on<K extends keyof E>(type: K, listener: Listener<E[K]>): () => void {
    let set = this.listeners.get(type);
    if (!set) {
      set = new Set();
      this.listeners.set(type, set);
    }
    set.add(listener as Listener<never>);
    return () => this.off(type, listener);
  }

  off<K extends keyof E>(type: K, listener: Listener<E[K]>): void {
    const set = this.listeners.get(type);
    if (!set) return;
    set.delete(listener as Listener<never>);
    if (set.size === 0) this.listeners.delete(type);
  }

  /** Taps every event; used by diagnostics and the architecture inspector. */
  onAny(listener: AnyListener<E>): () => void {
    this.anyListeners.add(listener);
    return () => this.anyListeners.delete(listener);
  }

  emit<K extends keyof E>(type: K, payload: E[K]): void {
    const set = this.listeners.get(type);
    if (set) {
      for (const listener of [...set]) (listener as Listener<E[K]>)(payload);
    }
    for (const listener of [...this.anyListeners]) listener(type, payload);
  }

  get listenerCount(): number {
    let count = this.anyListeners.size;
    for (const set of this.listeners.values()) count += set.size;
    return count;
  }

  clear(): void {
    this.listeners.clear();
    this.anyListeners.clear();
  }
}
