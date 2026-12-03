import { atom, map, type MapStore, type WritableAtom } from "nanostores";

export interface StoreOptions {
  /** Clave opcional en localStorage para persistir el estado en el navegador */
  persistKey?: string;
}

export interface SimpleState<T> {
  readonly store: WritableAtom<T>;
  get(): T;
  getInitial(): T;
  set(value: T): void;
  update(updater: (current: T) => T): void;
  reset(): void;
  subscribe(listener: (value: T) => void): () => void;
  hydratePersisted(): void;
}

export interface SimpleMapState<T extends Record<string, unknown>> {
  readonly store: MapStore<T>;
  get(): T;
  getInitial(): T;
  setKey<K extends keyof T>(key: K, value: T[K]): void;
  patch(partial: Partial<T>): void;
  reset(): void;
  subscribe(listener: (value: T) => void): () => void;
  hydratePersisted(): void;
}

function writePersisted<T>(key: string | undefined, value: T): void {
  if (!key || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignora errores de cuota o modo privado
  }
}

/**
 * Crea un estado reactivo simple sobre Nanostores atom.
 */
export function createState<T>(
  initialValue: T,
  options: StoreOptions = {},
): SimpleState<T> {
  const initialCopy = structuredClone(initialValue);
  // Siempre inicia con initialCopy para que SSR y el primer pase de hidratación
  // coincidan 1:1; el valor persistido en localStorage se sincroniza tras hidratar.
  const store = atom<T>(initialCopy);
  let persistedLoaded = false;

  const hydratePersisted = () => {
    if (persistedLoaded || !options.persistKey || typeof window === "undefined") {
      return;
    }
    persistedLoaded = true;
    const raw = window.localStorage.getItem(options.persistKey);
    if (raw !== null) {
      try {
        store.set(JSON.parse(raw) as T);
      } catch {
        // Ignora JSON corrupto en localStorage
      }
    }
  };

  if (options.persistKey && typeof window !== "undefined") {
    store.listen((value) => {
      if (persistedLoaded) {
        writePersisted(options.persistKey, value);
      }
    });
  }

  return {
    store,
    get: () => store.get(),
    getInitial: () => initialCopy,
    set: (value) => {
      persistedLoaded = true;
      store.set(value);
      writePersisted(options.persistKey, value);
    },
    update: (updater) => {
      persistedLoaded = true;
      const next = updater(store.get());
      store.set(next);
      writePersisted(options.persistKey, next);
    },
    reset: () => {
      persistedLoaded = true;
      const next = structuredClone(initialValue);
      store.set(next);
      writePersisted(options.persistKey, next);
    },
    subscribe: (listener) => store.subscribe(listener),
    hydratePersisted,
  };
}

/**
 * Crea un estado clave-valor sobre Nanostores map para objetos pequeños.
 */
export function createMapState<T extends Record<string, unknown>>(
  initialValue: T,
  options: StoreOptions = {},
): SimpleMapState<T> {
  const initialCopy = structuredClone(initialValue);
  const store = map<T>(initialCopy);
  let persistedLoaded = false;

  const hydratePersisted = () => {
    if (persistedLoaded || !options.persistKey || typeof window === "undefined") {
      return;
    }
    persistedLoaded = true;
    const raw = window.localStorage.getItem(options.persistKey);
    if (raw !== null) {
      try {
        store.set(JSON.parse(raw) as T);
      } catch {
        // Ignora JSON corrupto
      }
    }
  };

  if (options.persistKey && typeof window !== "undefined") {
    store.listen((value) => {
      if (persistedLoaded) {
        writePersisted(options.persistKey, value);
      }
    });
  }

  return {
    store,
    get: () => store.get(),
    getInitial: () => initialCopy,
    setKey: (key, value) => {
      persistedLoaded = true;
      store.setKey(key as never, value as never);
      writePersisted(options.persistKey, store.get());
    },
    patch: (partial) => {
      persistedLoaded = true;
      const next = { ...store.get(), ...partial };
      store.set(next);
      writePersisted(options.persistKey, next);
    },
    reset: () => {
      persistedLoaded = true;
      const next = structuredClone(initialValue);
      store.set(next);
      writePersisted(options.persistKey, next);
    },
    subscribe: (listener) => store.subscribe(listener),
    hydratePersisted,
  };
}
