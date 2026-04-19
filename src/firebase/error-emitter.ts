import EventEmitter from 'events';
import type { FirestorePermissionError } from './errors';

// A simple event emitter to broadcast permission errors globally.
type ErrorEvents = {
  'permission-error': (error: FirestorePermissionError) => void;
};

class ErrorEmitter extends EventEmitter {
  emit<T extends keyof ErrorEvents>(event: T, ...args: Parameters<ErrorEvents[T]>) {
    return super.emit(event, ...args);
  }

  on<T extends keyof ErrorEvents>(event: T, listener: ErrorEvents[T]) {
    return super.on(event, listener);
  }
}

export const errorEmitter = new ErrorEmitter();
